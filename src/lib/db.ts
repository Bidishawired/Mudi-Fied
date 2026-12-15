import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export type CustomerLanguage = "en" | "bn" | "hinglish";
export type OrderStatus = "draft" | "confirmed" | "delivered";
export type PromiseKind = "payment" | "delivery";

export interface OrderItem {
  name: string;
  qty: number;
  unit: string;
  unitPrice?: number | null;
  lineTotal?: number | null;
}

export interface CustomerRow {
  id: number;
  shop_id: number;
  name: string;
  phone: string;
  language: CustomerLanguage;
}

export interface CustomerWithDue extends CustomerRow {
  total_billed: number;
  total_paid: number;
  due: number;
}

export interface OrderRow {
  id: number;
  customer_id: number;
  items_json: string;
  total: number;
  status: OrderStatus;
  deliver_on: string | null;
  created_at: string;
}

export interface DraftOrderView extends OrderRow {
  items: OrderItem[];
  customer_name: string;
  customer_phone: string;
  customer_language: CustomerLanguage;
  customer_due: number;
}

export interface DeliveryOrderView extends OrderRow {
  items: OrderItem[];
  customer_name: string;
  customer_phone: string;
  customer_due: number;
  is_overdue: boolean;
}

export interface PromiseRow {
  id: number;
  customer_id: number;
  kind: PromiseKind;
  due_date: string;
  note: string;
  done: number;
}

export interface CollectionItemView {
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  customer_language: CustomerLanguage;
  due: number;
  open_promises: PromiseRow[];
}

export interface CatalogItemRow {
  id: number;
  shop_id: number;
  name: string;
  aliases_json: string;
  unit: string;
  price_per_unit: number;
}

