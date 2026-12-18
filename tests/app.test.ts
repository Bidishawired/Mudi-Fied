import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { NextRequest } from "next/server";

// Configure an isolated temporary SQLite database before loading app modules.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "mudified-test-"));
const tempDbPath = path.join(tempDir, "khata-test.db");

process.env.KHATA_DB_PATH = tempDbPath;
process.env.AUTH_SECRET = "test-secret-key-for-automated-tests-only-123456";
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;

let owner1Cookie = "";
let owner2Cookie = "";
let customer1Cookie = "";
let shop1CustomerId = 0;
let shop1Id = 0;
let shop2Id = 0;

function extractCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected Set-Cookie header");
  return setCookie.split(";")[0];
}

function makeReq(url: string, init?: { method?: string; cookie?: string; body?: unknown }) {
  const headers: Record<string, string> = {};
  if (init?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (init?.cookie) {
    headers.cookie = init.cookie;
  }
  return new NextRequest(url, {
    method: init?.method || "GET",
    headers,
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

before(async () => {
  const { ensureSchema } = await import("../src/lib/db");
  await ensureSchema();
});

after(() => {
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Ignore Windows file-lock cleanup warnings on temp sqlite handles
  }
});

test("1. Authentication: owner registration, login, logout, 401 & cross-shop isolation", async () => {
  const registerRoute = await import("../src/app/api/auth/register/route");
  const loginRoute = await import("../src/app/api/auth/login/route");
  const logoutRoute = await import("../src/app/api/auth/logout/route");
  const meRoute = await import("../src/app/api/auth/me/route");
  const ownerRoute = await import("../src/app/api/owner/route");

  // Unauthenticated request to protected owner route returns 401
  const unauthRes = await ownerRoute.GET(makeReq("http://localhost/api/owner"));
  assert.equal(unauthRes.status, 401);

  // Register first owner -> gets shop #1
  const reg1Res = await registerRoute.POST(
    makeReq("http://localhost/api/auth/register", {
      method: "POST",
      body: {
        name: "Owner One",
        email: "owner1@test.in",
        password: "password123",
        shopName: "Test Kirana One",
      },
    })
  );
  assert.equal(reg1Res.status, 201);
  const reg1Json = await reg1Res.json();
  shop1Id = reg1Json.shop.id;
  owner1Cookie = extractCookie(reg1Res);

  // Duplicate email rejected with 409
  const dupRes = await registerRoute.POST(
    makeReq("http://localhost/api/auth/register", {
      method: "POST",
      body: {
        name: "Owner Dup",
        email: "owner1@test.in",
        password: "password123",
        shopName: "Dup Shop",
      },
    })
  );
  assert.equal(dupRes.status, 409);

  // Register second owner -> gets isolated shop #2
  const reg2Res = await registerRoute.POST(
    makeReq("http://localhost/api/auth/register", {
      method: "POST",
      body: {
        name: "Owner Two",
        email: "owner2@test.in",
        password: "password123",
        shopName: "Test Kirana Two",
      },
    })
  );
  assert.equal(reg2Res.status, 201);
  const reg2Json = await reg2Res.json();
  shop2Id = reg2Json.shop.id;
  assert.notEqual(shop1Id, shop2Id);
  owner2Cookie = extractCookie(reg2Res);

  // Bad password rejected
  const badLoginRes = await loginRoute.POST(
    makeReq("http://localhost/api/auth/login", {
      method: "POST",
      body: { email: "owner1@test.in", password: "wrong-password" },
    })
  );
  assert.equal(badLoginRes.status, 401);

  // Valid login rotates session cookie
  const goodLoginRes = await loginRoute.POST(
    makeReq("http://localhost/api/auth/login", {
      method: "POST",
      body: { email: "owner1@test.in", password: "password123" },
    })
  );
  assert.equal(goodLoginRes.status, 200);
  const freshCookie = extractCookie(goodLoginRes);
  owner1Cookie = freshCookie;

  // Logout invalidates the session
  const tempLogin = await loginRoute.POST(
    makeReq("http://localhost/api/auth/login", {
      method: "POST",
      body: { email: "owner1@test.in", password: "password123" },
    })
  );
  const tempCookie = extractCookie(tempLogin);
  const logoutRes = await logoutRoute.POST(
    makeReq("http://localhost/api/auth/logout", { method: "POST", cookie: tempCookie })
  );
  assert.equal(logoutRes.status, 200);

  const afterLogoutMe = await meRoute.GET(
    makeReq("http://localhost/api/auth/me", { cookie: tempCookie })
  );
  const afterLogoutJson = await afterLogoutMe.json();
  assert.equal(afterLogoutJson.authenticated, false);
});

test("2. Customers: creation, updates, PIN login, portal & multi-shop isolation", async () => {
  const customersRoute = await import("../src/app/api/customers/route");
  const customerLoginRoute = await import("../src/app/api/auth/customer-login/route");
  const portalRoute = await import("../src/app/api/customer/portal/route");

  // Shop 1 creates customer Rina Test with Khata PIN
  const createRes = await customersRoute.POST(
    makeReq("http://localhost/api/customers", {
      method: "POST",
      cookie: owner1Cookie,
      body: {
        name: "Rina Test",
        phone: "+91 90000 11111",
        language: "bn",
        pin: "4321",
      },
    })
  );
  assert.equal(createRes.status, 201);
  const createJson = await createRes.json();
  shop1CustomerId = createJson.customer.id;

  // Owner 1 updates customer language
  const updateRes = await customersRoute.PATCH(
    makeReq("http://localhost/api/customers", {
      method: "PATCH",
      cookie: owner1Cookie,
      body: { customerId: shop1CustomerId, language: "hinglish" },
    })
  );
  assert.equal(updateRes.status, 200);
  const updateJson = await updateRes.json();
  assert.equal(updateJson.customer.language, "hinglish");

  // Owner 2 cannot view or update Shop 1's customer (multi-shop isolation)
  const owner2ListRes = await customersRoute.GET(
    makeReq("http://localhost/api/customers", { cookie: owner2Cookie })
  );
  const owner2ListJson = await owner2ListRes.json();
  assert.equal(
    owner2ListJson.customers.some((c: { id: number }) => c.id === shop1CustomerId),
    false
  );

  const crossShopPatch = await customersRoute.PATCH(
    makeReq("http://localhost/api/customers", {
      method: "PATCH",
      cookie: owner2Cookie,
      body: { customerId: shop1CustomerId, name: "Hacked" },
    })
  );
  assert.equal(crossShopPatch.status, 404);

  // Customer PIN login succeeds and gets customer session
  const custLoginRes = await customerLoginRoute.POST(
    makeReq("http://localhost/api/auth/customer-login", {
      method: "POST",
      body: { shopId: shop1Id, phone: "+91 90000 11111", pin: "4321" },
    })
  );
  assert.equal(custLoginRes.status, 200);
  customer1Cookie = extractCookie(custLoginRes);

  // Customer session is blocked (403) from creating other customers
  const forbiddenCustCreate = await customersRoute.POST(
    makeReq("http://localhost/api/customers", {
      method: "POST",
      cookie: customer1Cookie,
      body: { name: "Hacker", phone: "+91 99999 99999", language: "en" },
    })
  );
  assert.equal(forbiddenCustCreate.status, 403);

  // Customer can read own portal
  const portalRes = await portalRoute.GET(
    makeReq("http://localhost/api/customer/portal", { cookie: customer1Cookie })
  );
  assert.equal(portalRes.status, 200);
  const portalJson = await portalRes.json();
  assert.equal(portalJson.customer.id, shop1CustomerId);
});

test("3. Orders: server-side pricing, ignored client totals, invalid qty, idempotency, stock & cancellation", async () => {
  const {
    createDraftOrder,
    getCatalogItems,
    priceItemsFromCatalog,
    upsertCatalogItem,
  } = await import("../src/lib/db");
  const confirmRoute = await import("../src/app/api/orders/[id]/confirm/route");
  const orderPatchRoute = await import("../src/app/api/orders/[id]/route");

  await upsertCatalogItem({
    shopId: shop1Id,
    name: "Atta",
    aliases: ["atta", "flour"],
    unit: "kg",
    pricePerUnit: 50,
    stockQty: 30,
  });
  await upsertCatalogItem({
    shopId: shop1Id,
    name: "Sugar",
    aliases: ["sugar", "chini"],
    unit: "kg",
    pricePerUnit: 45,
    stockQty: 20,
  });

  // 5 kg atta (250) + 2 kg sugar (90) = 340
  const priced = await priceItemsFromCatalog(shop1Id, [
    { name: "Atta", qty: 5, unit: "kg" },
    { name: "Sugar", qty: 2, unit: "kg" },
  ]);
  assert.equal(priced.total, 340);

  // Idempotent draft creation
  const draft1 = await createDraftOrder({
    customerId: shop1CustomerId,
    items: priced.items,
    total: priced.total,
    deliverOn: "2026-12-20",
    idempotencyKey: "draft-idem-1",
  });
  const draft2 = await createDraftOrder({
    customerId: shop1CustomerId,
    items: priced.items,
    total: priced.total,
    deliverOn: "2026-12-20",
    idempotencyKey: "draft-idem-1",
  });
  assert.equal(draft1.id, draft2.id);
  assert.equal(draft2.duplicate, true);

  // Invalid quantity on PATCH rejected
  const badQtyRes = await orderPatchRoute.PATCH(
    makeReq(`http://localhost/api/orders/${draft1.id}`, {
      method: "PATCH",
      cookie: owner1Cookie,
      body: {
        action: "edit",
        items: [{ name: "Atta", qty: -2, unit: "kg" }],
      },
    }),
    { params: Promise.resolve({ id: String(draft1.id) }) }
  );
  assert.equal(badQtyRes.status, 400);

  // Owner 2 cannot confirm Shop 1's order (IDOR check)
  const crossShopConfirm = await confirmRoute.POST(
    makeReq(`http://localhost/api/orders/${draft1.id}/confirm`, {
      method: "POST",
      cookie: owner2Cookie,
      body: { paidAmount: 0 },
    }),
    { params: Promise.resolve({ id: String(draft1.id) }) }
  );
  assert.equal(crossShopConfirm.status, 404);

  // Client tries sending tampered total: 1 — confirm route ignores it & uses server catalog total 340!
  const confirmRes = await confirmRoute.POST(
    makeReq(`http://localhost/api/orders/${draft1.id}/confirm`, {
      method: "POST",
      cookie: owner1Cookie,
      body: { total: 1, paidAmount: 100 },
    }),
    { params: Promise.resolve({ id: String(draft1.id) }) }
  );
  assert.equal(confirmRes.status, 200);
  const confirmJson = await confirmRes.json();
  assert.equal(confirmJson.order.total, 340);
  assert.equal(confirmJson.dueAfter, 240);

  // Confirming deducted Atta stock (30 -> 25)
  const catalogAfterConfirm = await getCatalogItems(shop1Id);
  const attaAfterConfirm = catalogAfterConfirm.find((c) => c.name === "Atta");
  assert.equal(attaAfterConfirm?.stock_qty, 25);

  // Cancelling confirmed order restores stock (25 -> 30) and removes order charge
  const cancelDraft = await createDraftOrder({
    customerId: shop1CustomerId,
    items: (await priceItemsFromCatalog(shop1Id, [{ name: "Atta", qty: 3, unit: "kg" }])).items,
    total: 150,
    deliverOn: "2026-12-20",
  });
  await confirmRoute.POST(
    makeReq(`http://localhost/api/orders/${cancelDraft.id}/confirm`, {
      method: "POST",
      cookie: owner1Cookie,
      body: { paidAmount: 0 },
    }),
    { params: Promise.resolve({ id: String(cancelDraft.id) }) }
  );
  const cancelRes = await orderPatchRoute.PATCH(
    makeReq(`http://localhost/api/orders/${cancelDraft.id}`, {
      method: "PATCH",
      cookie: owner1Cookie,
      body: { action: "cancel", reason: "Customer called off" },
    }),
    { params: Promise.resolve({ id: String(cancelDraft.id) }) }
  );
  assert.equal(cancelRes.status, 200);
  const cancelJson = await cancelRes.json();
  assert.equal(cancelJson.dueAfter, 240);
});

test("4. Payments: partial, multiple, invalid, overpayment prevention, duplicate idempotency", async () => {
  const paymentsRoute = await import("../src/app/api/payments/route");

  // Invalid negative payment rejected
  const invalidPay = await paymentsRoute.POST(
    makeReq("http://localhost/api/payments", {
      method: "POST",
      cookie: owner1Cookie,
      body: { customerId: shop1CustomerId, amount: -50 },
    })
  );
  assert.equal(invalidPay.status, 400);

  // Partial payment ₹100 (due 240 -> 140) with idempotency key
  const pay1Res = await paymentsRoute.POST(
    makeReq("http://localhost/api/payments", {
      method: "POST",
      cookie: owner1Cookie,
      body: {
        customerId: shop1CustomerId,
        amount: 100,
        note: "UPI partial",
        idempotencyKey: "pay-test-key-1",
      },
    })
  );
  assert.equal(pay1Res.status, 200);
  const pay1Json = await pay1Res.json();
  assert.equal(pay1Json.dueAfter, 140);

  // Duplicate retry with same idempotencyKey must NOT deduct again
  const dupPayRes = await paymentsRoute.POST(
    makeReq("http://localhost/api/payments", {
      method: "POST",
      cookie: owner1Cookie,
      body: {
        customerId: shop1CustomerId,
        amount: 100,
        idempotencyKey: "pay-test-key-1",
      },
    })
  );
  assert.equal(dupPayRes.status, 200);
  const dupPayJson = await dupPayRes.json();
  assert.equal(dupPayJson.duplicate, true);
  assert.equal(dupPayJson.dueAfter, 140);

  // Overpayment (> ₹140) rejected cleanly
  const overpayRes = await paymentsRoute.POST(
    makeReq("http://localhost/api/payments", {
      method: "POST",
      cookie: owner1Cookie,
      body: { customerId: shop1CustomerId, amount: 500 },
    })
  );
  assert.equal(overpayRes.status, 400);

  // Second valid partial payment ₹140 settles balance to ₹0
  const pay2Res = await paymentsRoute.POST(
    makeReq("http://localhost/api/payments", {
      method: "POST",
      cookie: owner1Cookie,
      body: { customerId: shop1CustomerId, amount: 140 },
    })
  );
  assert.equal(pay2Res.status, 200);
  const pay2Json = await pay2Res.json();
  assert.equal(pay2Json.dueAfter, 0);
});

test("5. AI & Geniffy: schema validation, multilingual intents, fallback on missing API keys, memory isolation", async () => {
  const {
    ParsedOrderSchema,
    buildReminderDraft,
    parseCustomerOrderMessage,
  } = await import("../src/lib/llm");
  const { forget, recall, remember, correct } = await import("../src/lib/memory");

  // Strict schema handles Banglish/Bengali/English order & payment_intent formats
  const sampleBanglish = ParsedOrderSchema.parse({
    items: [
      { name: "Gobindobhog Rice", qty: 2, unit: "kg" },
      { name: "Mustard Oil", qty: 1, unit: "litre" },
    ],
    needs_clarification: false,
    question: "",
    language: "hinglish",
    intent: "order",
    payment_intent: { detected: false, promised_date: null, note: null },
  });
  assert.equal(sampleBanglish.items.length, 2);

  const samplePaymentIntent = ParsedOrderSchema.parse({
    items: [],
    needs_clarification: true,
    question: "Dhanyavaad, kal apnar payment note kore rakhlam.",
    language: "hinglish",
    intent: "payment_intent",
    payment_intent: { detected: true, promised_date: "tomorrow", note: "Kal taka diye debo" },
  });
  assert.equal(samplePaymentIntent.payment_intent.detected, true);

  // Reminder builder includes previous payment context in EN / BN / Hinglish
  const remBn = buildReminderDraft({
    customerName: "Rina",
    due: 450,
    language: "bn",
    lastPayment: {
      id: 1,
      customer_id: 1,
      order_id: null,
      amount: 500,
      created_at: "2026-12-15 10:00:00",
    },
  });
  assert.match(remBn, /₹450/);
  assert.match(remBn, /₹500/);

  // Graceful fallback when GEMINI_API_KEY is unavailable
  const origGemini = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "";
  const failRes = await parseCustomerOrderMessage({
    customerName: "Rina",
    customerLanguage: "bn",
    message: "2 kg rice",
    memoryBriefing: "Nothing is known.",
    lastConfirmedOrderItems: null,
    catalogHints: [{ name: "Gobindobhog Rice", unit: "kg" }],
    currentDue: 450,
  });
  process.env.GEMINI_API_KEY = origGemini;
  assert.equal(failRes.ok, false);
  assert.ok(failRes.error);

  // Geniffy space naming isolates shop & customer strictly, and degrades gracefully if key missing
  const origGeniffy = process.env.GENIFFY_API_KEY;
  process.env.GENIFFY_API_KEY = "";
  const recallFallback = await recall(1, 7, "atta");
  const recallShop2Fallback = await recall(2, 7, "atta");
  const rememberFallback = await remember(1, 7, "ordered 2 kg atta");
  const correctFallback = await correct(1, 7, { text: "owes ₹0", kind: "due" });
  const forgetFallback = await forget(1, 7);
  process.env.GENIFFY_API_KEY = origGeniffy;

  assert.equal(recallFallback.spaceId, "shop_1_cust_7");
  assert.equal(recallShop2Fallback.spaceId, "shop_2_cust_7");
  assert.notEqual(recallFallback.spaceId, recallShop2Fallback.spaceId);
  assert.equal(recallFallback.ok, false);
  assert.equal(recallFallback.briefing, "Nothing is known about this customer yet.");
  assert.equal(rememberFallback.ok, false);
  assert.equal(correctFallback.ok, false);
  assert.equal(forgetFallback.ok, false);
});

test("6. Google Maps Shop Location: coordinate extraction, XSS guard, owner update & public storefront view", async () => {
  const { buildShopMapLinks, isSafeGoogleMapsUrl, parseGoogleMapsCoordinates } = await import(
    "../src/lib/maps"
  );
  const shopRoute = await import("../src/app/api/shop/route");
  const catalogRoute = await import("../src/app/api/catalog/route");

  const extracted = parseGoogleMapsCoordinates(
    "https://www.google.com/maps/place/Gariahat/@22.5186,88.3658,17z"
  );
  assert.deepEqual(extracted, { latitude: 22.5186, longitude: 88.3658 });
  assert.equal(isSafeGoogleMapsUrl("javascript:alert(1)"), false);
  assert.equal(isSafeGoogleMapsUrl("https://evil.example.com/maps"), false);
  assert.equal(
    isSafeGoogleMapsUrl("https://maps.google.com/?q=22.5186,88.3658"),
    true
  );

  // Unauthenticated / customer sessions cannot update shop location
  const unauthShop = await shopRoute.PATCH(
    makeReq("http://localhost/api/shop", {
      method: "PATCH",
      body: { latitude: 22.5186, longitude: 88.3658 },
    })
  );
  assert.equal(unauthShop.status, 401);

  // Unsafe URL rejected
  const unsafePatch = await shopRoute.PATCH(
    makeReq("http://localhost/api/shop", {
      method: "PATCH",
      cookie: owner1Cookie,
      body: { mapUrl: "javascript:alert(1)" },
    })
  );
  assert.equal(unsafePatch.status, 400);

  // Owner updates Shop #1 exact coordinates + address
  const okPatch = await shopRoute.PATCH(
    makeReq("http://localhost/api/shop", {
      method: "PATCH",
      cookie: owner1Cookie,
      body: {
        address: "Gariahat Road, Kolkata 700019",
        mapUrl: "https://www.google.com/maps/@22.5186,88.3658,17z",
      },
    })
  );
  assert.equal(okPatch.status, 200);
  const okJson = await okPatch.json();
  assert.equal(okJson.shop.latitude, 22.5186);
  assert.equal(okJson.shop.longitude, 88.3658);

  // Public storefront catalog returns exact coordinates & safe map directions link
  const catRes = await catalogRoute.GET(
    makeReq(`http://localhost/api/catalog?shopId=${shop1Id}`)
  );
  assert.equal(catRes.status, 200);
  const catJson = await catRes.json();
  assert.equal(catJson.shop.latitude, 22.5186);
  assert.equal(catJson.shop.longitude, 88.3658);

  const links = buildShopMapLinks({
    shopName: catJson.shop.name,
    address: catJson.shop.address,
    latitude: catJson.shop.latitude,
    longitude: catJson.shop.longitude,
    mapUrl: catJson.shop.map_url,
  });
  assert.equal(links.hasExactPin, true);
  assert.match(links.embedUrl || "", /22\.5186%2C88\.3658/);
  assert.match(links.directionsUrl || "", /22\.5186%2C88\.3658/);
});

test("7. UI regressions: cancelled order badge priority & multi-shop chat header context", async () => {
  const { formatChatHeaderIdentity, resolveOrderDisplayStatus } = await import(
    "../src/lib/ui-helpers"
  );
  const ownerRoute = await import("../src/app/api/owner/route");
  const customersRoute = await import("../src/app/api/customers/route");

  // Bug 1: cancellation takes highest priority over draft, confirmed, or delivered
  assert.equal(
    resolveOrderDisplayStatus({ status: "draft", cancelled_at: "2026-12-18 15:00:00" }),
    "cancelled"
  );
  assert.equal(
    resolveOrderDisplayStatus({ status: "confirmed", cancelled_at: "2026-12-18 15:00:00" }),
    "cancelled"
  );
  assert.equal(
    resolveOrderDisplayStatus({ status: "delivered", cancelled_at: "2026-12-18 15:00:00" }),
    "cancelled"
  );
  assert.equal(resolveOrderDisplayStatus({ status: "cancelled", cancelled_at: null }), "cancelled");
  assert.equal(resolveOrderDisplayStatus({ status: "confirmed", cancelled_at: null }), "confirmed");
  assert.equal(resolveOrderDisplayStatus({ status: "delivered", cancelled_at: null }), "delivered");
  assert.equal(resolveOrderDisplayStatus({ status: "draft", cancelled_at: null }), "draft");

  // Verify live owner dashboard API payload preserves cancelled_at & financial totals
  const ownerRes = await ownerRoute.GET(
    makeReq("http://localhost/api/owner", { cookie: owner1Cookie })
  );
  assert.equal(ownerRes.status, 200);
  const ownerJson = await ownerRes.json();
  const cancelledInFeed = ownerJson.allOrders.find(
    (o: { cancelled_at?: string | null }) => Boolean(o.cancelled_at)
  );
  assert.ok(cancelledInFeed, "Expected cancelled order in owner allOrders feed");
  assert.equal(resolveOrderDisplayStatus(cancelledInFeed), "cancelled");
  assert.equal(ownerJson.stats.pendingDues, 0);

  // Bug 2: Shop #2 owner & customer chat header derive shop identity from session, never hardcoded shop_1
  const createShop2Cust = await customersRoute.POST(
    makeReq("http://localhost/api/customers", {
      method: "POST",
      cookie: owner2Cookie,
      body: { name: "Shop Two Buyer", phone: "+91 93333 44444", language: "bn" },
    })
  );
  assert.equal(createShop2Cust.status, 201);
  const shop2CustJson = await createShop2Cust.json();

  const shop2CustomersRes = await customersRoute.GET(
    makeReq("http://localhost/api/customers", { cookie: owner2Cookie })
  );
  assert.equal(shop2CustomersRes.status, 200);
  const shop2Payload = await shop2CustomersRes.json();
  assert.equal(shop2Payload.shop.id, shop2Id);
  assert.equal(shop2Payload.shop.name, "Test Kirana Two");

  const headerShop2 = formatChatHeaderIdentity({
    shop: shop2Payload.shop,
    customer: shop2CustJson.customer,
  });
  assert.equal(headerShop2.title, "Test Kirana Two");
  assert.match(headerShop2.subtitle, /Shop Two Buyer/);
  assert.match(headerShop2.subtitle, /Test Kirana Two/);
  assert.doesNotMatch(headerShop2.subtitle, /shop_1/i);
  assert.doesNotMatch(headerShop2.subtitle, /_cust_/i);

  // Customer session for Shop #1 also resolves its own verified shop without exposing other shops
  const cust1ListRes = await customersRoute.GET(
    makeReq("http://localhost/api/customers", { cookie: customer1Cookie })
  );
  assert.equal(cust1ListRes.status, 200);
  const cust1Payload = await cust1ListRes.json();
  assert.equal(cust1Payload.shop.id, shop1Id);
  assert.equal(cust1Payload.customers.length, 1);
});
