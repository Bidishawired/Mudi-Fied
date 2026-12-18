import { Geniffy, GeniffyError, NotFoundError, type Source } from "geniffy";
import {
  addMemoryRef,
  deleteMemoryRefsForCustomer,
  deleteMemoryRefsForShop,
  getCustomerById,
  getCustomerMemoryRefs,
  getShopSpaceIds,
  updateMemoryRef,
} from "./db";
import { formatShortDateIST } from "./date";

export interface RecallResult {
  ok: boolean;
  spaceId: string;
  briefing: string;
  context?: string;
  memories?: Array<{ id: number; text: string; kind: string; date?: string | null }>;
  error?: string;
  requestId?: string;
}

export interface RememberResult {
  ok: boolean;
  spaceId: string;
  source?: Source;
  sourceId?: string;
  text: string;
  error?: string;
  requestId?: string;
}

export interface CorrectResult {
  ok: boolean;
  spaceId: string;
  corrected: boolean;
  memoryId?: number;
  sourceId?: string;
  error?: string;
  requestId?: string;
}

export interface ForgetResult {
  ok: boolean;
  erasedSpaces: string[];
  error?: string;
  requestId?: string;
}

const EMPTY_MEMORY_MESSAGE = "Nothing is known about this customer yet.";

const globalForGeniffy = globalThis as unknown as {
  __geniffyClient?: Geniffy;
  __lastGeniffyRequestId?: string;
};

function createLoggingFetch(): typeof fetch {
  return async (input, init) => {
    const method = init?.method ?? "GET";
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const response = await fetch(input, init);
    const requestId = response.headers.get("x-request-id") ?? undefined;
    if (requestId) {
      globalForGeniffy.__lastGeniffyRequestId = requestId;
      console.info(`[Geniffy] ${method} ${url} -> ${response.status} (X-Request-ID: ${requestId})`);
    } else {
      console.info(`[Geniffy] ${method} ${url} -> ${response.status}`);
    }
    return response;
  };
}

function getGeniffyClient(): Geniffy {
  const apiKey = process.env.GENIFFY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GENIFFY_API_KEY is not configured on the server.");
  }

  if (!globalForGeniffy.__geniffyClient) {
    globalForGeniffy.__geniffyClient = new Geniffy({
      apiKey,
      fetch: createLoggingFetch(),
    });
  }
  return globalForGeniffy.__geniffyClient;
}

function formatSpaceName(shopId: number | string, customerId?: number | string): string {
  if (customerId === undefined || customerId === null || customerId === "") {
    return `shop_${shopId}`;
  }
  return `shop_${shopId}_cust_${customerId}`;
}

function formatCustomerNote(customerId: number | string, text: string, dateLabel?: string): string {
  const prefix = `[cust:${customerId}]`;
  const trimmed = text.trim();
  if (trimmed.startsWith(prefix)) {
    return trimmed;
  }
  const stamp = dateLabel ?? formatShortDateIST();
  return `${prefix} ${stamp}: ${trimmed}`;
}

function toFriendlyGeniffyError(err: unknown, action: string): {
  message: string;
  requestId?: string;
} {
  if (err instanceof GeniffyError) {
    const requestId = err.requestId ?? globalForGeniffy.__lastGeniffyRequestId;
    console.error(
      `[Geniffy Error] ${action} failed (status=${err.status ?? "unknown"}, X-Request-ID=${requestId ?? "none"}): ${err.message}`
    );
    if (err.status === 401 || err.status === 403) {
      return {
        message: "Memory service authentication failed. Please check GENIFFY_API_KEY in .env.local.",
        requestId,
      };
    }
    if (err.status === 402) {
      return {
        message: "Geniffy usage limit reached for this billing period.",
        requestId,
      };
    }
    if (err.status === 429) {
      return {
        message: "Memory service is temporarily busy. Please retry in a moment.",
        requestId,
      };
    }
    return {
      message: `Memory service could not ${action} right now: ${err.message}`,
      requestId,
    };
  }

  const message = err instanceof Error ? err.message : "Unknown memory error";
  console.error(`[Geniffy Error] ${action} failed: ${message}`);
  return { message, requestId: globalForGeniffy.__lastGeniffyRequestId };
}

