import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { formatShortDateIST, getTodayIST } from "@/lib/date";
import {
  confirmOrderInDb,
  getCustomerById,
  getLatestCustomerMessage,
  getOrderById,
  priceItemsFromCatalog,
} from "@/lib/db";
import { remember } from "@/lib/memory";

const ConfirmOrderSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        qty: z.number().positive(),
        unit: z.string().min(1),
        unitPrice: z.number().nonnegative().nullable().optional(),
        lineTotal: z.number().nonnegative().nullable().optional(),
      })
    )
    .optional(),
  total: z.number().nonnegative().optional(),
  deliverOn: z.string().trim().min(4).optional().nullable(),
  paidAmount: z.number().nonnegative().default(0),
  paymentPromise: z
    .object({
      dueDate: z.string().trim().min(4),
      note: z.string().trim().min(1),
    })
    .nullable()
    .optional(),
  customerMessage: z.string().trim().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
    }

    const existing = await getOrderById(orderId);
    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const customer = await getCustomerById(existing.customer_id);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = ConfirmOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid confirmation payload." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let finalItems = existing.items;
    let finalTotal = existing.total;

    if (input.items) {
      const repriced = await priceItemsFromCatalog(customer.shop_id, input.items);
      finalItems = repriced.items;
      finalTotal = input.total !== undefined ? input.total : repriced.total;
    } else if (input.total !== undefined) {
      finalTotal = input.total;
    }

    const { order, paidAmount, dueAfter } = await confirmOrderInDb({
      orderId,
      items: finalItems,
      total: finalTotal,
      deliverOn: input.deliverOn ?? existing.deliver_on ?? getTodayIST(),
      paidAmount: input.paidAmount,
      paymentPromise: input.paymentPromise ?? null,
    });

    // AFTER owner confirmation: remember customer's message + dated factual outcome
    const todayISO = getTodayIST();
    const dateLabel = formatShortDateIST(todayISO);
    const itemsText = order.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(" + ");
    const customerMsg = input.customerMessage || (await getLatestCustomerMessage(customer.id));
    const msgSnippet = customerMsg ? ` Customer said: "${customerMsg}".` : "";
    const orderOutcome =
      paidAmount > 0
        ? `ordered ${itemsText}, paid ₹${paidAmount} of ₹${order.total}, owes ₹${dueAfter} total.${msgSnippet}`
        : `ordered ${itemsText} (₹${order.total}), paid ₹0, owes ₹${dueAfter} total.${msgSnippet}`;

    const memoryRes = await remember(customer.shop_id, customer.id, orderOutcome, {
      date: todayISO,
      title: `${dateLabel} order #${order.id}`,
      kind: "order",
    });

    let promiseMemoryWarning: string | undefined;
    if (input.paymentPromise && input.paymentPromise.dueDate && input.paymentPromise.note) {
      const promiseRes = await remember(
        customer.shop_id,
        customer.id,
        `promised to pay by ${input.paymentPromise.dueDate}: ${input.paymentPromise.note}`,
        {
          date: todayISO,
          title: `${dateLabel} payment promise`,
          kind: "promise",
        }
      );
      if (!promiseRes.ok) {
        promiseMemoryWarning = promiseRes.error;
      }
    }

    return NextResponse.json({
      ok: true,
      order,
      paidAmount,
      dueAfter,
      memorySaved: memoryRes.ok,
      memoryWarning: memoryRes.error || promiseMemoryWarning,
      memoryRequestId: memoryRes.requestId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to confirm order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
