import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { formatShortDateIST, getTodayIST } from "@/lib/date";
import {
  getCustomerById,
  getCustomerDue,
  getOrderById,
  markOrderDeliveredInDb,
  priceItemsFromCatalog,
  updateDraftOrder,
} from "@/lib/db";
import { correct, remember } from "@/lib/memory";

const PatchOrderSchema = z.object({
  action: z.enum(["deliver", "edit"]),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        qty: z.number().positive(),
        unit: z.string().min(1),
      })
    )
    .optional(),
  total: z.number().nonnegative().optional(),
  deliverOn: z.string().trim().min(4).optional().nullable(),
});

export async function PATCH(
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
      const updated = await markOrderDeliveredInDb(orderId);
      const itemsText = existing.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(" + ");
      const memRes = await remember(
        customer.shop_id,
        customer.id,
        `order #${orderId} (${itemsText}, ₹${existing.total}) delivered on ${dateLabel}.`,
        {
          date: todayISO,
          title: `${dateLabel} delivery #${orderId}`,
          kind: "delivery",
        }
      );

      return NextResponse.json({
        ok: true,
        order: updated,
        memorySaved: memRes.ok,
        memoryWarning: memRes.error,
      });
    }

    // Edit order items/total/deliverOn
    let nextItems = existing.items;
    let nextTotal = parsed.data.total ?? existing.total;

    if (parsed.data.items) {
      const repriced = await priceItemsFromCatalog(customer.shop_id, parsed.data.items);
      nextItems = repriced.items;
      nextTotal = parsed.data.total !== undefined ? parsed.data.total : repriced.total;
    }

    const updated = await updateDraftOrder({
      orderId,
      items: nextItems,
      total: nextTotal,
      deliverOn: parsed.data.deliverOn,
    });

    // If order was already confirmed/delivered, correct stale Geniffy memory
    let memoryWarning: string | undefined;
    if (existing.status !== "draft" && updated) {
      const { due } = await getCustomerDue(customer.id);
      const itemsText = nextItems.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(" + ");
      const corrRes = await correct(customer.shop_id, customer.id, {
        kind: "order",
        date: todayISO,
        text: `order #${orderId} updated to ${itemsText} (₹${nextTotal}); current total due is ₹${due}.`,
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
