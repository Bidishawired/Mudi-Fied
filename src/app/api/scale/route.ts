import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getTodayIST } from "@/lib/date";
import {
  appendChatMessage,
  createDraftOrder,
  getCustomerById,
  listCustomers,
  priceItemsFromCatalog,
} from "@/lib/db";

const ScaleSchema = z.object({
  shopId: z.number().int().positive().default(1),
  customer: z.union([z.number().int().positive(), z.string().trim().min(1)]),
  item: z.string().trim().min(1),
  kg: z.number().positive("Weight (kg) must be greater than 0.").max(500),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ScaleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid scale reading payload." },
        { status: 400 }
      );
    }

    const { shopId, customer: customerRef, item, kg } = parsed.data;
    let customer =
      typeof customerRef === "number" ? await getCustomerById(customerRef) : undefined;

    if (!customer && typeof customerRef === "string") {
      const asNum = Number(customerRef);
      if (Number.isInteger(asNum) && asNum > 0) {
        customer = await getCustomerById(asNum);
      } else {
        const lower = customerRef.toLowerCase();
        customer = (await listCustomers(shopId)).find((c) => c.name.toLowerCase() === lower);
      }
    }

    if (!customer || customer.shop_id !== shopId) {
      return NextResponse.json(
        { error: `Customer "${customerRef}" not found in shop ${shopId}.` },
        { status: 404 }
      );
    }

    const roundedKg = Math.round(kg * 1000) / 1000;
    const priced = await priceItemsFromCatalog(shopId, [{ name: item, qty: roundedKg, unit: "kg" }]);
    const draftOrder = await createDraftOrder({
      customerId: customer.id,
      items: priced.items,
      total: priced.total,
      deliverOn: getTodayIST(),
    });

    await appendChatMessage({
      shopId,
      customerId: customer.id,
      role: "assistant",
      content: `ESP32 Scale reading: ${roundedKg} kg ${priced.items[0]?.name ?? item} (₹${draftOrder.total}) -> Draft #${draftOrder.id} awaiting owner approval.`,
      orderId: draftOrder.id,
    });

    return NextResponse.json({
      ok: true,
      customer: { id: customer.id, name: customer.name },
      draftOrder: { ...draftOrder, items: priced.items },
      hasUnpricedItems: priced.hasUnpricedItems,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process scale reading.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
