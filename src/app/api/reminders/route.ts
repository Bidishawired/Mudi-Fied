import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import { getTodayIST } from "@/lib/date";
import {
  getCustomerById,
  getCustomerDue,
  getCustomerLastPayment,
  getTodayCollections,
} from "@/lib/db";
import { buildReminderDraft } from "@/lib/llm";

const ReminderSchema = z.object({
  customerId: z.number().int().positive(),
  language: z.enum(["en", "bn", "hinglish"]).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const parsed = ReminderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Valid customerId is required." },
        { status: 400 }
      );
    }

    const shopId = auth.session.shopId;
    const customer = await getCustomerById(parsed.data.customerId, shopId);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found in your shop." }, { status: 404 });
    }

    const [{ due }, collections, lastPayment] = await Promise.all([
      getCustomerDue(customer.id, shopId),
      getTodayCollections(shopId, getTodayIST()),
      getCustomerLastPayment(customer.id),
    ]);

    const entry = collections.find((c) => c.customer_id === customer.id);
    const language = parsed.data.language ?? customer.language;

    const draft = buildReminderDraft({
      customerName: customer.name,
      due,
      language,
      openPromises: entry?.open_promises ?? [],
      lastPayment,
    });

    return NextResponse.json({
      ok: true,
      customerId: customer.id,
      customerName: customer.name,
      due,
      language,
      lastPayment,
      draft,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to draft reminder.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