function isEmptyBriefingText(raw: string | null | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower === "nothing is stored yet." ||
    lower === "there is nothing stored about this yet." ||
    lower.includes("nothing is known yet") ||
    lower.includes("no memories")
  );
}

/**
 * Returns a Geniffy client bound to the per-customer memory space `shop_<shopId>_cust_<customerId>`
 * (or `shop_<shopId>` if customerId is omitted). Never calls memory methods on the root client.
 */
export function space_for(shopId: number | string, customerId?: number | string): Geniffy {
  const spaceId = formatSpaceName(shopId, customerId);
  return getGeniffyClient().space(spaceId);
}

export const space = space_for;

/**
 * Retrieves customer memory via Geniffy `briefing({ cue })` before drafting an order or answering.
 * Optionally also loads `context()` and recent stored memories for the owner inspection panel.
 */
export async function recall(
  shopId: number | string,
  customerId: number | string,
  cue: string,
  opts?: { includeContext?: boolean }
): Promise<RecallResult> {
  const spaceId = formatSpaceName(shopId, customerId);
  try {
    const mem = space_for(shopId, customerId);
    const rawBriefing = await mem.briefing({
      cue: cue.trim() || "Usual items, preferences, dues, and payment or delivery promises",
      budgetChars: 1800,
    });
    const briefing = isEmptyBriefingText(rawBriefing)
      ? EMPTY_MEMORY_MESSAGE
      : rawBriefing.trim();

    if (!opts?.includeContext) {
      return {
        ok: true,
        spaceId,
        briefing,
        requestId: globalForGeniffy.__lastGeniffyRequestId,
      };
    }

    const [contextText, memoryPage] = await Promise.all([
      mem.context(
        cue.trim() || "What are this customer's usual items, preferences, dues, and promises?"
      ),
      mem.memories.list({ limit: 25 }),
    ]);

    return {
      ok: true,
      spaceId,
      briefing,
      context: contextText,
      memories: memoryPage.memories.map((m) => ({
        id: m.id,
        text: m.text,
        kind: m.kind,
        date: m.date,
      })),
      requestId: globalForGeniffy.__lastGeniffyRequestId,
    };
  } catch (err) {
    const friendly = toFriendlyGeniffyError(err, "recall customer memory");
    return {
      ok: false,
      spaceId,
      briefing: EMPTY_MEMORY_MESSAGE,
      error: friendly.message,
      requestId: friendly.requestId,
    };
  }
}

/**
 * Saves a dated, customer-prefixed fact or confirmed action outcome to the customer's Geniffy space.
 * Never saves LLM guesses or unconfirmed drafts.
 */
export async function remember(
  shopId: number | string,
  customerId: number | string,
  text: string,
  opts?: {
    date?: string;
    title?: string;
    kind?: string;
    externalId?: string;
  }
): Promise<RememberResult> {
  const spaceId = formatSpaceName(shopId, customerId);
  const formattedText = formatCustomerNote(customerId, text, opts?.date);

  try {
    const mem = space_for(shopId, customerId);
    const source = await mem.memories.add({
      text: formattedText,
      title: opts?.title ?? `Customer ${customerId} khata update`,
      saidAt: opts?.date,
      externalId: opts?.externalId,
      timezone: "+05:30",
      labels: {
        shop: `shop_${shopId}`,
        customer: `cust_${customerId}`,
        ...(opts?.kind ? { kind: opts.kind } : {}),
      },
    });

    const numericShopId = Number(shopId);
    const numericCustId = Number(customerId);
    if (
      Number.isInteger(numericShopId) &&
      Number.isInteger(numericCustId) &&
      (await getCustomerById(numericCustId))
    ) {
      await addMemoryRef({
        shopId: numericShopId,
        customerId: numericCustId,
        spaceId,
        sourceId: source.id,
        kind: opts?.kind ?? "order",
        summaryText: formattedText,
      });
    }

    return {
      ok: true,
      spaceId,
      source,
      sourceId: source.id,
      text: formattedText,
      requestId: globalForGeniffy.__lastGeniffyRequestId,
    };
  } catch (err) {
    const friendly = toFriendlyGeniffyError(err, "save customer memory");
    return {
      ok: false,
      spaceId,
      text: formattedText,
      error: friendly.message,
      requestId: friendly.requestId,
    };
  }
}

