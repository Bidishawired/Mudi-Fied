import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createAuthSession,
  hashPassword,
  setSessionCookie,
  verifyOwnerClaimCode,
} from "@/lib/auth";
import {
  BootstrapAlreadyCompletedError,
  BootstrapRequiredError,
  bootstrapFirstOwnerInDb,
  createOwnerWithShop,
  isOwnerBootstrapped,
} from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isSafeGoogleMapsUrl, parseGoogleMapsCoordinates } from "@/lib/maps";

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(120),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  shopName: z.string().trim().min(2, "Shop name must be at least 2 characters.").max(100),
  phone: z.string().trim().max(30).optional().default(""),
  address: z.string().trim().max(200).optional().default(""),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  mapUrl: z.string().trim().max(500).nullable().optional(),
  claimCode: z.string().trim().max(200).optional(),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `auth_register:${getClientIp(req)}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please wait a minute and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details." },
        { status: 400 }
      );
    }

    const bootstrapped = await isOwnerBootstrapped();
    const providedClaimCode = parsed.data.claimCode?.trim() || "";

    if (!bootstrapped) {
      if (!providedClaimCode) {
        return NextResponse.json(
          {
            error:
              "Initial shop setup is protected. Run the server CLI (npm run bootstrap-owner) or enter a valid OWNER_CLAIM_CODE configured on the server.",
          },
          { status: 403 }
        );
      }
      if (!verifyOwnerClaimCode(providedClaimCode)) {
        return NextResponse.json(
          { error: "Invalid or unconfigured one-time OWNER_CLAIM_CODE." },
          { status: 403 }
        );
      }
    } else if (providedClaimCode.length > 0) {
      return NextResponse.json(
        {
          error:
            "Initial owner bootstrap is already completed and permanently disabled. Claim codes cannot be reused.",
        },
        { status: 403 }
      );
    }

    let latitude = parsed.data.latitude ?? null;
    let longitude = parsed.data.longitude ?? null;
    let mapUrl = parsed.data.mapUrl ? parsed.data.mapUrl.trim() : null;

    if (mapUrl) {
      if (!isSafeGoogleMapsUrl(mapUrl)) {
        const extracted = parseGoogleMapsCoordinates(mapUrl);
        if (!extracted) {
          return NextResponse.json(
            {
              error:
                "Please enter a valid https:// Google Maps link or 'latitude, longitude' coordinates.",
            },
            { status: 400 }
          );
        }
        latitude = extracted.latitude;
        longitude = extracted.longitude;
        mapUrl = `https://www.google.com/maps/search/?api=1&query=${extracted.latitude},${extracted.longitude}`;
      } else if (latitude == null || longitude == null) {
        const extracted = parseGoogleMapsCoordinates(mapUrl);
        if (extracted) {
          latitude = extracted.latitude;
          longitude = extracted.longitude;
        }
      }
    }

    const passwordHash = hashPassword(parsed.data.password);
    const { owner, shop } = !bootstrapped
      ? await bootstrapFirstOwnerInDb({
          name: parsed.data.name,
          email: parsed.data.email,
          passwordHash,
          shopName: parsed.data.shopName,
          phone: parsed.data.phone,
          address: parsed.data.address,
          latitude,
          longitude,
          mapUrl,
          method: "claim_code",
        })
      : await createOwnerWithShop({
          name: parsed.data.name,
          email: parsed.data.email,
          passwordHash,
          shopName: parsed.data.shopName,
          phone: parsed.data.phone,
          address: parsed.data.address,
          latitude,
          longitude,
          mapUrl,
        });

    const session = await createAuthSession({
      role: "owner",
      shopId: shop.id,
      ownerId: owner.id,
    });

    const res = NextResponse.json(
      {
        ok: true,
        role: "owner",
        owner,
        shop,
      },
      { status: 201 }
    );
    setSessionCookie(res, session.cookieValue, session.expiresAt);
    return res;
  } catch (err) {
    if (err instanceof BootstrapAlreadyCompletedError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof BootstrapRequiredError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Could not complete registration.";
    const status = /already exists/i.test(msg) ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