export interface MemoryRefRow {
  id: number;
  shop_id: number;
  customer_id: number;
  space_id: string;
  source_id: string;
  memory_id: number | null;
  kind: string;
  summary_text: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageRow {
  id: number;
  shop_id: number;
  customer_id: number;
  role: "customer" | "assistant" | "system";
  content: string;
  order_id: number | null;
  created_at: string;
}

const globalForDb = globalThis as unknown as {
  __khataDb?: Database.Database;
  __khataDbPath?: string;
};

export function getDbPath(): string {
  return process.env.KHATA_DB_PATH || path.join(process.cwd(), "data", "khata.db");
}

function initSchema(db: Database.Database): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn', 'hinglish'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      items_json TEXT NOT NULL,
      total REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'delivered')),
      deliver_on TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      amount REAL NOT NULL CHECK (amount >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('payment', 'delivery')),
      due_date TEXT NOT NULL,
      note TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS catalog_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      aliases_json TEXT NOT NULL DEFAULT '[]',
      unit TEXT NOT NULL,
      price_per_unit REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memory_refs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      space_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      memory_id INTEGER,
      kind TEXT NOT NULL,
      summary_text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('customer', 'assistant', 'system')),
      content TEXT NOT NULL,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export function getDb(): Database.Database {
  const targetPath = getDbPath();
  if (globalForDb.__khataDb && globalForDb.__khataDbPath === targetPath) {
    return globalForDb.__khataDb;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const db = new Database(targetPath);
  initSchema(db);

  globalForDb.__khataDb = db;
  globalForDb.__khataDbPath = targetPath;
  return db;
}

export function parseOrderItems(itemsJson: string): OrderItem[] {
  try {
    const parsed = JSON.parse(itemsJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getCustomerById(customerId: number): CustomerRow | undefined {
  const db = getDb();
  return db
    .prepare("SELECT id, shop_id, name, phone, language FROM customers WHERE id = ?")
    .get(customerId) as CustomerRow | undefined;
}

export function listCustomers(shopId: number): CustomerRow[] {
  const db = getDb();
  return db
    .prepare("SELECT id, shop_id, name, phone, language FROM customers WHERE shop_id = ? ORDER BY id ASC")
    .all(shopId) as CustomerRow[];
}

export function getCustomerDue(customerId: number): {
  total_billed: number;
  total_paid: number;
  due: number;
} {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        COALESCE((SELECT SUM(total) FROM orders WHERE customer_id = ? AND status IN ('confirmed', 'delivered')), 0) AS total_billed,
        COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = ?), 0) AS total_paid
      `
    )
    .get(customerId, customerId) as { total_billed: number; total_paid: number };

  const totalBilled = Number(row?.total_billed ?? 0);
  const totalPaid = Number(row?.total_paid ?? 0);
  return {
    total_billed: Math.round(totalBilled * 100) / 100,
    total_paid: Math.round(totalPaid * 100) / 100,
    due: Math.round((totalBilled - totalPaid) * 100) / 100,
  };
}

export function getShopCustomersWithDues(shopId: number): CustomerWithDue[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        c.id,
        c.shop_id,
        c.name,
        c.phone,
        c.language,
        COALESCE(o.total_billed, 0) AS total_billed,
        COALESCE(p.total_paid, 0) AS total_paid,
        ROUND(COALESCE(o.total_billed, 0) - COALESCE(p.total_paid, 0), 2) AS due
      FROM customers c
      LEFT JOIN (
        SELECT customer_id, SUM(total) AS total_billed
        FROM orders
        WHERE status IN ('confirmed', 'delivered')
        GROUP BY customer_id
      ) o ON o.customer_id = c.id
      LEFT JOIN (
        SELECT customer_id, SUM(amount) AS total_paid
        FROM payments
        GROUP BY customer_id
      ) p ON p.customer_id = c.id
      WHERE c.shop_id = ?
      ORDER BY due DESC, c.id ASC
      `
    )
    .all(shopId) as CustomerWithDue[];

  return rows;
}

export function getCatalogItems(shopId: number): CatalogItemRow[] {
  const db = getDb();
  return db
    .prepare(
      "SELECT id, shop_id, name, aliases_json, unit, price_per_unit FROM catalog_items WHERE shop_id = ? ORDER BY id ASC"
    )
    .all(shopId) as CatalogItemRow[];
}

/**
 * Computes item line totals and overall order total in deterministic server code from SQLite catalog prices.
 * Never delegates price math to an LLM.
 */
export function priceItemsFromCatalog(
  shopId: number,
  rawItems: Array<{ name: string; qty: number; unit: string }>
): { items: OrderItem[]; total: number; hasUnpricedItems: boolean } {
  const catalog = getCatalogItems(shopId);
  let total = 0;
  let hasUnpricedItems = false;

  const items: OrderItem[] = rawItems.map((item) => {
    const normalized = item.name.trim().toLowerCase();
    const match = catalog.find((cat) => {
      if (cat.name.toLowerCase() === normalized) return true;
      if (normalized.includes(cat.name.toLowerCase()) || cat.name.toLowerCase().includes(normalized)) {
        return true;
      }
      try {
        const aliases: string[] = JSON.parse(cat.aliases_json);
        return aliases.some(
          (a) => a.toLowerCase() === normalized || normalized.includes(a.toLowerCase())
        );
      } catch {
        return false;
      }
    });

    if (!match) {
      hasUnpricedItems = true;
      return {
        name: item.name,
        qty: item.qty,
        unit: item.unit,
        unitPrice: null,
        lineTotal: null,
      };
    }

    const lineTotal = Math.round(item.qty * match.price_per_unit * 100) / 100;
    total += lineTotal;
    return {
      name: match.name,
      qty: item.qty,
      unit: item.unit || match.unit,
      unitPrice: match.price_per_unit,
      lineTotal,
    };
  });

  return {
    items,
    total: Math.round(total * 100) / 100,
    hasUnpricedItems,
  };
}

export function getLastConfirmedOrder(customerId: number): (OrderRow & { items: OrderItem[] }) | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT id, customer_id, items_json, total, status, deliver_on, created_at
      FROM orders
      WHERE customer_id = ? AND status IN ('confirmed', 'delivered')
      ORDER BY datetime(created_at) DESC, id DESC
      LIMIT 1
      `
    )
    .get(customerId) as OrderRow | undefined;

  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export function getOrderById(orderId: number): (OrderRow & { items: OrderItem[] }) | null {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, customer_id, items_json, total, status, deliver_on, created_at FROM orders WHERE id = ?"
    )
    .get(orderId) as OrderRow | undefined;
  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export function createDraftOrder(params: {
  customerId: number;
  items: OrderItem[];
  total: number;
  deliverOn: string;
}): OrderRow {
  const db = getDb();
  const res = db
    .prepare(
      `
      INSERT INTO orders (customer_id, items_json, total, status, deliver_on)
      VALUES (?, ?, ?, 'draft', ?)
      `
    )
    .run(params.customerId, JSON.stringify(params.items), params.total, params.deliverOn);

  return getOrderById(Number(res.lastInsertRowid))!;
}

export function updateDraftOrder(params: {
  orderId: number;
  items?: OrderItem[];
  total?: number;
  deliverOn?: string | null;
}): OrderRow | null {
  const db = getDb();
  const existing = getOrderById(params.orderId);
  if (!existing) return null;

  const nextItems = params.items ?? existing.items;
  const nextTotal = params.total !== undefined ? params.total : existing.total;
  const nextDeliverOn = params.deliverOn !== undefined ? params.deliverOn : existing.deliver_on;

  db.prepare(
    `UPDATE orders SET items_json = ?, total = ?, deliver_on = ? WHERE id = ?`
  ).run(JSON.stringify(nextItems), nextTotal, nextDeliverOn, params.orderId);

  return getOrderById(params.orderId);
}

export function confirmOrderInDb(params: {
  orderId: number;
  items?: OrderItem[];
  total?: number;
  deliverOn?: string | null;
  paidAmount?: number;
  paymentPromise?: { dueDate: string; note: string } | null;
}): {
  order: OrderRow & { items: OrderItem[] };
  paidAmount: number;
  dueAfter: number;
} {
  const db = getDb();
  const existing = getOrderById(params.orderId);
  if (!existing) {
    throw new Error(`Order #${params.orderId} not found.`);
  }
  if (existing.status !== "draft") {
    throw new Error(`Order #${params.orderId} is already ${existing.status}.`);
  }

  const nextItems = params.items ?? existing.items;
  const nextTotal = params.total !== undefined ? params.total : existing.total;
  const nextDeliverOn = params.deliverOn !== undefined ? params.deliverOn : existing.deliver_on;
  const paidAmount = Math.max(0, Number(params.paidAmount ?? 0));

  const tx = db.transaction(() => {
    db.prepare(
      `
      UPDATE orders
      SET items_json = ?, total = ?, deliver_on = ?, status = 'confirmed'
      WHERE id = ?
      `
    ).run(JSON.stringify(nextItems), nextTotal, nextDeliverOn, params.orderId);

    if (paidAmount > 0) {
      db.prepare(
        `INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`
      ).run(existing.customer_id, params.orderId, paidAmount);
    }

    if (params.paymentPromise && params.paymentPromise.dueDate && params.paymentPromise.note) {
      db.prepare(
        `INSERT INTO promises (customer_id, kind, due_date, note, done) VALUES (?, 'payment', ?, ?, 0)`
      ).run(existing.customer_id, params.paymentPromise.dueDate, params.paymentPromise.note);
    }
  });

  tx();

  const updated = getOrderById(params.orderId)!;
  const { due } = getCustomerDue(existing.customer_id);
  return { order: updated, paidAmount, dueAfter: due };
}

