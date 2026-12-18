import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import { getShopById, updateShopLocationInDb } from "@/lib/db";
import { isSafeGoogleMapsUrl, parseGoogleMapsCoordinates } from "@/lib/maps";

const UpdateShopSchema = z.object({
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(200).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  mapUrl: z.string().trim().max(500).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const shop = await getShopById(auth.session.shopId);
  if (!shop) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, shop });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const parsed = UpdateShopSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid shop location payload." },
        { status: 400 }
      );
    }

    let latitude = parsed.data.latitude;
    let longitude = parsed.data.longitude;
    let mapUrl = parsed.data.mapUrl;

    if (typeof mapUrl === "string" && mapUrl.length > 0) {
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
    } else if (mapUrl === "") {
      mapUrl = null;
    }

    const updated = await updateShopLocationInDb({
      shopId: auth.session.shopId,
      phone: parsed.data.phone,
      address: parsed.data.address,
      latitude,
      longitude,
      mapUrl,
      actorId: auth.session.ownerId ?? null,
    });

    if (!updated) {
      return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, shop: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not update shop location.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
