import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import {
  createSessionInDb,
  deleteSessionById,
  getSessionWithActor,
  type CustomerRow,
  type OwnerRow,
  type ShopRow,
} from "./db";

export const SESSION_COOKIE_NAME = "mudi_session";
const SESSION_TTL_DAYS = 7;

export interface AuthenticatedSession {
  sessionId: string;
  role: "owner" | "customer";
  shopId: number;
  ownerId: number | null;
  customerId: number | null;
  owner?: Omit<OwnerRow, "password_hash">;
  customer?: CustomerRow;
  shop?: ShopRow;
}

const globalForAuth = globalThis as unknown as {
  __mudiDevAuthSecret?: string;
};

function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) return configured;

  const isVercelProd = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  if (isVercelProd) {
    throw new Error("AUTH_SECRET environment variable is required in production.");
  }

  if (!globalForAuth.__mudiDevAuthSecret) {
    globalForAuth.__mudiDevAuthSecret = crypto
      .createHash("sha256")
      .update(`mudi-fied-local-dev-${process.cwd()}`)
      .digest("hex");
  }
  return globalForAuth.__mudiDevAuthSecret;
}

/**
 * Hashes a password or PIN with a random 16-byte salt using Node's built-in scrypt KDF.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a password or PIN against a stored scrypt hash using constant-time comparison.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signSessionId(sessionId: string): string {
  const sig = crypto.createHmac("sha256", getAuthSecret()).update(sessionId).digest("hex");
  return `${sessionId}.${sig}`;
}

function verifySignedToken(token: string): string | null {
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const sessionId = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!sessionId || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(sessionId)
    .digest("hex");

  const a = Buffer.from(providedSig, "hex");
  const b = Buffer.from(expectedSig, "hex");
  if (a.length !== b.length || a.length === 0) return null;
  return crypto.timingSafeEqual(a, b) ? sessionId : null;
}

/**
 * Validates the server-only OWNER_CLAIM_CODE in constant time using SHA-256 digests.
 * Never returns true when OWNER_CLAIM_CODE is unset or blank on the server.
 */
export function verifyOwnerClaimCode(providedCode: string | null | undefined): boolean {
  const configured = process.env.OWNER_CLAIM_CODE?.trim();
  const candidate = providedCode?.trim();
  if (!configured || !candidate) {
    return false;
  }

  const expectedDigest = crypto.createHash("sha256").update(configured, "utf8").digest();
  const providedDigest = crypto.createHash("sha256").update(candidate, "utf8").digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export async function createAuthSession(params: {
  role: "owner" | "customer";
  shopId: number;
  ownerId?: number | null;
  customerId?: number | null;
}): Promise<{ sessionId: string; cookieValue: string; expiresAt: string }> {
  const sessionId = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000).toISOString();

  await createSessionInDb({
    id: sessionId,
    role: params.role,
    shopId: params.shopId,
    ownerId: params.ownerId ?? null,
    customerId: params.customerId ?? null,
    expiresAt,
  });

  return {
    sessionId,
    cookieValue: signSessionId(sessionId),
    expiresAt,
  };
}

export function setSessionCookie(res: NextResponse, cookieValue: string, expiresAt: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

export async function getSessionFromRequest(
  req: NextRequest
): Promise<AuthenticatedSession | null> {
  const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const sessionId = verifySignedToken(rawToken);
  if (!sessionId) return null;

  const record = await getSessionWithActor(sessionId);
  if (!record) return null;

  if (new Date(record.expires_at).getTime() <= Date.now()) {
    await deleteSessionById(sessionId);
    return null;
  }

  return {
    sessionId: record.id,
    role: record.role,
    shopId: record.shop_id,
    ownerId: record.owner_id,
    customerId: record.customer_id,
    owner: record.owner,
    customer: record.customer,
    shop: record.shop,
  };
}

export async function requireOwnerSession(
  req: NextRequest
): Promise<{ ok: true; session: AuthenticatedSession } | { ok: false; status: 401 | 403; error: string }> {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return { ok: false, status: 401, error: "Authentication required. Please sign in." };
  }
  if (session.role !== "owner" || !session.ownerId) {
    return { ok: false, status: 403, error: "Owner access required." };
  }
  return { ok: true, session };
}

export async function requireAnySession(
  req: NextRequest
): Promise<{ ok: true; session: AuthenticatedSession } | { ok: false; status: 401; error: string }> {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return { ok: false, status: 401, error: "Authentication required. Please sign in." };
  }
  return { ok: true, session };
}