export function markOrderDeliveredInDb(orderId: number): OrderRow | null {
  const db = getDb();
  db.prepare(`UPDATE orders SET status = 'delivered' WHERE id = ? AND status = 'confirmed'`).run(
    orderId
  );
  return getOrderById(orderId);
}

export function recordPaymentInDb(params: {
  customerId: number;
  orderId?: number | null;
  amount: number;
}): { paymentId: number; dueAfter: number } {
  const db = getDb();
  if (params.amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  const tx = db.transaction(() => {
    const res = db
      .prepare(`INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`)
      .run(params.customerId, params.orderId ?? null, params.amount);

    const { due } = getCustomerDue(params.customerId);
    if (due <= 0) {
      db.prepare(`UPDATE promises SET done = 1 WHERE customer_id = ? AND kind = 'payment'`).run(
        params.customerId
      );
    }
    return { paymentId: Number(res.lastInsertRowid), dueAfter: due };
  });

  return tx();
}

export function createPromiseInDb(params: {
  customerId: number;
  kind: PromiseKind;
  dueDate: string;
  note: string;
}): PromiseRow {
  const db = getDb();
  const res = db
    .prepare(`INSERT INTO promises (customer_id, kind, due_date, note, done) VALUES (?, ?, ?, ?, 0)`)
    .run(params.customerId, params.kind, params.dueDate, params.note);

  return db
    .prepare(`SELECT id, customer_id, kind, due_date, note, done FROM promises WHERE id = ?`)
    .get(Number(res.lastInsertRowid)) as PromiseRow;
}

export function markPromiseDoneInDb(promiseId: number): void {
  const db = getDb();
  db.prepare(`UPDATE promises SET done = 1 WHERE id = ?`).run(promiseId);
}

export function getDraftOrders(shopId: number): DraftOrderView[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        o.id, o.customer_id, o.items_json, o.total, o.status, o.deliver_on, o.created_at,
        c.name AS customer_name, c.phone AS customer_phone, c.language AS customer_language
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      WHERE c.shop_id = ? AND o.status = 'draft'
      ORDER BY datetime(o.created_at) DESC, o.id DESC
      `
    )
    .all(shopId) as Array<
    OrderRow & {
      customer_name: string;
      customer_phone: string;
      customer_language: CustomerLanguage;
    }
  >;

  return rows.map((row) => ({
    ...row,
    items: parseOrderItems(row.items_json),
    customer_due: getCustomerDue(row.customer_id).due,
  }));
}

export function getTodayDeliveries(shopId: number, todayISO: string): DeliveryOrderView[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        o.id, o.customer_id, o.items_json, o.total, o.status, o.deliver_on, o.created_at,
        c.name AS customer_name, c.phone AS customer_phone
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      WHERE c.shop_id = ?
        AND o.status = 'confirmed'
        AND (o.deliver_on IS NULL OR o.deliver_on <= ?)
      ORDER BY o.deliver_on ASC, o.id ASC
      `
    )
    .all(shopId, todayISO) as Array<
    OrderRow & {
      customer_name: string;
      customer_phone: string;
    }
  >;

  return rows.map((row) => ({
    ...row,
    items: parseOrderItems(row.items_json),
    customer_due: getCustomerDue(row.customer_id).due,
    is_overdue: Boolean(row.deliver_on && row.deliver_on < todayISO),
  }));
}

