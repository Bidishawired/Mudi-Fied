import { NextRequest, NextResponse } from "next/server";
import { getTodayIST } from "@/lib/date";
import {
  getAllOrdersWithCustomers,
  getCatalogItems,
  getDraftOrders,
  getOwnerDashboardStats,
  getShopCustomersWithDues,
  getTodayCollections,
  getTodayDeliveries,
} from "@/lib/db";

export async function GET(req: NextRequest) {
  const shopIdParam = req.nextUrl.searchParams.get("shopId") ?? "1";
  const shopId = Number(shopIdParam);
  if (!Number.isInteger(shopId) || shopId <= 0) {
    return NextResponse.json({ error: "Valid shopId is required." }, { status: 400 });
  }

  const today = getTodayIST();
  return NextResponse.json({
    shopId,
    today,
    stats: getOwnerDashboardStats(shopId, today),
    allOrders: getAllOrdersWithCustomers(shopId),
    drafts: getDraftOrders(shopId),
    deliveries: getTodayDeliveries(shopId, today),
    collections: getTodayCollections(shopId, today),
    customers: getShopCustomersWithDues(shopId),
    catalog: getCatalogItems(shopId),
  });
}
