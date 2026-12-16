import fs from "node:fs";
import path from "node:path";
import { createClient, type Client, type InArgs, type ResultSet } from "@libsql/client/http";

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

type SqlArg = string | number | null;

export interface DbExecutor {
  queryAll<T>(sql: string, args?: SqlArg[]): Promise<T[]>;
  queryOne<T>(sql: string, args?: SqlArg[]): Promise<T | undefined>;
  run(sql: string, args?: SqlArg[]): Promise<{ lastInsertRowid: number; changes: number }>;
  exec(sql: string): Promise<void>;
}

export interface DbDriver extends DbExecutor {
  readonly mode: "turso" | "local";
  withTransaction<R>(fn: (tx: DbExecutor) => Promise<R>): Promise<R>;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn', 'hinglish'))
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    items_json TEXT NOT NULL,
    total REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'delivered')),
    deliver_on TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    amount REAL NOT NULL CHECK (amount >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS promises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('payment', 'delivery')),
    due_date TEXT NOT NULL,
    note TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
  )`,
  `CREATE TABLE IF NOT EXISTS catalog_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    aliases_json TEXT NOT NULL DEFAULT '[]',
    unit TEXT NOT NULL,
    price_per_unit REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS memory_refs (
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
  )`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('customer', 'assistant', 'system')),
    content TEXT NOT NULL,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

const MIGRATIONS: Array<{ id: string; statements: string[] }> = [
  {
    id: "001_initial_khata_schema",
    statements: SCHEMA_STATEMENTS.slice(1),
  },
];

const globalForDb = globalThis as unknown as {
  __khataDriver?: DbDriver;
  __khataDriverKey?: string;
  __khataInitPromise?: Promise<void>;
  __khataInitKey?: string;
};

export function getDbPath(): string {
  return process.env.KHATA_DB_PATH || path.join(process.cwd(), "data", "khata.db");
}

function getDbConfigKey(): string {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const explicitLocal = process.env.KHATA_DB_PATH?.trim();
  if (explicitLocal) {
    return `local:${explicitLocal}`;
  }
  if (tursoUrl) {
    return `turso:${tursoUrl}`;
  }
  return `local:${getDbPath()}`;
}

function mapLibsqlRows<T>(res: ResultSet): T[] {
  return res.rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (let i = 0; i < res.columns.length; i += 1) {
      const col = res.columns[i];
      const val = row[i];
      out[col] = typeof val === "bigint" ? Number(val) : val;
    }
    return out as T;
  });
}

function createTursoDriver(url: string, authToken?: string): DbDriver {
  if (!authToken && (url.startsWith("libsql://") || url.startsWith("https://"))) {
    throw new Error("TURSO_AUTH_TOKEN is required when TURSO_DATABASE_URL is configured.");
  }

  const client: Client = createClient({
    url,
    authToken,
  });

  const executor: DbExecutor = {
    async queryAll<T>(sql: string, args: SqlArg[] = []): Promise<T[]> {
      const res = await client.execute({ sql, args: args as InArgs });
      return mapLibsqlRows<T>(res);
    },
    async queryOne<T>(sql: string, args: SqlArg[] = []): Promise<T | undefined> {
      const res = await client.execute({ sql, args: args as InArgs });
      return mapLibsqlRows<T>(res)[0];
    },
    async run(sql: string, args: SqlArg[] = []) {
      const res = await client.execute({ sql, args: args as InArgs });
      return {
        lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : 0,
        changes: res.rowsAffected,
      };
    },
    async exec(sql: string) {
      await client.executeMultiple(sql);
    },
  };

  return {
    mode: "turso",
    ...executor,
    async withTransaction<R>(fn: (tx: DbExecutor) => Promise<R>): Promise<R> {
      const tx = await client.transaction("write");
      const txExec: DbExecutor = {
        async queryAll<T>(sql: string, args: SqlArg[] = []): Promise<T[]> {
          const res = await tx.execute({ sql, args: args as InArgs });
          return mapLibsqlRows<T>(res);
        },
        async queryOne<T>(sql: string, args: SqlArg[] = []): Promise<T | undefined> {
          const res = await tx.execute({ sql, args: args as InArgs });
          return mapLibsqlRows<T>(res)[0];
        },
        async run(sql: string, args: SqlArg[] = []) {
          const res = await tx.execute({ sql, args: args as InArgs });
          return {
            lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : 0,
            changes: res.rowsAffected,
          };
        },
        async exec(sql: string) {
          for (const stmt of sql.split(";").map((s) => s.trim()).filter(Boolean)) {
            await tx.execute(stmt);
          }
        },
      };

      try {
        const result = await fn(txExec);
        await tx.commit();
        return result;
      } catch (err) {
        await tx.rollback();
        throw err;
      }
    },
  };
}

async function createLocalSqliteDriver(targetPath: string): Promise<DbDriver> {
  const { default: Database } = await import("better-sqlite3");
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const db = new Database(targetPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  let txChain = Promise.resolve();

  const executor: DbExecutor = {
    async queryAll<T>(sql: string, args: SqlArg[] = []): Promise<T[]> {
      return db.prepare(sql).all(...args) as T[];
    },
    async queryOne<T>(sql: string, args: SqlArg[] = []): Promise<T | undefined> {
      return db.prepare(sql).get(...args) as T | undefined;
    },
    async run(sql: string, args: SqlArg[] = []) {
      const info = db.prepare(sql).run(...args);
      return {
        lastInsertRowid: Number(info.lastInsertRowid),
        changes: info.changes,
      };
    },
    async exec(sql: string) {
      db.exec(sql);
    },
  };

  return {
    mode: "local",
    ...executor,
    async withTransaction<R>(fn: (tx: DbExecutor) => Promise<R>): Promise<R> {
      const runInsideLock = async (): Promise<R> => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const res = await fn(executor);
          db.exec("COMMIT");
          return res;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      };

      const next = txChain.then(runInsideLock, runInsideLock);
      txChain = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    },
  };
}

async function getDriver(): Promise<DbDriver> {
  const configKey = getDbConfigKey();
  if (globalForDb.__khataDriver && globalForDb.__khataDriverKey === configKey) {
    return globalForDb.__khataDriver;
  }

  const explicitLocal = process.env.KHATA_DB_PATH?.trim();
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

  let driver: DbDriver;
  if (!explicitLocal && tursoUrl) {
    driver = createTursoDriver(tursoUrl, tursoToken);
  } else {
    const isVercelProd = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
    if (!explicitLocal && isVercelProd) {
      throw new Error(
        "TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required in Vercel deployments."
      );
    }
    driver = await createLocalSqliteDriver(getDbPath());
  }

  globalForDb.__khataDriver = driver;
  globalForDb.__khataDriverKey = configKey;
  return driver;
}

/**
 * Safely ensures all required tables exist without dropping or deleting existing rows.
 * Idempotent across both local SQLite and production Turso.
 */
export async function ensureSchema(): Promise<{
  mode: "turso" | "local";
  appliedMigrations: string[];
}> {
  const driver = await getDriver();
  const configKey = getDbConfigKey();

  if (globalForDb.__khataInitPromise && globalForDb.__khataInitKey === configKey) {
    await globalForDb.__khataInitPromise;
    return { mode: driver.mode, appliedMigrations: [] };
  }

  const appliedMigrations: string[] = [];
  const initPromise = (async () => {
    await driver.run(SCHEMA_STATEMENTS[0]);

    for (const migration of MIGRATIONS) {
      const existing = await driver.queryOne<{ id: string }>(
        "SELECT id FROM schema_migrations WHERE id = ?",
        [migration.id]
      );
      for (const stmt of migration.statements) {
        await driver.run(stmt);
      }
      if (!existing) {
        await driver.run("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)", [migration.id]);
        appliedMigrations.push(migration.id);
      }
    }
  })();

  globalForDb.__khataInitKey = configKey;
  globalForDb.__khataInitPromise = initPromise;

  try {
    await initPromise;
  } catch (err) {
    globalForDb.__khataInitPromise = undefined;
    throw err;
  }

  return { mode: driver.mode, appliedMigrations };
}

export async function getDb(): Promise<DbDriver> {
  await ensureSchema();
  return getDriver();
}

export function parseOrderItems(itemsJson: string): OrderItem[] {
  try {
    const parsed = JSON.parse(itemsJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function getCustomerById(customerId: number): Promise<CustomerRow | undefined> {
  const db = await getDb();
  return db.queryOne<CustomerRow>(
    "SELECT id, shop_id, name, phone, language FROM customers WHERE id = ?",
    [customerId]
  );
}

export async function listCustomers(shopId: number): Promise<CustomerRow[]> {
  const db = await getDb();
  return db.queryAll<CustomerRow>(
    "SELECT id, shop_id, name, phone, language FROM customers WHERE shop_id = ? ORDER BY id ASC",
    [shopId]
  );
}

export async function getCustomerDue(customerId: number): Promise<{
  total_billed: number;
  total_paid: number;
  due: number;
}> {
  const db = await getDb();
  const row = await db.queryOne<{ total_billed: number; total_paid: number }>(
    `
    SELECT
      COALESCE((SELECT SUM(total) FROM orders WHERE customer_id = ? AND status IN ('confirmed', 'delivered')), 0) AS total_billed,
      COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = ?), 0) AS total_paid
    `,
    [customerId, customerId]
  );

  const totalBilled = Number(row?.total_billed ?? 0);
  const totalPaid = Number(row?.total_paid ?? 0);
  return {
    total_billed: Math.round(totalBilled * 100) / 100,
    total_paid: Math.round(totalPaid * 100) / 100,
    due: Math.round((totalBilled - totalPaid) * 100) / 100,
  };
}

export async function getShopCustomersWithDues(shopId: number): Promise<CustomerWithDue[]> {
  const db = await getDb();
  return db.queryAll<CustomerWithDue>(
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
    `,
    [shopId]
  );
}

