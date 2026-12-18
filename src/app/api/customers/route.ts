import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, requireAnySession, requireOwnerSession } from "@/lib/auth";
import {
  createCustomerInDb,
  getCustomerById,
  listCustomers,
  updateCustomerInDb,
} from "@/lib/db";

const CreateCustomerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required.").max(80),
  phone: z.string().trim().min(6, "Valid phone number is required.").max(30),
  language: z.enum(["en", "bn", "hinglish"]).default("en"),
  pin: z.string().trim().min(4, "PIN must be at least 4 characters.").max(20).optional(),
});

const UpdateCustomerSchema = z.object({
  customerId: z.number().int().positive(),
  name: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  language: z.enum(["en", "bn", "hinglish"]).optional(),
  pin: z.string().trim().min(4).max(20).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAnySession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { session } = auth;
  const shopSummary = {
    id: session.shopId,
    name: session.shop?.name || "Mudi-Fied Shop",
  };

  if (session.role === "customer") {
    if (!session.customerId) {
      return NextResponse.json({ error: "Customer session invalid." }, { status: 403 });
    }
    const self = await getCustomerById(session.customerId, session.shopId);
    return NextResponse.json({ shop: shopSummary, customers: self ? [self] : [] });
  }

  return NextResponse.json({ shop: shopSummary, customers: await listCustomers(session.shopId) });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const parsed = CreateCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid customer payload." },
        { status: 400 }
      );
    }

    const customer = await createCustomerInDb({
      shopId: auth.session.shopId,
      name: parsed.data.name,
      phone: parsed.data.phone,
      language: parsed.data.language,
      pinHash: parsed.data.pin ? hashPassword(parsed.data.pin) : null,
      actorId: auth.session.ownerId,
    });

    return NextResponse.json({ ok: true, customer }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not create customer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const parsed = UpdateCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid customer update payload." },
        { status: 400 }
      );
    }

    const updated = await updateCustomerInDb({
      shopId: auth.session.shopId,
      customerId: parsed.data.customerId,
      name: parsed.data.name,
      phone: parsed.data.phone,
      language: parsed.data.language,
      pinHash: parsed.data.pin ? hashPassword(parsed.data.pin) : undefined,
      actorId: auth.session.ownerId,
    });

    if (!updated) {
      return NextResponse.json({ error: "Customer not found in your shop." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, customer: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update customer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
