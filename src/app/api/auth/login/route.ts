import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAuthSession, setSessionCookie, verifyPassword } from "@/lib/auth";
import { getOwnerByEmail, getShopById } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const LoginSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `auth_login:${getClientIp(req)}`,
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
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login credentials." },
        { status: 400 }
      );
    }

    const owner = await getOwnerByEmail(parsed.data.email);
    if (!owner || !verifyPassword(parsed.data.password, owner.password_hash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const shop = await getShopById(owner.shop_id);
    const session = await createAuthSession({
      role: "owner",
      shopId: owner.shop_id,
      ownerId: owner.id,
    });

    const res = NextResponse.json({
      ok: true,
      role: "owner",
      owner: {
        id: owner.id,
        shop_id: owner.shop_id,
        name: owner.name,
        email: owner.email,
        created_at: owner.created_at,
      },
      shop,
    });
    setSessionCookie(res, session.cookieValue, session.expiresAt);
    return res;
  } catch {
    return NextResponse.json({ error: "Authentication service error." }, { status: 500 });
  }
}