export async function getCatalogItems(shopId: number): Promise<CatalogItemRow[]> {
  const db = await getDb();
  return db.queryAll<CatalogItemRow>(
    "SELECT id, shop_id, name, aliases_json, unit, price_per_unit FROM catalog_items WHERE shop_id = ? ORDER BY id ASC",
    [shopId]
  );
}

/**
 * Computes item line totals and overall order total in deterministic server code from catalog prices.
 * Never delegates price math to an LLM.
 */
export async function priceItemsFromCatalog(
  shopId: number,
  rawItems: Array<{ name: string; qty: number; unit: string }>
): Promise<{ items: OrderItem[]; total: number; hasUnpricedItems: boolean }> {
  const catalog = await getCatalogItems(shopId);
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

export async function getLastConfirmedOrder(
  customerId: number
): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const row = await db.queryOne<OrderRow>(
    `
    SELECT id, customer_id, items_json, total, status, deliver_on, created_at
    FROM orders
    WHERE customer_id = ? AND status IN ('confirmed', 'delivered')
    ORDER BY datetime(created_at) DESC, id DESC
    LIMIT 1
    `,
    [customerId]
  );

  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export async function getOrderById(
  orderId: number
): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const row = await db.queryOne<OrderRow>(
    "SELECT id, customer_id, items_json, total, status, deliver_on, created_at FROM orders WHERE id = ?",
    [orderId]
  );
  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export async function createDraftOrder(params: {
  customerId: number;
  items: OrderItem[];
  total: number;
  deliverOn: string;
}): Promise<OrderRow & { items: OrderItem[] }> {
  const db = await getDb();
  const res = await db.run(
    `
    INSERT INTO orders (customer_id, items_json, total, status, deliver_on)
    VALUES (?, ?, ?, 'draft', ?)
    `,
    [params.customerId, JSON.stringify(params.items), params.total, params.deliverOn]
  );

  const created = await getOrderById(res.lastInsertRowid);
  if (!created) {
    throw new Error("Failed to read back created draft order.");
  }
  return created;
}

export async function updateDraftOrder(params: {
  orderId: number;
  items?: OrderItem[];
  total?: number;
  deliverOn?: string | null;
}): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const existing = await getOrderById(params.orderId);
  if (!existing) return null;

  const nextItems = params.items ?? existing.items;
  const nextTotal = params.total !== undefined ? params.total : existing.total;
  const nextDeliverOn = params.deliverOn !== undefined ? params.deliverOn : existing.deliver_on;

  await db.run(`UPDATE orders SET items_json = ?, total = ?, deliver_on = ? WHERE id = ?`, [
    JSON.stringify(nextItems),
    nextTotal,
    nextDeliverOn,
    params.orderId,
  ]);

  return getOrderById(params.orderId);
}