/**
 * Updates stale customer memories (for example, changing "owes ₹950" to "owes ₹450" after payment)
 * via Geniffy `memories.correct(id, text)` while keeping SQLite `memory_refs` synchronized.
 */
export async function correct(
  shopId: number | string,
  customerId: number | string,
  params: {
    memoryId?: number;
    kind?: string;
    text: string;
    date?: string;
  }
): Promise<CorrectResult> {
  const spaceId = formatSpaceName(shopId, customerId);
  const formattedText = formatCustomerNote(customerId, params.text, params.date);

  try {
    const mem = space_for(shopId, customerId);
    const numericShopId = Number(shopId);
    const numericCustId = Number(customerId);

    let targetMemoryId = params.memoryId;
    let matchedRefId: number | undefined;

    if (!targetMemoryId && Number.isInteger(numericCustId)) {
      const refs = await getCustomerMemoryRefs(numericCustId, params.kind);
      const latestRef = refs[0];
      if (latestRef) {
        matchedRefId = latestRef.id;
        if (latestRef.memory_id) {
          targetMemoryId = latestRef.memory_id;
        } else {
          // Resolve the learned memory id from the stored source_id
          const page = await mem.memories.list({ limit: 50 });
          const match = page.memories.find((m) => m.source?.id === latestRef.source_id);
          if (match) {
            targetMemoryId = match.id;
          } else {
            // If source is still learning, wait briefly once and re-check
            try {
              await mem.sources.wait(latestRef.source_id, { timeoutMs: 12000, intervalMs: 1000 });
              const refreshed = await mem.memories.list({ limit: 50 });
              const found = refreshed.memories.find((m) => m.source?.id === latestRef.source_id);
              if (found) {
                targetMemoryId = found.id;
              }
            } catch {
              // Fall through to memory-text match or superseding note
            }
          }
        }
      }
    }

    if (targetMemoryId) {
      const result = await mem.memories.correct(targetMemoryId, formattedText);
      if (matchedRefId) {
        await updateMemoryRef({
          id: matchedRefId,
          sourceId: result.source.id,
          memoryId: null,
          summaryText: formattedText,
        });
      } else if (
        Number.isInteger(numericShopId) &&
        Number.isInteger(numericCustId) &&
        (await getCustomerById(numericCustId))
      ) {
        await addMemoryRef({
          shopId: numericShopId,
          customerId: numericCustId,
          spaceId,
          sourceId: result.source.id,
          kind: params.kind ?? "due",
          summaryText: formattedText,
        });
      }

      return {
        ok: true,
        spaceId,
        corrected: result.corrected,
        memoryId: result.id,
        sourceId: result.source.id,
        requestId: globalForGeniffy.__lastGeniffyRequestId,
      };
    }

    // Fallback when no discrete memory id has been extracted yet: store an explicit correction note
    const source = await mem.memories.add({
      text: `${formattedText} (updated ledger balance)`,
      title: `Customer ${customerId} balance update`,
      saidAt: params.date,
      timezone: "+05:30",
      labels: {
        shop: `shop_${shopId}`,
        customer: `cust_${customerId}`,
        kind: params.kind ?? "due",
      },
    });

    if (matchedRefId) {
      await updateMemoryRef({
        id: matchedRefId,
        sourceId: source.id,
        summaryText: formattedText,
      });
    } else if (
      Number.isInteger(numericShopId) &&
      Number.isInteger(numericCustId) &&
      (await getCustomerById(numericCustId))
    ) {
      await addMemoryRef({
        shopId: numericShopId,
        customerId: numericCustId,
        spaceId,
        sourceId: source.id,
        kind: params.kind ?? "due",
        summaryText: formattedText,
      });
    }

    return {
      ok: true,
      spaceId,
      corrected: true,
      sourceId: source.id,
      requestId: globalForGeniffy.__lastGeniffyRequestId,
    };
  } catch (err) {
    const friendly = toFriendlyGeniffyError(err, "correct customer memory");
    return {
      ok: false,
      spaceId,
      corrected: false,
      error: friendly.message,
      requestId: friendly.requestId,
    };
  }
}

