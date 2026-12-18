import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAuthSession, setSessionCookie, verifyPassword } from "@/lib/auth";
import { findCustomerForLogin, getShopById } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const CustomerLoginSchema = z.object({
  shopId: z.number().int().positive().default(1),
  phone: z.string().trim().min(6, "Valid phone number is required."),
  pin: z.string().trim().min(4, "Khata PIN must be at least 4 characters.").max(20),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `auth_cust_login:${getClientIp(req)}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a minute before trying again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = CustomerLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid customer login payload." },
        { status: 400 }
      );
    }

    const customer = await findCustomerForLogin({
      phone: parsed.data.phone,
      shopId: parsed.data.shopId,
    });

    if (!customer || !customer.pin_hash || !verifyPassword(parsed.data.pin, customer.pin_hash)) {
      return NextResponse.json(
        { error: "Invalid phone number or Khata PIN. Ask your shopkeeper to set/reset your PIN." },
        { status: 401 }
      );
    }

    const shop = await getShopById(customer.shop_id);
    const session = await createAuthSession({
      role: "customer",
      shopId: customer.shop_id,
      customerId: customer.id,
    });

    const res = NextResponse.json({
      ok: true,
      role: "customer",
      customer: {
        id: customer.id,
        shop_id: customer.shop_id,
        name: customer.name,
        phone: customer.phone,
        language: customer.language,
      },
      shop,
    });
    setSessionCookie(res, session.cookieValue, session.expiresAt);
    return res;
  } catch {
    return NextResponse.json({ error: "Customer authentication failed." }, { status: 500 });
  }
}
