import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import { formatShortDateIST, getTodayIST } from "@/lib/date";
import { getCustomerById, recordPaymentInDb } from "@/lib/db";
import { correct, remember } from "@/lib/memory";

const PaymentSchema = z.object({
  customerId: z.number().int().positive(),
  orderId: z.number().int().positive().nullable().optional(),
  amount: z.number().positive("Payment amount must be greater than 0."),
  note: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
  allowOverpayment: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const parsed = PaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment payload." },
        { status: 400 }
      );
    }

    const shopId = auth.session.shopId;
    const { customerId, orderId, amount, note, idempotencyKey, allowOverpayment } = parsed.data;
    const customer = await getCustomerById(customerId, shopId);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found in your shop." }, { status: 404 });
    }

    const { paymentId, dueAfter, duplicate } = await recordPaymentInDb({
      shopId,
      customerId,
      orderId: orderId ?? null,
      amount,
      note: note ?? null,
      idempotencyKey: idempotencyKey ?? null,
      allowOverpayment: Boolean(allowOverpayment),
      actorId: auth.session.ownerId,
    });

    if (duplicate) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        paymentId,
        dueAfter,
        memoryCorrected: false,
        memorySaved: false,
      });
    }

    const todayISO = getTodayIST();
    const dateLabel = formatShortDateIST(todayISO);

    const correctedSummary =
      dueAfter <= 0
        ? `paid ₹${amount} on ${dateLabel}; all dues are now cleared (owes ₹0).`
        : `paid ₹${amount} on ${dateLabel}; now owes ₹${dueAfter} total.`;

    const correctRes = await correct(shopId, customer.id, {
      kind: "order",
      date: todayISO,
      text: correctedSummary,
    });

    const paymentMemRes = await remember(
      shopId,
      customer.id,
      `paid ₹${amount}${orderId ? ` toward order #${orderId}` : ""} on ${dateLabel}.`,
      {
        date: todayISO,
        title: `${dateLabel} payment #${paymentId}`,
        kind: "payment",
        externalId: `shop-${shopId}-payment-${paymentId}`,
      }
    );

    return NextResponse.json({
      ok: true,
      duplicate: false,
      paymentId,
      dueAfter,
      memoryCorrected: correctRes.corrected,
      memorySaved: paymentMemRes.ok,
      memoryWarning: correctRes.error || paymentMemRes.error,
      requestId: correctRes.requestId || paymentMemRes.requestId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to record payment.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
