import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import { formatShortDateIST, getTodayIST } from "@/lib/date";
import {
  confirmOrderInDb,
  getCustomerById,
  getLatestCustomerMessage,
  getOrderById,
} from "@/lib/db";
import { remember } from "@/lib/memory";

const ConfirmOrderSchema = z.object({
  items: z
    .array(
      z.object({
        catalogItemId: z.number().int().positive().nullable().optional(),
        name: z.string().trim().min(1),
        qty: z.number().positive(),
        unit: z.string().trim().min(1),
      })
    )
    .optional(),
  discount: z.number().nonnegative().optional(),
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
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
    }

    const shopId = auth.session.shopId;
    const existing = await getOrderById(orderId, shopId);
    if (!existing) {
      return NextResponse.json({ error: "Order not found in your shop." }, { status: 404 });
    }

    const customer = await getCustomerById(existing.customer_id, shopId);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found in your shop." }, { status: 404 });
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
    const { order, paidAmount, dueAfter } = await confirmOrderInDb({
      shopId,
      orderId,
      items: input.items,
      discount: input.discount,
      deliverOn: input.deliverOn ?? existing.deliver_on ?? getTodayIST(),
      paidAmount: input.paidAmount,
      paymentPromise: input.paymentPromise ?? null,
      actorId: auth.session.ownerId,
    });

    // AFTER owner confirmation: remember customer's message + dated factual outcome
    const todayISO = getTodayIST();
    const dateLabel = formatShortDateIST(todayISO);
    const itemsText = order.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(" + ");
    const customerMsg = input.customerMessage || (await getLatestCustomerMessage(customer.id));
    const msgSnippet = customerMsg ? ` Customer said: "${customerMsg}".` : "";
    const orderOutcome =
      paidAmount > 0
        ? `order #${order.id}: ordered ${itemsText}, paid ₹${paidAmount} of ₹${order.total}, owes ₹${dueAfter} total.${msgSnippet}`
        : `order #${order.id}: ordered ${itemsText} (₹${order.total}), paid ₹0, owes ₹${dueAfter} total.${msgSnippet}`;

    const memoryRes = await remember(shopId, customer.id, orderOutcome, {
      date: todayISO,
      title: `${dateLabel} order #${order.id}`,
      kind: "order",
      externalId: `shop-${shopId}-order-${order.id}`,
    });

    let promiseMemoryWarning: string | undefined;
    if (input.paymentPromise && input.paymentPromise.dueDate && input.paymentPromise.note) {
      const promiseRes = await remember(
        shopId,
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
