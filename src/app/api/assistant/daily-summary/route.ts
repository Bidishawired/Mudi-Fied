import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { getTodayIST } from "@/lib/date";
import { getBusinessIntelligence } from "@/lib/db";
import { generateDailyAiSummary } from "@/lib/llm";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const auth = await requireOwnerSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = checkRateLimit({
    key: `ai_summary:${auth.session.sessionId}:${getClientIp(req)}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Please wait a moment before regenerating the summary." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const shopId = auth.session.shopId;
    const todayISO = getTodayIST();
    const bi = await getBusinessIntelligence(shopId, todayISO);
    const summaryResult = await generateDailyAiSummary(bi);

    return NextResponse.json({
      ok: true,
      today: todayISO,
      summary: summaryResult.summary,
      usedAi: summaryResult.usedAi,
      aiWarning: summaryResult.error ?? null,
      requestId: summaryResult.requestId ?? null,
      bi,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate daily business summary.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
