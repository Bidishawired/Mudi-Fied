import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { countOwners } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const [session, ownerCount] = await Promise.all([
      getSessionFromRequest(req),
      countOwners(),
    ]);

    if (!session) {
      return NextResponse.json({
        authenticated: false,
        hasAnyOwner: ownerCount > 0,
      });
    }

    return NextResponse.json({
      authenticated: true,
      hasAnyOwner: ownerCount > 0,
      role: session.role,
      shopId: session.shopId,
      shop: session.shop,
      owner: session.owner ?? null,
      customer: session.customer ?? null,
    });
  } catch {
    return NextResponse.json(
      { authenticated: false, error: "Could not read session state." },
      { status: 500 }
    );
  }
}
