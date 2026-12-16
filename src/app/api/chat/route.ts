import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getTodayIST } from "@/lib/date";
import {
  appendChatMessage,
  createDraftOrder,
  getCatalogItems,
  getChatHistory,
  getCustomerById,
  getCustomerDue,
  getLastConfirmedOrder,
  getLatestDraftOrder,
  priceItemsFromCatalog,
} from "@/lib/db";
import { parseCustomerOrderMessage } from "@/lib/llm";
import { recall } from "@/lib/memory";

const ChatRequestSchema = z.object({
  shopId: z.number().int().positive().default(1),
  customerId: z.number().int().positive(),
  message: z.string().trim().min(1, "Message cannot be empty.").max(1000),
});

export async function GET(req: NextRequest) {
  const customerIdParam = req.nextUrl.searchParams.get("customerId");
  const customerId = Number(customerIdParam);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    return NextResponse.json({ error: "Valid customerId is required." }, { status: 400 });
  }

  const customer = await getCustomerById(customerId);
  if (!customer) {
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  }

  const [messages, dueSummary, lastConfirmedOrder, latestDraft] = await Promise.all([
    getChatHistory(customerId),
    getCustomerDue(customerId),
    getLastConfirmedOrder(customerId),
    getLatestDraftOrder(customerId),
  ]);

  return NextResponse.json({
    customer,
    due: dueSummary.due,
    lastConfirmedOrder,
    latestDraft,
    messages,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsedBody = ChatRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues[0]?.message || "Invalid chat request." },
        { status: 400 }
      );
    }

    const { shopId, customerId, message } = parsedBody.data;
    const customer = await getCustomerById(customerId);
    if (!customer || customer.shop_id !== shopId) {
      return NextResponse.json({ error: "Customer not found in this shop." }, { status: 404 });
    }

    // 1. Save customer's message to chat log
    await appendChatMessage({
      shopId,
      customerId,
      role: "customer",
      content: message,
    });

    // 2. BEFORE drafting: recall customer memory via Geniffy briefing()
    const recallResult = await recall(shopId, customerId, message);

    // 3. Load last confirmed order + catalog units from SQLite
    const lastOrder = await getLastConfirmedOrder(customerId);
    const catalogHints = (await getCatalogItems(shopId)).map((c) => ({
      name: c.name,
      unit: c.unit,
    }));

    // 4. Parse intent into strict zod-validated JSON (no prices/totals from LLM)
    const llmResult = await parseCustomerOrderMessage({
      customerName: customer.name,
      customerLanguage: customer.language,
      message,
      memoryBriefing: recallResult.briefing,
      lastConfirmedOrderItems: lastOrder?.items ?? null,
      catalogHints,
    });

    if (!llmResult.ok || !llmResult.data) {
      const fallbackText =
        llmResult.error || "Sorry, I could not process that message right now. Please try again.";
      await appendChatMessage({
        shopId,
        customerId,
        role: "assistant",
        content: fallbackText,
      });
      return NextResponse.json(
        {
          ok: false,
          error: fallbackText,
          requestId: llmResult.requestId,
          memoryBriefing: recallResult.briefing,
          memoryError: recallResult.error,
        },
        { status: 502 }
      );
    }

    const parsedOrder = llmResult.data;

    if (parsedOrder.needs_clarification || parsedOrder.items.length === 0) {
      const question =
        parsedOrder.question.trim() ||
        "Could you please share the exact items and quantities you need?";
      await appendChatMessage({
        shopId,
        customerId,
        role: "assistant",
        content: question,
      });

      return NextResponse.json({
        ok: true,
        needsClarification: true,
        question,
        language: parsedOrder.language,
        memoryBriefing: recallResult.briefing,
        memoryError: recallResult.error,
        requestId: llmResult.requestId,
      });
    }

    // 5. Compute prices & totals deterministically in SQLite/TypeScript
    const priced = await priceItemsFromCatalog(shopId, parsedOrder.items);
    const draftOrder = await createDraftOrder({
      customerId,
      items: priced.items,
      total: priced.total,
      deliverOn: getTodayIST(),
    });

    const summaryLine = priced.items
      .map((i) => `${i.qty} ${i.unit} ${i.name}`)
      .join(", ");
    const replyText = priced.hasUnpricedItems
      ? `Draft #${draftOrder.id} created: ${summaryLine}. Sent to owner for pricing & confirmation.`
      : `Draft #${draftOrder.id} created: ${summaryLine} (Estimated ₹${draftOrder.total}). Waiting for owner approval.`;

    await appendChatMessage({
      shopId,
      customerId,
      role: "assistant",
      content: replyText,
      orderId: draftOrder.id,
    });

    return NextResponse.json({
      ok: true,
      needsClarification: false,
      draftOrder: {
        ...draftOrder,
        items: priced.items,
      },
      hasUnpricedItems: priced.hasUnpricedItems,
      language: parsedOrder.language,
      replyText,
      memoryBriefing: recallResult.briefing,
      memoryError: recallResult.error,
      requestId: llmResult.requestId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process customer message.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
