import { NextRequest, NextResponse } from "next/server";
import { getCatalogItems } from "@/lib/db";

export async function GET(req: NextRequest) {
  const shopId = Number(req.nextUrl.searchParams.get("shopId") ?? "1");
  if (!Number.isInteger(shopId) || shopId <= 0) {
    return NextResponse.json({ error: "Valid shopId is required." }, { status: 400 });
  }

  return NextResponse.json({
    shopId,
    catalog: await getCatalogItems(shopId),
  });
}
