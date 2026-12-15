import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { formatShortDateIST, getTodayIST } from "@/lib/date";
import { getCustomerById, recordPaymentInDb } from "@/lib/db";
import { correct, remember } from "@/lib/memory";

const PaymentSchema = z.object({
  customerId: z.number().int().positive(),
  orderId: z.number().int().positive().nullable().optional(),
  amount: z.number().positive("Payment amount must be greater than 0."),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment payload." },
        { status: 400 }
      );
    }

    const { customerId, orderId, amount } = parsed.data;
    const customer = getCustomerById(customerId);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }

    const { paymentId, dueAfter } = recordPaymentInDb({
      customerId,
      orderId: orderId ?? null,
      amount,
    });

    const todayISO = getTodayIST();
    const dateLabel = formatShortDateIST(todayISO);

    const correctedSummary =
      dueAfter <= 0
        ? `paid ₹${amount} on ${dateLabel}; all dues are now cleared (owes ₹0).`
        : `paid ₹${amount} on ${dateLabel}; now owes ₹${dueAfter} total.`;

    const correctRes = await correct(customer.shop_id, customer.id, {
      kind: "order",
      date: todayISO,
      text: correctedSummary,
    });

    const paymentMemRes = await remember(
      customer.shop_id,
      customer.id,
      `paid ₹${amount}${orderId ? ` toward order #${orderId}` : ""}; remaining due is ₹${dueAfter}.`,
      {
        date: todayISO,
        title: `${dateLabel} payment #${paymentId}`,
        kind: "payment",
      }
    );

    return NextResponse.json({
      ok: true,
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
