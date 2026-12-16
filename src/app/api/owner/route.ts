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
  const [stats, allOrders, drafts, deliveries, collections, customers, catalog] = await Promise.all([
    getOwnerDashboardStats(shopId, today),
    getAllOrdersWithCustomers(shopId),
    getDraftOrders(shopId),
    getTodayDeliveries(shopId, today),
    getTodayCollections(shopId, today),
    getShopCustomersWithDues(shopId),
    getCatalogItems(shopId),
  ]);

  return NextResponse.json({
    shopId,
    today,
    stats,
    allOrders,
    drafts,
    deliveries,
    collections,
    customers,
    catalog,
  });
}
