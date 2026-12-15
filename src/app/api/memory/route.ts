import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { forget, recall } from "@/lib/memory";

export async function GET(req: NextRequest) {
  const shopId = Number(req.nextUrl.searchParams.get("shopId") ?? "1");
  const customerId = Number(req.nextUrl.searchParams.get("customerId"));
  const cue =
    req.nextUrl.searchParams.get("cue") ??
    "Usual items, preferences, dues, and payment or delivery promises";

  if (!Number.isInteger(shopId) || shopId <= 0 || !Number.isInteger(customerId) || customerId <= 0) {
    return NextResponse.json(
      { error: "Valid shopId and customerId are required." },
      { status: 400 }
    );
  }

  const result = await recall(shopId, customerId, cue, { includeContext: true });
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}

const ForgetSchema = z.object({
  shopId: z.number().int().positive().default(1),
  customerId: z.number().int().positive().optional(),
});

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ForgetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid forget payload." },
        { status: 400 }
      );
    }

    const result = await forget(parsed.data.shopId, parsed.data.customerId);
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to erase memory.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