/**
 * Permanently erases a specific memory (`memoryId`), a single customer space (`shop_<shopId>_cust_<customerId>`),
 * or every customer space belonging to `shop_<shopId>`.
 */
export async function forget(
  shopId: number | string,
  customerId?: number | string,
  memoryId?: number
): Promise<ForgetResult> {
  try {
    const client = getGeniffyClient();
    if (
      customerId !== undefined &&
      customerId !== null &&
      customerId !== "" &&
      memoryId !== undefined
    ) {
      const mem = space_for(shopId, customerId);
      try {
        await mem.memories.delete(memoryId);
      } catch (err) {
        if (!(err instanceof NotFoundError)) {
          throw err;
        }
      }
      return {
        ok: true,
        erasedSpaces: [`${formatSpaceName(shopId, customerId)}#memory:${memoryId}`],
        requestId: globalForGeniffy.__lastGeniffyRequestId,
      };
    }

    if (customerId !== undefined && customerId !== null && customerId !== "") {
      const spaceId = formatSpaceName(shopId, customerId);
      try {
        await client.forgetSpace(spaceId);
      } catch (err) {
        if (!(err instanceof NotFoundError)) {
          throw err;
        }
      }

      const numericCustId = Number(customerId);
      if (Number.isInteger(numericCustId)) {
        await deleteMemoryRefsForCustomer(numericCustId);
      }

      return {
        ok: true,
        erasedSpaces: [spaceId],
        requestId: globalForGeniffy.__lastGeniffyRequestId,
      };
    }

    // Shop-wide forget: combine SQLite-tracked customer spaces with any `shop_<shopId>` spaces on Geniffy
    const numericShopId = Number(shopId);
    const spaceSet = new Set<string>(
      Number.isInteger(numericShopId) ? await getShopSpaceIds(numericShopId) : [`shop_${shopId}`]
    );

    try {
      const existingSpaces = await client.spaces();
      const prefix = `shop_${shopId}`;
      for (const s of existingSpaces) {
        if (s.space === prefix || s.space.startsWith(`${prefix}_`)) {
          spaceSet.add(s.space);
        }
      }
    } catch {
      // Proceed with SQLite-tracked spaces if spaces() listing fails
    }

    const erasedSpaces: string[] = [];
    for (const spaceId of spaceSet) {
      try {
        await client.forgetSpace(spaceId);
        erasedSpaces.push(spaceId);
      } catch (err) {
        if (!(err instanceof NotFoundError)) {
          throw err;
        }
      }
    }

    if (Number.isInteger(numericShopId)) {
      await deleteMemoryRefsForShop(numericShopId);
    }

    return {
      ok: true,
      erasedSpaces,
      requestId: globalForGeniffy.__lastGeniffyRequestId,
    };
  } catch (err) {
    const friendly = toFriendlyGeniffyError(err, "forget memory space");
    return {
      ok: false,
      erasedSpaces: [],
      error: friendly.message,
      requestId: friendly.requestId,
    };
  }
}
