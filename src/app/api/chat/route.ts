import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnySession } from "@/lib/auth";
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
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const ChatRequestSchema = z.object({
  customerId: z.number().int().positive().optional(),
  message: z.string().trim().min(1, "Message cannot be empty.").max(1000),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAnySession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { session } = auth;
  let customerId = session.customerId ?? 0;

  if (session.role === "owner") {
    const paramId = Number(req.nextUrl.searchParams.get("customerId"));
    if (!Number.isInteger(paramId) || paramId <= 0) {
      return NextResponse.json({ error: "Valid customerId is required." }, { status: 400 });
    }
    customerId = paramId;
  } else {
    const paramId = req.nextUrl.searchParams.get("customerId");
    if (paramId && Number(paramId) !== session.customerId) {
      return NextResponse.json({ error: "Cannot access another customer's chat." }, { status: 403 });
    }
  }

  const customer = await getCustomerById(customerId, session.shopId);
  if (!customer) {
    return NextResponse.json({ error: "Customer not found in this shop." }, { status: 404 });
  }

  const [messages, dueSummary, lastConfirmedOrder, latestDraft] = await Promise.all([
    getChatHistory(customerId, 30, session.shopId),
    getCustomerDue(customerId, session.shopId),
    getLastConfirmedOrder(customerId, session.shopId),
    getLatestDraftOrder(customerId, session.shopId),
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
  const auth = await requireAnySession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { session } = auth;
  const rl = checkRateLimit({
    key: `ai_chat:${session.sessionId}:${getClientIp(req)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many messages sent quickly. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsedBody = ChatRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues[0]?.message || "Invalid chat request." },
        { status: 400 }
      );
    }

    const shopId = session.shopId;
    let customerId = session.customerId ?? 0;

    if (session.role === "owner") {
      if (!parsedBody.data.customerId) {
        return NextResponse.json({ error: "customerId is required." }, { status: 400 });
      }
      customerId = parsedBody.data.customerId;
    } else if (
      parsedBody.data.customerId &&
      parsedBody.data.customerId !== session.customerId
    ) {
      return NextResponse.json(
        { error: "Cannot place orders for another customer." },
        { status: 403 }
      );
    }

    const { message, idempotencyKey } = parsedBody.data;
    const customer = await getCustomerById(customerId, shopId);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found in this shop." }, { status: 404 });
    }

    // 1. Save customer's message to chat log
    await appendChatMessage({
      shopId,
      customerId,
      role: "customer",
      content: message,
    });

    // 2. BEFORE drafting: recall customer memory via Geniffy briefing() (graceful fallback on failure)
    const recallResult = await recall(shopId, customerId, message);

    // 3. Load last confirmed order + SQL due + catalog hints from DB
    const [lastOrder, dueSummary, catalogItems] = await Promise.all([
      getLastConfirmedOrder(customerId, shopId),
      getCustomerDue(customerId, shopId),
      getCatalogItems(shopId),
    ]);
    const catalogHints = catalogItems.map((c) => ({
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
      currentDue: dueSummary.due,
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
        intent: parsedOrder.intent,
        paymentIntent: parsedOrder.payment_intent,
        question,
        language: parsedOrder.language,
        memoryBriefing: recallResult.briefing,
        memoryError: recallResult.error,
        requestId: llmResult.requestId,
      });
    }

    // 5. Compute prices & totals deterministically in SQLite/TypeScript (never via LLM)
    const priced = await priceItemsFromCatalog(shopId, parsedOrder.items);
    const draftOrder = await createDraftOrder({
      customerId,
      items: priced.items,
      total: priced.total,
      deliverOn: getTodayIST(),
      idempotencyKey: idempotencyKey ?? null,
    });

    const summaryLine = priced.items
      .map((i) => `${i.qty} ${i.unit} ${i.name}`)
      .join(", ");
    const replyText = priced.hasUnpricedItems
      ? `Draft #${draftOrder.id} created: ${summaryLine}. Sent to owner for catalog pricing & confirmation.`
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
      intent: parsedOrder.intent,
      paymentIntent: parsedOrder.payment_intent,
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