export async function confirmOrderInDb(params: {
  orderId: number;
  items?: OrderItem[];
  total?: number;
  deliverOn?: string | null;
  paidAmount?: number;
  paymentPromise?: { dueDate: string; note: string } | null;
}): Promise<{
  order: OrderRow & { items: OrderItem[] };
  paidAmount: number;
  dueAfter: number;
}> {
  const db = await getDb();
  const existing = await getOrderById(params.orderId);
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

  await db.withTransaction(async (tx) => {
    await tx.run(
      `
      UPDATE orders
      SET items_json = ?, total = ?, deliver_on = ?, status = 'confirmed'
      WHERE id = ?
      `,
      [JSON.stringify(nextItems), nextTotal, nextDeliverOn, params.orderId]
    );

    if (paidAmount > 0) {
      await tx.run(`INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`, [
        existing.customer_id,
        params.orderId,
        paidAmount,
      ]);
    }

    if (params.paymentPromise && params.paymentPromise.dueDate && params.paymentPromise.note) {
      await tx.run(
        `INSERT INTO promises (customer_id, kind, due_date, note, done) VALUES (?, 'payment', ?, ?, 0)`,
        [existing.customer_id, params.paymentPromise.dueDate, params.paymentPromise.note]
      );
    }
  });

  const updated = (await getOrderById(params.orderId))!;
  const { due } = await getCustomerDue(existing.customer_id);
  return { order: updated, paidAmount, dueAfter: due };
}