export function getTodayCollections(shopId: number, todayISO: string): CollectionItemView[] {
  const db = getDb();
  const customersWithDues = getShopCustomersWithDues(shopId);
  const openPromises = db
    .prepare(
      `
      SELECT p.id, p.customer_id, p.kind, p.due_date, p.note, p.done
      FROM promises p
      JOIN customers c ON c.id = p.customer_id
      WHERE c.shop_id = ?
        AND p.kind = 'payment'
        AND p.done = 0
        AND p.due_date <= ?
      ORDER BY p.due_date ASC
      `
    )
    .all(shopId, todayISO) as PromiseRow[];

  const promisesByCustomer = new Map<number, PromiseRow[]>();
  for (const p of openPromises) {
    const list = promisesByCustomer.get(p.customer_id) ?? [];
    list.push(p);
    promisesByCustomer.set(p.customer_id, list);
  }

  return customersWithDues
    .filter((c) => c.due > 0 || promisesByCustomer.has(c.id))
    .map((c) => ({
      customer_id: c.id,
      customer_name: c.name,
      customer_phone: c.phone,
      customer_language: c.language,
      due: c.due,
      open_promises: promisesByCustomer.get(c.id) ?? [],
    }));
}

export function addMemoryRef(params: {
  shopId: number;
  customerId: number;
  spaceId: string;
  sourceId: string;
  memoryId?: number | null;
  kind: string;
  summaryText: string;
}): MemoryRefRow {
  const db = getDb();
  const res = db
    .prepare(
      `
      INSERT INTO memory_refs (shop_id, customer_id, space_id, source_id, memory_id, kind, summary_text)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `
    )
    .run(
      params.shopId,
      params.customerId,
      params.spaceId,
      params.sourceId,
      params.memoryId ?? null,
      params.kind,
      params.summaryText
    );

  return db
    .prepare("SELECT * FROM memory_refs WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as MemoryRefRow;
}

export function getCustomerMemoryRefs(customerId: number, kind?: string): MemoryRefRow[] {
  const db = getDb();
  if (kind) {
    return db
      .prepare(
        "SELECT * FROM memory_refs WHERE customer_id = ? AND kind = ? ORDER BY datetime(updated_at) DESC, id DESC"
      )
      .all(customerId, kind) as MemoryRefRow[];
  }
  return db
    .prepare(
      "SELECT * FROM memory_refs WHERE customer_id = ? ORDER BY datetime(updated_at) DESC, id DESC"
    )
    .all(customerId) as MemoryRefRow[];
}

export function updateMemoryRef(params: {
  id: number;
  sourceId?: string;
  memoryId?: number | null;
  summaryText: string;
}): void {
  const db = getDb();
  db.prepare(
    `
    UPDATE memory_refs
    SET source_id = COALESCE(?, source_id),
        memory_id = COALESCE(?, memory_id),
        summary_text = ?,
        updated_at = datetime('now')
    WHERE id = ?
    `
  ).run(params.sourceId ?? null, params.memoryId ?? null, params.summaryText, params.id);
}

export function getShopSpaceIds(shopId: number): string[] {
  const db = getDb();
  const fromRefs = db
    .prepare("SELECT DISTINCT space_id FROM memory_refs WHERE shop_id = ?")
    .all(shopId) as Array<{ space_id: string }>;
  const fromCustomers = db
    .prepare("SELECT id FROM customers WHERE shop_id = ?")
    .all(shopId) as Array<{ id: number }>;

  const spaces = new Set<string>();
  spaces.add(`shop_${shopId}`);
  for (const row of fromRefs) spaces.add(row.space_id);
  for (const c of fromCustomers) spaces.add(`shop_${shopId}_cust_${c.id}`);
  return Array.from(spaces);
}

export function deleteMemoryRefsForCustomer(customerId: number): void {
  const db = getDb();
  db.prepare("DELETE FROM memory_refs WHERE customer_id = ?").run(customerId);
}

export function deleteMemoryRefsForShop(shopId: number): void {
  const db = getDb();
  db.prepare("DELETE FROM memory_refs WHERE shop_id = ?").run(shopId);
}

export function appendChatMessage(params: {
  shopId: number;
  customerId: number;
  role: "customer" | "assistant" | "system";
  content: string;
  orderId?: number | null;
}): ChatMessageRow {
  const db = getDb();
  const res = db
    .prepare(
      `
      INSERT INTO chat_messages (shop_id, customer_id, role, content, order_id)
      VALUES (?, ?, ?, ?, ?)
      `
    )
    .run(params.shopId, params.customerId, params.role, params.content, params.orderId ?? null);

  return db
    .prepare("SELECT * FROM chat_messages WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as ChatMessageRow;
}

export function getChatHistory(customerId: number, limit = 30): ChatMessageRow[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT id, shop_id, customer_id, role, content, order_id, created_at
      FROM chat_messages
      WHERE customer_id = ?
      ORDER BY id DESC
      LIMIT ?
      `
    )
    .all(customerId, limit)
    .reverse() as ChatMessageRow[];
}

export function getLatestCustomerMessage(customerId: number): string | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT content
      FROM chat_messages
      WHERE customer_id = ? AND role = 'customer'
      ORDER BY id DESC
      LIMIT 1
      `
    )
    .get(customerId) as { content: string } | undefined;
  return row?.content ?? null;
}

export interface OrderWithCustomerView extends OrderRow {
  items: OrderItem[];
  customer_name: string;
  customer_phone: string;
  customer_language: CustomerLanguage;
  customer_due: number;
}

export interface SalesOverviewPoint {
  date: string;
  label: string;
  sales: number;
  orders: number;
}

export interface OwnerDashboardStats {
  todaySales: number;
  totalOrders: number;
  pendingCount: number;
  outForDeliveryCount: number;
  deliveredCount: number;
  pendingDues: number;
  duesCustomerCount: number;
  pendingDeliveries: number;
  salesOverview: SalesOverviewPoint[];
}

export function getAllOrdersWithCustomers(shopId: number): OrderWithCustomerView[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        o.id, o.customer_id, o.items_json, o.total, o.status, o.deliver_on, o.created_at,
        c.name AS customer_name, c.phone AS customer_phone, c.language AS customer_language
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      WHERE c.shop_id = ?
      ORDER BY o.id DESC
      `
    )
    .all(shopId) as Array<
    OrderRow & {
      customer_name: string;
      customer_phone: string;
      customer_language: CustomerLanguage;
    }
  >;

  const dueMap = new Map<number, number>();
  for (const c of getShopCustomersWithDues(shopId)) {
    dueMap.set(c.id, c.due);
  }

  return rows.map((row) => ({
    ...row,
    items: parseOrderItems(row.items_json),
    customer_due: dueMap.get(row.customer_id) ?? 0,
  }));
}

export function getLatestDraftOrder(customerId: number): (OrderRow & { items: OrderItem[] }) | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT id, customer_id, items_json, total, status, deliver_on, created_at
      FROM orders
      WHERE customer_id = ? AND status = 'draft'
      ORDER BY id DESC
      LIMIT 1
      `
    )
    .get(customerId) as OrderRow | undefined;

  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export function getOwnerDashboardStats(
  shopId: number,
  todayISO: string
): OwnerDashboardStats {
  const db = getDb();
  const allOrders = getAllOrdersWithCustomers(shopId);
  const customers = getShopCustomersWithDues(shopId);
  const deliveries = getTodayDeliveries(shopId, todayISO);

  let pendingCount = 0;
  let outForDeliveryCount = 0;
  let deliveredCount = 0;

  for (const ord of allOrders) {
    if (ord.status === "draft") pendingCount += 1;
    if (ord.status === "confirmed") outForDeliveryCount += 1;
    if (ord.status === "delivered") deliveredCount += 1;
  }

  const pendingDues = customers.reduce((sum, c) => sum + (c.due > 0 ? c.due : 0), 0);
  const duesCustomerCount = customers.filter((c) => c.due > 0).length;

  // Build 7-day sales overview ending at todayISO using SQLite IST date arithmetic
  // Only confirmed and delivered orders count as completed sales (never drafts).
  const dailyRows = db
    .prepare(
      `
      SELECT
        date(o.created_at, '+330 minutes') AS day,
        ROUND(SUM(o.total), 2) AS sales,
        COUNT(*) AS orders
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      WHERE c.shop_id = ? AND o.status IN ('confirmed', 'delivered')
      GROUP BY day
      `
    )
    .all(shopId) as Array<{ day: string; sales: number; orders: number }>;

  const dailyMap = new Map<string, { sales: number; orders: number }>();
  for (const r of dailyRows) {
    if (r.day) dailyMap.set(r.day, { sales: Number(r.sales ?? 0), orders: Number(r.orders ?? 0) });
  }

  const todaySales = dailyMap.get(todayISO)?.sales ?? 0;

  const salesOverview: SalesOverviewPoint[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dayRow = db
      .prepare(`SELECT date(?, ?) AS d`)
      .get(todayISO, `${offset} days`) as { d: string };
    const dateStr = dayRow.d;
    const weekdayLabel = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    }).format(new Date(`${dateStr}T12:00:00+05:30`));
    const bucket = dailyMap.get(dateStr);
    salesOverview.push({
      date: dateStr,
      label: weekdayLabel,
      sales: bucket?.sales ?? 0,
      orders: bucket?.orders ?? 0,
    });
  }

  return {
    todaySales: Math.round(todaySales * 100) / 100,
    totalOrders: allOrders.length,
    pendingCount,
    outForDeliveryCount,
    deliveredCount,
    pendingDues: Math.round(pendingDues * 100) / 100,
    duesCustomerCount,
    pendingDeliveries: deliveries.length,
    salesOverview,
  };
}
