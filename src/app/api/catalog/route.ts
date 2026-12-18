import { NextRequest, NextResponse } from "next/server";
import { getCatalogItems, getShopById } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const shopId = Number(req.nextUrl.searchParams.get("shopId") ?? "1");
    if (!Number.isInteger(shopId) || shopId <= 0) {
      return NextResponse.json({ error: "Valid shopId is required." }, { status: 400 });
    }

    const [catalog, shop] = await Promise.all([
      getCatalogItems(shopId),
      getShopById(shopId),
    ]);

    return NextResponse.json({
      shopId,
      shop: shop
        ? {
            id: shop.id,
            name: shop.name,
            phone: shop.phone,
            address: shop.address,
            latitude: shop.latitude ?? null,
            longitude: shop.longitude ?? null,
            map_url: shop.map_url ?? null,
          }
        : null,
      catalog,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load shop catalog.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
