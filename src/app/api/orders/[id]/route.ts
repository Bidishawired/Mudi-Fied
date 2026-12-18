import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import { formatShortDateIST, getTodayIST } from "@/lib/date";
import {
  cancelOrderInDb,
  getCustomerById,
  getCustomerDue,
  getOrderById,
  markOrderDeliveredInDb,
  updateDraftOrder,
} from "@/lib/db";
import { correct, remember } from "@/lib/memory";

const PatchOrderSchema = z.object({
  action: z.enum(["deliver", "edit", "cancel"]),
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
  reason: z.string().trim().max(200).optional(),
});

export async function PATCH(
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
    const parsed = PatchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order update payload." },
        { status: 400 }
      );
    }

    const todayISO = getTodayIST();
    const dateLabel = formatShortDateIST(todayISO);

    if (parsed.data.action === "deliver") {
      const updated = await markOrderDeliveredInDb(orderId, shopId, auth.session.ownerId);
      const itemsText = existing.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(" + ");
      const memRes = await remember(
        shopId,
        customer.id,
        `order #${orderId} (${itemsText}, ₹${existing.total}) delivered on ${dateLabel}.`,
        {
          date: todayISO,
          title: `${dateLabel} delivery #${orderId}`,
          kind: "delivery",
          externalId: `shop-${shopId}-delivery-${orderId}`,
        }
      );

      return NextResponse.json({
        ok: true,
        order: updated,
        memorySaved: memRes.ok,
        memoryWarning: memRes.error,
      });
    }

    if (parsed.data.action === "cancel") {
      const { order, dueAfter } = await cancelOrderInDb({
        shopId,
        orderId,
        reason: parsed.data.reason,
        actorId: auth.session.ownerId,
      });

      let memoryWarning: string | undefined;
      if (existing.status !== "draft") {
        const corrRes = await correct(shopId, customer.id, {
          kind: "order",
          date: todayISO,
          text: `order #${orderId} cancelled on ${dateLabel}; current total due is ₹${dueAfter}.`,
        });
        if (!corrRes.ok) {
          memoryWarning = corrRes.error;
        }
      }

      return NextResponse.json({
        ok: true,
        order,
        dueAfter,
        memoryWarning,
      });
    }

    // Edit order items / discount / deliverOn (server-side catalog pricing only)
    const updated = await updateDraftOrder({
      shopId,
      orderId,
      items: parsed.data.items,
      discount: parsed.data.discount,
      deliverOn: parsed.data.deliverOn,
      actorId: auth.session.ownerId,
    });

    if (!updated) {
      return NextResponse.json({ error: "Order could not be updated." }, { status: 400 });
    }

    let memoryWarning: string | undefined;
    if (existing.status !== "draft") {
      const { due } = await getCustomerDue(customer.id, shopId);
      const itemsText = updated.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(" + ");
      const corrRes = await correct(shopId, customer.id, {
        kind: "order",
        date: todayISO,
        text: `order #${orderId} updated to ${itemsText} (₹${updated.total}); current total due is ₹${due}.`,
      });
      if (!corrRes.ok) {
        memoryWarning = corrRes.error;
      }
    }

    return NextResponse.json({
      ok: true,
      order: updated,
      memoryWarning,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
