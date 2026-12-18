import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import { getCustomerById } from "@/lib/db";
import { forget, recall } from "@/lib/memory";

export async function GET(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const shopId = auth.session.shopId;
  const customerId = Number(req.nextUrl.searchParams.get("customerId"));
  const cue =
    req.nextUrl.searchParams.get("cue") ??
    "Usual items, preferences, dues, and payment or delivery promises";

  if (!Number.isInteger(customerId) || customerId <= 0) {
    return NextResponse.json({ error: "Valid customerId is required." }, { status: 400 });
  }

  const customer = await getCustomerById(customerId, shopId);
  if (!customer) {
    return NextResponse.json({ error: "Customer not found in your shop." }, { status: 404 });
  }

  const result = await recall(shopId, customerId, cue, { includeContext: true });
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}

const ForgetSchema = z.object({
  customerId: z.number().int().positive().optional(),
  memoryId: z.number().int().positive().optional(),
});

export async function DELETE(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = ForgetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid forget payload." },
        { status: 400 }
      );
    }

    const shopId = auth.session.shopId;
    const { customerId, memoryId } = parsed.data;

    if (customerId !== undefined) {
      const customer = await getCustomerById(customerId, shopId);
      if (!customer) {
        return NextResponse.json({ error: "Customer not found in your shop." }, { status: 404 });
      }
    }

    if (memoryId !== undefined && customerId === undefined) {
      return NextResponse.json(
        { error: "customerId is required when deleting a specific memory." },
        { status: 400 }
      );
    }

    const result = await forget(shopId, customerId, memoryId);
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to erase memory.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
