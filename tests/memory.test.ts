import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { forget, recall, remember, space_for } from "../src/lib/memory";

function loadLocalEnv() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (key && !process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

loadLocalEnv();

test(
  "Geniffy memory isolation: remember -> sources.wait -> briefing contains fact -> other customer does not -> forget",
  { timeout: 120_000 },
  async () => {
    assert.ok(
      process.env.GENIFFY_API_KEY?.trim(),
      "GENIFFY_API_KEY must be set in .env.local or environment to run this integration test."
    );

    const testShopId = `test_${Date.now()}`;
    const custA = "901";
    const custB = "902";

    try {
      // 1. Write a note via remember()
      const saved = await remember(
        testShopId,
        custA,
        "Prefers loose Darjeeling tea (250 g pack) and always settles khata dues on Friday.",
        {
          date: "2026-12-15",
          title: "Integration test customer preference",
          kind: "preference",
        }
      );

      assert.equal(saved.ok, true, `remember() failed: ${saved.error}`);
      assert.ok(saved.sourceId, "remember() must return a sourceId");

      // 2. Wait with sources.wait(source.id) for background ingestion to finish
      const memA = space_for(testShopId, custA);
      const learnedSource = await memA.sources.wait(saved.sourceId, {
        timeoutMs: 90_000,
        intervalMs: 1500,
      });
      assert.equal(
        learnedSource.status,
        "learned",
        `Expected source status 'learned', got '${learnedSource.status}'`
      );

      // 3. Confirm customer A's briefing contains the remembered fact
      const recallA = await recall(testShopId, custA, "What tea does this customer prefer?");
      assert.equal(recallA.ok, true, `recallA failed: ${recallA.error}`);
      assert.match(
        recallA.briefing,
        /darjeeling|tea/i,
        `Expected customer A briefing to mention Darjeeling/tea, got: ${recallA.briefing}`
      );

      // 4. Confirm a different customer's briefing does NOT contain it
      const recallB = await recall(testShopId, custB, "What tea does this customer prefer?");
      assert.equal(recallB.ok, true, `recallB failed: ${recallB.error}`);
      assert.doesNotMatch(
        recallB.briefing,
        /darjeeling/i,
        `Customer B briefing leaked customer A memory: ${recallB.briefing}`
      );
    } finally {
      // 5. Erase the test spaces cleanly
      await forget(testShopId, custA);
      await forget(testShopId, custB);
    }
  }
);
