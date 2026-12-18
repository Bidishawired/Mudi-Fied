import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, getSessionFromRequest } from "@/lib/auth";
import { deleteSessionById } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (session) {
      await deleteSessionById(session.sessionId);
    }
  } catch {
    // Clear cookie even if session cleanup encounters a transient error
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