export async function markOrderDeliveredInDb(
  orderId: number
): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  await db.run(`UPDATE orders SET status = 'delivered' WHERE id = ? AND status = 'confirmed'`, [
    orderId,
  ]);
  return getOrderById(orderId);
}

export async function recordPaymentInDb(params: {
  customerId: number;
  orderId?: number | null;
  amount: number;
}): Promise<{ paymentId: number; dueAfter: number }> {
  const db = await getDb();
  if (params.amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  return db.withTransaction(async (tx) => {
    const res = await tx.run(
      `INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`,
      [params.customerId, params.orderId ?? null, params.amount]
    );

    const row = await tx.queryOne<{ total_billed: number; total_paid: number }>(
      `
      SELECT
        COALESCE((SELECT SUM(total) FROM orders WHERE customer_id = ? AND status IN ('confirmed', 'delivered')), 0) AS total_billed,
        COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = ?), 0) AS total_paid
      `,
      [params.customerId, params.customerId]
    );
    const dueAfter =
      Math.round((Number(row?.total_billed ?? 0) - Number(row?.total_paid ?? 0)) * 100) / 100;

    if (dueAfter <= 0) {
      await tx.run(`UPDATE promises SET done = 1 WHERE customer_id = ? AND kind = 'payment'`, [
        params.customerId,
      ]);
    }
    return { paymentId: res.lastInsertRowid, dueAfter };
  });
}

export async function createPromiseInDb(params: {
  customerId: number;
  kind: PromiseKind;
  dueDate: string;
  note: string;
}): Promise<PromiseRow> {
  const db = await getDb();
  const res = await db.run(
    `INSERT INTO promises (customer_id, kind, due_date, note, done) VALUES (?, ?, ?, ?, 0)`,
    [params.customerId, params.kind, params.dueDate, params.note]
  );

  const row = await db.queryOne<PromiseRow>(
    `SELECT id, customer_id, kind, due_date, note, done FROM promises WHERE id = ?`,
    [res.lastInsertRowid]
  );
  if (!row) {
    throw new Error("Failed to read back created promise.");
  }
  return row;
}

export async function markPromiseDoneInDb(promiseId: number): Promise<void> {
  const db = await getDb();
  await db.run(`UPDATE promises SET done = 1 WHERE id = ?`, [promiseId]);
}

export async function getDraftOrders(shopId: number): Promise<DraftOrderView[]> {
  const db = await getDb();
  const rows = await db.queryAll<
    OrderRow & {
      customer_name: string;
      customer_phone: string;
      customer_language: CustomerLanguage;
    }
  >(
    `
    SELECT
      o.id, o.customer_id, o.items_json, o.total, o.status, o.deliver_on, o.created_at,
      c.name AS customer_name, c.phone AS customer_phone, c.language AS customer_language
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.shop_id = ? AND o.status = 'draft'
    ORDER BY datetime(o.created_at) DESC, o.id DESC
    `,
    [shopId]
  );

  const customers = await getShopCustomersWithDues(shopId);
  const dueMap = new Map(customers.map((c) => [c.id, c.due]));

  return rows.map((row) => ({
    ...row,
    items: parseOrderItems(row.items_json),
    customer_due: dueMap.get(row.customer_id) ?? 0,
  }));
}

export async function getTodayDeliveries(
  shopId: number,
  todayISO: string
): Promise<DeliveryOrderView[]> {
  const db = await getDb();
  const rows = await db.queryAll<
    OrderRow & {
      customer_name: string;
      customer_phone: string;
    }
  >(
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
    `,
    [shopId, todayISO]
  );

  const customers = await getShopCustomersWithDues(shopId);
  const dueMap = new Map(customers.map((c) => [c.id, c.due]));

  return rows.map((row) => ({
    ...row,
    items: parseOrderItems(row.items_json),
    customer_due: dueMap.get(row.customer_id) ?? 0,
    is_overdue: Boolean(row.deliver_on && row.deliver_on < todayISO),
  }));
}

export async function getTodayCollections(
  shopId: number,
  todayISO: string
): Promise<CollectionItemView[]> {
  const db = await getDb();
  const customersWithDues = await getShopCustomersWithDues(shopId);
  const openPromises = await db.queryAll<PromiseRow>(
    `
    SELECT p.id, p.customer_id, p.kind, p.due_date, p.note, p.done
    FROM promises p
    JOIN customers c ON c.id = p.customer_id
    WHERE c.shop_id = ?
      AND p.kind = 'payment'
      AND p.done = 0
      AND p.due_date <= ?
    ORDER BY p.due_date ASC
    `,
    [shopId, todayISO]
  );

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

export async function addMemoryRef(params: {
  shopId: number;
  customerId: number;
  spaceId: string;
  sourceId: string;
  memoryId?: number | null;
  kind: string;
  summaryText: string;
}): Promise<MemoryRefRow> {
  const db = await getDb();
  const res = await db.run(
    `
    INSERT INTO memory_refs (shop_id, customer_id, space_id, source_id, memory_id, kind, summary_text)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      params.shopId,
      params.customerId,
      params.spaceId,
      params.sourceId,
      params.memoryId ?? null,
      params.kind,
      params.summaryText,
    ]
  );

  const row = await db.queryOne<MemoryRefRow>("SELECT * FROM memory_refs WHERE id = ?", [
    res.lastInsertRowid,
  ]);
  if (!row) {
    throw new Error("Failed to read back created memory reference.");
  }
  return row;
}

