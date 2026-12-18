import { NextRequest, NextResponse } from "next/server";
import { requireAnySession } from "@/lib/auth";
import { getCustomerPortalHistory } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await requireAnySession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { session } = auth;
  let targetCustomerId = session.customerId ?? 0;

  if (session.role === "owner") {
    const paramId = Number(req.nextUrl.searchParams.get("customerId"));
    if (!Number.isInteger(paramId) || paramId <= 0) {
      return NextResponse.json({ error: "Valid customerId is required." }, { status: 400 });
    }
    targetCustomerId = paramId;
  }

  const portal = await getCustomerPortalHistory(session.shopId, targetCustomerId);
  if (!portal) {
    return NextResponse.json({ error: "Customer not found in this shop." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, ...portal });
}
