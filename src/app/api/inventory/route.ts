import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import {
  adjustCatalogStock,
  getCatalogItems,
  getLowStockItems,
  upsertCatalogItem,
} from "@/lib/db";

const UpsertProductSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(120),
  aliases: z.array(z.string().trim().min(1)).optional(),
  unit: z.string().trim().min(1).max(30),
  pricePerUnit: z.number().nonnegative().max(100000),
  stockQty: z.number().nonnegative().max(1000000),
  lowStockThreshold: z.number().nonnegative().max(100000).optional(),
});

const PatchStockSchema = z.object({
  itemId: z.number().int().positive(),
  stockQty: z.number().nonnegative().max(1000000),
  lowStockThreshold: z.number().nonnegative().max(100000).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const shopId = auth.session.shopId;
    const [items, lowStockItems] = await Promise.all([
      getCatalogItems(shopId),
      getLowStockItems(shopId),
    ]);
    return NextResponse.json({
      ok: true,
      items,
      lowStockItems,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load inventory.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const parsed = UpsertProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid product data." },
        { status: 400 }
      );
    }

    const item = await upsertCatalogItem({
      shopId: auth.session.shopId,
      ...parsed.data,
      actorId: auth.session.ownerId ?? null,
    });

    const lowStockItems = await getLowStockItems(auth.session.shopId);

    return NextResponse.json(
      {
        ok: true,
        item,
        lowStockItems,
      },
      { status: parsed.data.id ? 200 : 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save product.";
    const status = /not found/i.test(message) ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const parsed = PatchStockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid stock update." },
        { status: 400 }
      );
    }

    const updated = await adjustCatalogStock({
      shopId: auth.session.shopId,
      itemId: parsed.data.itemId,
      stockQty: parsed.data.stockQty,
      lowStockThreshold: parsed.data.lowStockThreshold,
      actorId: auth.session.ownerId ?? null,
    });
    if (!updated) {
      return NextResponse.json({ error: "Product not found in your shop." }, { status: 404 });
    }

    const lowStockItems = await getLowStockItems(auth.session.shopId);

    return NextResponse.json({
      ok: true,
      item: updated,
      lowStockItems,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update stock.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