export async function getCustomerMemoryRefs(
  customerId: number,
  kind?: string
): Promise<MemoryRefRow[]> {
  const db = await getDb();
  if (kind) {
    return db.queryAll<MemoryRefRow>(
      "SELECT * FROM memory_refs WHERE customer_id = ? AND kind = ? ORDER BY datetime(updated_at) DESC, id DESC",
      [customerId, kind]
    );
  }
  return db.queryAll<MemoryRefRow>(
    "SELECT * FROM memory_refs WHERE customer_id = ? ORDER BY datetime(updated_at) DESC, id DESC",
    [customerId]
  );
}

export async function updateMemoryRef(params: {
  id: number;
  sourceId?: string;
  memoryId?: number | null;
  summaryText: string;
}): Promise<void> {
  const db = await getDb();
  await db.run(
    `
    UPDATE memory_refs
    SET source_id = COALESCE(?, source_id),
        memory_id = COALESCE(?, memory_id),
        summary_text = ?,
        updated_at = datetime('now')
    WHERE id = ?
    `,
    [params.sourceId ?? null, params.memoryId ?? null, params.summaryText, params.id]
  );
}

export async function getShopSpaceIds(shopId: number): Promise<string[]> {
  const db = await getDb();
  const fromRefs = await db.queryAll<{ space_id: string }>(
    "SELECT DISTINCT space_id FROM memory_refs WHERE shop_id = ?",
    [shopId]
  );
  const fromCustomers = await db.queryAll<{ id: number }>(
    "SELECT id FROM customers WHERE shop_id = ?",
    [shopId]
  );

  const spaces = new Set<string>();
  spaces.add(`shop_${shopId}`);
  for (const row of fromRefs) spaces.add(row.space_id);
  for (const c of fromCustomers) spaces.add(`shop_${shopId}_cust_${c.id}`);
  return Array.from(spaces);
}

export async function deleteMemoryRefsForCustomer(customerId: number): Promise<void> {
  const db = await getDb();
  await db.run("DELETE FROM memory_refs WHERE customer_id = ?", [customerId]);
}

export async function deleteMemoryRefsForShop(shopId: number): Promise<void> {
  const db = await getDb();
  await db.run("DELETE FROM memory_refs WHERE shop_id = ?", [shopId]);
}

