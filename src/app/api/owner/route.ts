import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { getTodayIST } from "@/lib/date";
import {
  getAllOrdersWithCustomers,
  getBusinessIntelligence,
  getCatalogItems,
  getDraftOrders,
  getShopCustomersWithDues,
  getTodayCollections,
  getTodayDeliveries,
} from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const shopId = auth.session.shopId;
  const today = getTodayIST();

  const [bi, allOrders, drafts, deliveries, collections, customers, catalog] = await Promise.all([
    getBusinessIntelligence(shopId, today),
    getAllOrdersWithCustomers(shopId),
    getDraftOrders(shopId),
    getTodayDeliveries(shopId, today),
    getTodayCollections(shopId, today),
    getShopCustomersWithDues(shopId),
    getCatalogItems(shopId),
  ]);

  return NextResponse.json({
    shopId,
    shop: auth.session.shop,
    owner: auth.session.owner,
    today,
    stats: bi.stats,
    businessIntelligence: bi,
    allOrders,
    drafts,
    deliveries,
    collections,
    customers,
    catalog,
  });
}
