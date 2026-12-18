import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import { getTodayIST } from "@/lib/date";
import {
  appendChatMessage,
  createDraftOrder,
  getCatalogItems,
  getCustomerById,
  listCustomers,
  priceItemsFromCatalog,
} from "@/lib/db";
import {
  formatWhatsAppConfirmationMessage,
  parseWhatsAppAssistantMessage,
} from "@/lib/llm";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const WhatsAppRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  customerId: z.number().int().positive().optional().nullable(),
  createDraft: z.boolean().optional().default(false),
  deliverOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = checkRateLimit({
    key: `ai_wa:${auth.session.sessionId}:${getClientIp(req)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many assistant requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = WhatsAppRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid WhatsApp assistant request." },
        { status: 400 }
      );
    }

    const shopId = auth.session.shopId;
    const todayISO = getTodayIST();

    const [customers, catalogItems] = await Promise.all([
      listCustomers(shopId),
      getCatalogItems(shopId),
    ]);

    let explicitCustomer = null;
    if (parsed.data.customerId) {
      explicitCustomer = await getCustomerById(parsed.data.customerId, shopId);
      if (!explicitCustomer) {
        return NextResponse.json(
          { error: "Selected customer not found in your shop." },
          { status: 404 }
        );
      }
    }

    const aiResult = await parseWhatsAppAssistantMessage({
      message: parsed.data.message,
      customers: customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        language: c.language,
      })),
      catalogHints: catalogItems.map((c) => ({ name: c.name, unit: c.unit })),
      todayISO,
    });

    if (!aiResult.ok || !aiResult.data) {
      return NextResponse.json(
        { error: aiResult.error || "Could not parse WhatsApp message.", requestId: aiResult.requestId },
        { status: 502 }
      );
    }

    const extracted = aiResult.data;
    const matchedCustomer =
      explicitCustomer ??
      customers.find((c) => c.id === extracted.matched_customer_id) ??
      null;

    const priced = await priceItemsFromCatalog(shopId, extracted.items);
    const deliverOn =
      parsed.data.deliverOn ||
      (/^\d{4}-\d{2}-\d{2}$/.test(extracted.deliver_on) ? extracted.deliver_on : todayISO);
    const replyLang = matchedCustomer?.language ?? extracted.language;

    let draftOrder = null;
    if (parsed.data.createDraft) {
      if (!matchedCustomer) {
        return NextResponse.json(
          { error: "Please select a customer before creating a draft order." },
          { status: 400 }
        );
      }
      if (priced.items.length === 0) {
        return NextResponse.json(
          { error: "No valid order items extracted from the message." },
          { status: 400 }
        );
      }

      draftOrder = await createDraftOrder({
        customerId: matchedCustomer.id,
        items: priced.items,
        total: priced.total,
        deliverOn,
        idempotencyKey: parsed.data.idempotencyKey ?? null,
      });

      await appendChatMessage({
        shopId,
        customerId: matchedCustomer.id,
        role: "customer",
        content: `[WhatsApp Paste] ${parsed.data.message}`,
      });
      await appendChatMessage({
        shopId,
        customerId: matchedCustomer.id,
        role: "assistant",
        content: `WhatsApp Draft #${draftOrder.id} created (₹${draftOrder.total}). Awaiting owner confirmation.`,
        orderId: draftOrder.id,
      });
    }

    const confirmationText =
      priced.items.length > 0
        ? formatWhatsAppConfirmationMessage({
            customerName: matchedCustomer?.name || extracted.customer_hint || "Customer",
            items: priced.items,
            total: priced.total,
            deliverOn,
            language: replyLang,
            orderId: draftOrder?.id ?? null,
          })
        : "";

    return NextResponse.json({
      ok: true,
      matchedCustomer,
      customerHint: extracted.customer_hint,
      deliverOn,
      items: priced.items,
      total: priced.total,
      hasUnpricedItems: priced.hasUnpricedItems,
      needsClarification: extracted.needs_clarification || priced.items.length === 0,
      question: extracted.question,
      language: replyLang,
      confirmationText,
      draftOrder,
      requestId: aiResult.requestId,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process WhatsApp message.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