export async function appendChatMessage(params: {
  shopId: number;
  customerId: number;
  role: "customer" | "assistant" | "system";
  content: string;
  orderId?: number | null;
}): Promise<ChatMessageRow> {
  const db = await getDb();
  const res = await db.run(
    `
    INSERT INTO chat_messages (shop_id, customer_id, role, content, order_id)
    VALUES (?, ?, ?, ?, ?)
    `,
    [params.shopId, params.customerId, params.role, params.content, params.orderId ?? null]
  );

  const row = await db.queryOne<ChatMessageRow>("SELECT * FROM chat_messages WHERE id = ?", [
    res.lastInsertRowid,
  ]);
  if (!row) {
    throw new Error("Failed to read back created chat message.");
  }
  return row;
}

export async function getChatHistory(customerId: number, limit = 30): Promise<ChatMessageRow[]> {
  const db = await getDb();
  const rows = await db.queryAll<ChatMessageRow>(
    `
    SELECT id, shop_id, customer_id, role, content, order_id, created_at
    FROM chat_messages
    WHERE customer_id = ?
    ORDER BY id DESC
    LIMIT ?
    `,
    [customerId, limit]
  );
  return rows.reverse();
}

export async function getLatestCustomerMessage(customerId: number): Promise<string | null> {
  const db = await getDb();
  const row = await db.queryOne<{ content: string }>(
    `
    SELECT content
    FROM chat_messages
    WHERE customer_id = ? AND role = 'customer'
    ORDER BY id DESC
    LIMIT 1
    `,
    [customerId]
  );
  return row?.content ?? null;
}

export async function getAllOrdersWithCustomers(
  shopId: number
): Promise<OrderWithCustomerView[]> {
  const db = await getDb();
  const rows = await db.queryAll<
    OrderRow & {
      customer_name: string;
      customer_phone: string;
      customer_language: CustomerLanguage;
    }
  >(
    `
    SELECT
      o.id, o.customer_id, o.items_json, o.total, o.status, o.deliver_on, o.created_at,
      c.name AS customer_name, c.phone AS customer_phone, c.language AS customer_language
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.shop_id = ?
    ORDER BY o.id DESC
    `,
    [shopId]
  );

  const dueMap = new Map<number, number>();
  for (const c of await getShopCustomersWithDues(shopId)) {
    dueMap.set(c.id, c.due);
  }

  return rows.map((row) => ({
    ...row,
    items: parseOrderItems(row.items_json),
    customer_due: dueMap.get(row.customer_id) ?? 0,
  }));
}

export async function getLatestDraftOrder(
  customerId: number
): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const row = await db.queryOne<OrderRow>(
    `
    SELECT id, customer_id, items_json, total, status, deliver_on, created_at
    FROM orders
    WHERE customer_id = ? AND status = 'draft'
    ORDER BY id DESC
    LIMIT 1
    `,
    [customerId]
  );

  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export async function getOwnerDashboardStats(
  shopId: number,
  todayISO: string
): Promise<OwnerDashboardStats> {
  const db = await getDb();
  const [allOrders, customers, deliveries] = await Promise.all([
    getAllOrdersWithCustomers(shopId),
    getShopCustomersWithDues(shopId),
    getTodayDeliveries(shopId, todayISO),
  ]);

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

  // Build 7-day sales overview ending at todayISO using SQLite IST date arithmetic.
  // Only confirmed and delivered orders count as completed sales (never drafts).
  const dailyRows = await db.queryAll<{ day: string; sales: number; orders: number }>(
    `
    SELECT
      date(o.created_at, '+330 minutes') AS day,
      ROUND(SUM(o.total), 2) AS sales,
      COUNT(*) AS orders
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.shop_id = ? AND o.status IN ('confirmed', 'delivered')
    GROUP BY day
    `,
    [shopId]
  );

  const dailyMap = new Map<string, { sales: number; orders: number }>();
  for (const r of dailyRows) {
    if (r.day) dailyMap.set(r.day, { sales: Number(r.sales ?? 0), orders: Number(r.orders ?? 0) });
  }

  const todaySales = dailyMap.get(todayISO)?.sales ?? 0;

  const salesOverview: SalesOverviewPoint[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dayRow = await db.queryOne<{ d: string }>(`SELECT date(?, ?) AS d`, [
      todayISO,
      `${offset} days`,
    ]);
    const dateStr = dayRow?.d ?? todayISO;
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
