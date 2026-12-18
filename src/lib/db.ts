import fs from "node:fs";
import path from "node:path";
import { createClient, type Client, type InArgs, type ResultSet } from "@libsql/client/http";

export type CustomerLanguage = "en" | "bn" | "hinglish";
export type OrderStatus = "draft" | "confirmed" | "delivered";
export type PromiseKind = "payment" | "delivery";

export interface ShopRow {
  id: number;
  name: string;
  phone: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  map_url?: string | null;
  created_at: string;
}

export interface OwnerRow {
  id: number;
  shop_id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export interface SessionRow {
  id: string;
  role: "owner" | "customer";
  owner_id: number | null;
  customer_id: number | null;
  shop_id: number;
  expires_at: string;
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  shop_id: number;
  actor_role: string;
  actor_id: number | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details_json: string;
  created_at: string;
}

export interface OrderItem {
  catalogItemId?: number | null;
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
  has_pin?: boolean;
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
  discount?: number;
  status: OrderStatus;
  deliver_on: string | null;
  cancelled_at?: string | null;
  idempotency_key?: string | null;
  created_at: string;
}

export interface PaymentRow {
  id: number;
  customer_id: number;
  order_id: number | null;
  amount: number;
  note?: string | null;
  idempotency_key?: string | null;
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
  last_payment: PaymentRow | null;
}

export interface CatalogItemRow {
  id: number;
  shop_id: number;
  name: string;
  aliases_json: string;
  unit: string;
  price_per_unit: number;
  stock_qty: number;
  low_stock_threshold: number;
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
  yesterdaySales: number;
  totalPaymentsToday: number;
  ordersToday: number;
  totalOrders: number;
  pendingCount: number;
  outForDeliveryCount: number;
  deliveredCount: number;
  cancelledCount: number;
  pendingDues: number;
  duesCustomerCount: number;
  pendingDeliveries: number;
  lowStockCount: number;
  salesOverview: SalesOverviewPoint[];
}

export interface TopProductStat {
  name: string;
  unit: string;
  qtySold: number;
  revenue: number;
  orderCount: number;
}

export interface FrequentCustomerStat {
  customerId: number;
  name: string;
  phone: string;
  orderCount: number;
  totalSpent: number;
  due: number;
}

export interface RecentTransactionItem {
  id: string;
  type: "order" | "payment";
  customerId: number;
  customerName: string;
  amount: number;
  detail: string;
  createdAt: string;
}

export interface BusinessIntelligenceView {
  stats: OwnerDashboardStats;
  topSellingProducts: TopProductStat[];
  frequentCustomers: FrequentCustomerStat[];
  lowStockItems: CatalogItemRow[];
  recentTransactions: RecentTransactionItem[];
  hasEnoughDataForTrend: boolean;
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

const AUTH_AND_AUDIT_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS shops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `INSERT OR IGNORE INTO shops (id, name, phone, address)
   VALUES (1, 'Mudi-Fied Kirana', '+91 90000 00000', 'Sector I, Salt Lake, Kolkata')`,
  `CREATE TABLE IF NOT EXISTS owners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('owner', 'customer')),
    owner_id INTEGER REFERENCES owners(id) ON DELETE CASCADE,
    customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
    shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    actor_role TEXT NOT NULL,
    actor_id INTEGER,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

const INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS idx_customers_shop ON customers(shop_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_customer_status ON orders(customer_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_promises_customer_done ON promises(customer_id, done, due_date)`,
  `CREATE INDEX IF NOT EXISTS idx_catalog_shop ON catalog_items(shop_id)`,
  `CREATE INDEX IF NOT EXISTS idx_memory_refs_customer ON memory_refs(customer_id, kind)`,
  `CREATE INDEX IF NOT EXISTS idx_chat_messages_customer ON chat_messages(customer_id, id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_shop ON audit_logs(shop_id, id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uniq_payments_idemp ON payments(customer_id, idempotency_key) WHERE idempotency_key IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uniq_orders_idemp ON orders(customer_id, idempotency_key) WHERE idempotency_key IS NOT NULL`,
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
  const isVercelProd = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const explicitLocal = process.env.KHATA_DB_PATH?.trim();
  if (!isVercelProd && explicitLocal) {
    return `local:${explicitLocal}`;
  }
  if (tursoUrl) {
    return `turso:${tursoUrl}`;
  }
  if (isVercelProd) {
    return "turso:unconfigured";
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

  let lockChain = Promise.resolve();

  function runSerialized<R>(fn: () => Promise<R>): Promise<R> {
    const next = lockChain.then(fn, fn);
    lockChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  const rawExecutor: DbExecutor = {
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

  const executor: DbExecutor = {
    queryAll<T>(sql: string, args: SqlArg[] = []): Promise<T[]> {
      return runSerialized(() => rawExecutor.queryAll<T>(sql, args));
    },
    queryOne<T>(sql: string, args: SqlArg[] = []): Promise<T | undefined> {
      return runSerialized(() => rawExecutor.queryOne<T>(sql, args));
    },
    run(sql: string, args: SqlArg[] = []) {
      return runSerialized(() => rawExecutor.run(sql, args));
    },
    exec(sql: string) {
      return runSerialized(() => rawExecutor.exec(sql));
    },
  };

  return {
    mode: "local",
    ...executor,
    withTransaction<R>(fn: (tx: DbExecutor) => Promise<R>): Promise<R> {
      return runSerialized(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const res = await fn(rawExecutor);
          db.exec("COMMIT");
          return res;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      });
    },
  };
}

async function getDriver(): Promise<DbDriver> {
  const configKey = getDbConfigKey();
  if (globalForDb.__khataDriver && globalForDb.__khataDriverKey === configKey) {
    return globalForDb.__khataDriver;
  }

  const isVercelProd = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  const explicitLocal = process.env.KHATA_DB_PATH?.trim();
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

  let driver: DbDriver;
  if (isVercelProd) {
    if (!tursoUrl) {
      throw new Error(
        "TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required in Vercel deployments."
      );
    }
    driver = createTursoDriver(tursoUrl, tursoToken);
  } else if (!explicitLocal && tursoUrl) {
    driver = createTursoDriver(tursoUrl, tursoToken);
  } else {
    driver = await createLocalSqliteDriver(getDbPath());
  }

  globalForDb.__khataDriver = driver;
  globalForDb.__khataDriverKey = configKey;
  return driver;
}

async function addColumnIfMissing(
  driver: DbDriver,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const cols = await driver.queryAll<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    await driver.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/**
 * Safely runs idempotent schema migrations without deleting or modifying existing records.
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

    const applyMigration = async (id: string, fn: () => Promise<void>) => {
      const existing = await driver.queryOne<{ id: string }>(
        "SELECT id FROM schema_migrations WHERE id = ?",
        [id]
      );
      await fn();
      if (!existing) {
        await driver.run("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)", [id]);
        appliedMigrations.push(id);
      }
    };

    await applyMigration("001_initial_khata_schema", async () => {
      for (const stmt of SCHEMA_STATEMENTS.slice(1)) {
        await driver.run(stmt);
      }
    });

    await applyMigration("002_auth_shops_and_audit", async () => {
      for (const stmt of AUTH_AND_AUDIT_STATEMENTS) {
        await driver.run(stmt);
      }
    });

    await applyMigration("003_inventory_idempotency_and_indexes", async () => {
      await addColumnIfMissing(driver, "customers", "pin_hash", "TEXT");
      await addColumnIfMissing(driver, "catalog_items", "stock_qty", "REAL NOT NULL DEFAULT 50");
      await addColumnIfMissing(
        driver,
        "catalog_items",
        "low_stock_threshold",
        "REAL NOT NULL DEFAULT 10"
      );
      await addColumnIfMissing(driver, "orders", "discount", "REAL NOT NULL DEFAULT 0");
      await addColumnIfMissing(driver, "orders", "idempotency_key", "TEXT");
      await addColumnIfMissing(driver, "orders", "cancelled_at", "TEXT");
      await addColumnIfMissing(driver, "payments", "idempotency_key", "TEXT");
      await addColumnIfMissing(driver, "payments", "note", "TEXT");

      for (const stmt of INDEX_STATEMENTS) {
        await driver.run(stmt);
      }
    });

    await applyMigration("004_shop_location", async () => {
      await addColumnIfMissing(driver, "shops", "latitude", "REAL");
      await addColumnIfMissing(driver, "shops", "longitude", "REAL");
      await addColumnIfMissing(driver, "shops", "map_url", "TEXT");
    });

    await applyMigration("005_owner_bootstrap_lock", async () => {
      await driver.run(`
        CREATE TABLE IF NOT EXISTS owner_bootstrap_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          claimed_by_owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
          method TEXT NOT NULL CHECK (method IN ('cli', 'claim_code')),
          claimed_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      await driver.run(`
        INSERT OR IGNORE INTO owner_bootstrap_state (id, claimed_by_owner_id, method)
        SELECT 1, id, 'cli' FROM owners ORDER BY id ASC LIMIT 1
      `);
    });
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

export async function logAuditEvent(
  txOrDb: DbExecutor,
  params: {
    shopId: number;
    actorRole: string;
    actorId?: number | null;
    action: string;
    entityType: string;
    entityId?: number | null;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  await txOrDb.run(
    `
    INSERT INTO audit_logs (shop_id, actor_role, actor_id, action, entity_type, entity_id, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      params.shopId,
      params.actorRole,
      params.actorId ?? null,
      params.action,
      params.entityType,
      params.entityId ?? null,
      JSON.stringify(params.details ?? {}),
    ]
  );
}

// ---------- Auth, Shops & Sessions ----------

export async function countOwners(): Promise<number> {
  const db = await getDb();
  const row = await db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM owners");
  return Number(row?.cnt ?? 0);
}

export async function getShopById(shopId: number): Promise<ShopRow | undefined> {
  const db = await getDb();
  return db.queryOne<ShopRow>(
    "SELECT id, name, phone, address, latitude, longitude, map_url, created_at FROM shops WHERE id = ?",
    [shopId]
  );
}

export async function updateShopLocationInDb(params: {
  shopId: number;
  phone?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  mapUrl?: string | null;
  actorId?: number | null;
}): Promise<ShopRow | undefined> {
  const db = await getDb();
  return db.withTransaction(async (tx) => {
    const existing = await tx.queryOne<ShopRow>(
      "SELECT id, name, phone, address, latitude, longitude, map_url, created_at FROM shops WHERE id = ?",
      [params.shopId]
    );
    if (!existing) return undefined;

    await tx.run(
      `
      UPDATE shops
      SET phone = ?, address = ?, latitude = ?, longitude = ?, map_url = ?
      WHERE id = ?
      `,
      [
        params.phone !== undefined ? params.phone.trim() : existing.phone,
        params.address !== undefined ? params.address.trim() : existing.address,
        params.latitude !== undefined ? params.latitude : existing.latitude ?? null,
        params.longitude !== undefined ? params.longitude : existing.longitude ?? null,
        params.mapUrl !== undefined ? params.mapUrl : existing.map_url ?? null,
        params.shopId,
      ]
    );

    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "shop_location_updated",
      entityType: "shop",
      entityId: params.shopId,
      details: {
        address: params.address ?? existing.address,
        latitude: params.latitude ?? existing.latitude ?? null,
        longitude: params.longitude ?? existing.longitude ?? null,
      },
    });

    return tx.queryOne<ShopRow>(
      "SELECT id, name, phone, address, latitude, longitude, map_url, created_at FROM shops WHERE id = ?",
      [params.shopId]
    );
  });
}

export async function getOwnerByEmail(email: string): Promise<OwnerRow | undefined> {
  const db = await getDb();
  return db.queryOne<OwnerRow>(
    "SELECT id, shop_id, name, email, password_hash, created_at FROM owners WHERE lower(email) = lower(?)",
    [email.trim()]
  );
}

export class BootstrapAlreadyCompletedError extends Error {
  constructor(message = "Initial owner bootstrap is already completed and permanently disabled.") {
    super(message);
    this.name = "BootstrapAlreadyCompletedError";
  }
}

export class BootstrapRequiredError extends Error {
  constructor(
    message = "Initial shop owner must be bootstrapped first via server CLI (npm run bootstrap-owner) or valid OWNER_CLAIM_CODE."
  ) {
    super(message);
    this.name = "BootstrapRequiredError";
  }
}

const STARTER_CATALOG: Array<[string, string[], string, number, number]> = [
  ["Atta", ["atta", "wheat flour", "আটা"], "kg", 55, 40],
  ["Sugar", ["sugar", "chini", "চিনি"], "kg", 48, 30],
  ["Gobindobhog Rice", ["rice", "chal", "চাল"], "kg", 90, 45],
  ["Masoor Dal", ["dal", "masoor dal", "ডাল"], "kg", 130, 25],
  ["Mustard Oil", ["oil", "mustard oil", "সরষের তেল"], "L", 180, 20],
];

export async function isOwnerBootstrapped(): Promise<boolean> {
  const db = await getDb();
  const [ownerRow, lockRow] = await Promise.all([
    db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM owners"),
    db.queryOne<{ id: number }>("SELECT id FROM owner_bootstrap_state WHERE id = 1"),
  ]);
  return Number(ownerRow?.cnt ?? 0) > 0 || Boolean(lockRow);
}

/**
 * Atomically claims Shop #1 for the first owner and locks bootstrap permanently via a singleton row.
 */
export async function bootstrapFirstOwnerInDb(params: {
  name: string;
  email: string;
  passwordHash: string;
  shopName: string;
  phone?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  mapUrl?: string | null;
  method: "cli" | "claim_code";
}): Promise<{ owner: Omit<OwnerRow, "password_hash">; shop: ShopRow }> {
  const db = await getDb();
  const existingEmail = await getOwnerByEmail(params.email);
  if (existingEmail) {
    throw new Error("An account with this email already exists.");
  }

  try {
    return await db.withTransaction(async (tx) => {
      const ownerCountRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM owners");
      const lockRow = await tx.queryOne<{ id: number }>(
        "SELECT id FROM owner_bootstrap_state WHERE id = 1"
      );
      if (Number(ownerCountRow?.cnt ?? 0) > 0 || lockRow) {
        throw new BootstrapAlreadyCompletedError();
      }

      await tx.run(
        `
        INSERT INTO shops (id, name, phone, address, latitude, longitude, map_url)
        VALUES (1, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          phone = CASE WHEN excluded.phone != '' THEN excluded.phone ELSE shops.phone END,
          address = CASE WHEN excluded.address != '' THEN excluded.address ELSE shops.address END,
          latitude = COALESCE(excluded.latitude, shops.latitude),
          longitude = COALESCE(excluded.longitude, shops.longitude),
          map_url = COALESCE(excluded.map_url, shops.map_url)
        `,
        [
          params.shopName.trim(),
          params.phone ?? "",
          params.address ?? "",
          params.latitude ?? null,
          params.longitude ?? null,
          params.mapUrl ?? null,
        ]
      );

      const ownerRes = await tx.run(
        `INSERT INTO owners (shop_id, name, email, password_hash) VALUES (1, ?, ?, ?)`,
        [params.name.trim(), params.email.trim().toLowerCase(), params.passwordHash]
      );

      // Singleton PK (id = 1) guarantees only one concurrent bootstrap transaction can succeed
      await tx.run(
        `INSERT INTO owner_bootstrap_state (id, claimed_by_owner_id, method) VALUES (1, ?, ?)`,
        [ownerRes.lastInsertRowid, params.method]
      );

      const shop = (await tx.queryOne<ShopRow>(
        "SELECT id, name, phone, address, latitude, longitude, map_url, created_at FROM shops WHERE id = 1"
      ))!;
      const owner = (await tx.queryOne<OwnerRow>(
        "SELECT id, shop_id, name, email, password_hash, created_at FROM owners WHERE id = ?",
        [ownerRes.lastInsertRowid]
      ))!;

      await logAuditEvent(tx, {
        shopId: 1,
        actorRole: "owner",
        actorId: owner.id,
        action: "owner_bootstrapped",
        entityType: "owner",
        entityId: owner.id,
        details: { method: params.method, shopId: 1 },
      });

      return {
        owner: {
          id: owner.id,
          shop_id: owner.shop_id,
          name: owner.name,
          email: owner.email,
          created_at: owner.created_at,
        },
        shop,
      };
    });
  } catch (err) {
    if (err instanceof BootstrapAlreadyCompletedError) throw err;
    const msg = err instanceof Error ? err.message : "";
    if (/UNIQUE constraint failed.*owner_bootstrap_state/i.test(msg)) {
      throw new BootstrapAlreadyCompletedError();
    }
    throw err;
  }
}

/**
 * Registers an owner for a brand-new isolated shop (Shop #2+). Never assigns Shop #1 or existing data.
 */
export async function createOwnerWithShop(params: {
  name: string;
  email: string;
  passwordHash: string;
  shopName: string;
  phone?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  mapUrl?: string | null;
}): Promise<{ owner: Omit<OwnerRow, "password_hash">; shop: ShopRow }> {
  const db = await getDb();
  const existing = await getOwnerByEmail(params.email);
  if (existing) {
    throw new Error("An account with this email already exists.");
  }

  return db.withTransaction(async (tx) => {
    const ownerCountRow = await tx.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM owners");
    const lockRow = await tx.queryOne<{ id: number }>(
      "SELECT id FROM owner_bootstrap_state WHERE id = 1"
    );
    if (Number(ownerCountRow?.cnt ?? 0) === 0 || !lockRow) {
      throw new BootstrapRequiredError();
    }

    const shopRes = await tx.run(
      `INSERT INTO shops (name, phone, address, latitude, longitude, map_url) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        params.shopName.trim(),
        params.phone ?? "",
        params.address ?? "",
        params.latitude ?? null,
        params.longitude ?? null,
        params.mapUrl ?? null,
      ]
    );
    const shopId = shopRes.lastInsertRowid;

    for (const [itemName, aliases, unit, price, stock] of STARTER_CATALOG) {
      await tx.run(
        `INSERT INTO catalog_items (shop_id, name, aliases_json, unit, price_per_unit, stock_qty, low_stock_threshold)
         VALUES (?, ?, ?, ?, ?, ?, 10)`,
        [shopId, itemName, JSON.stringify(aliases), unit, price, stock]
      );
    }

    const ownerRes = await tx.run(
      `INSERT INTO owners (shop_id, name, email, password_hash) VALUES (?, ?, ?, ?)`,
      [shopId, params.name.trim(), params.email.trim().toLowerCase(), params.passwordHash]
    );

    const shop = (await tx.queryOne<ShopRow>(
      "SELECT id, name, phone, address, latitude, longitude, map_url, created_at FROM shops WHERE id = ?",
      [shopId]
    ))!;

    const owner = (await tx.queryOne<OwnerRow>(
      "SELECT id, shop_id, name, email, password_hash, created_at FROM owners WHERE id = ?",
      [ownerRes.lastInsertRowid]
    ))!;

    await logAuditEvent(tx, {
      shopId,
      actorRole: "owner",
      actorId: owner.id,
      action: "owner_registered",
      entityType: "owner",
      entityId: owner.id,
      details: { claimedInitialShop: false },
    });

    return {
      owner: {
        id: owner.id,
        shop_id: owner.shop_id,
        name: owner.name,
        email: owner.email,
        created_at: owner.created_at,
      },
      shop,
    };
  });
}

export async function createSessionInDb(params: {
  id: string;
  role: "owner" | "customer";
  shopId: number;
  ownerId?: number | null;
  customerId?: number | null;
  expiresAt: string;
}): Promise<void> {
  const db = await getDb();
  await db.run(
    `
    INSERT INTO sessions (id, role, owner_id, customer_id, shop_id, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      params.id,
      params.role,
      params.ownerId ?? null,
      params.customerId ?? null,
      params.shopId,
      params.expiresAt,
    ]
  );
}

export async function deleteSessionById(sessionId: string): Promise<void> {
  const db = await getDb();
  await db.run("DELETE FROM sessions WHERE id = ?", [sessionId]);
}

export async function getSessionWithActor(sessionId: string): Promise<
  | (SessionRow & {
      owner?: Omit<OwnerRow, "password_hash">;
      customer?: CustomerRow;
      shop?: ShopRow;
    })
  | undefined
> {
  const db = await getDb();
  const session = await db.queryOne<SessionRow>(
    "SELECT id, role, owner_id, customer_id, shop_id, expires_at, created_at FROM sessions WHERE id = ?",
    [sessionId]
  );
  if (!session) return undefined;

  const shop = await getShopById(session.shop_id);
  let owner: Omit<OwnerRow, "password_hash"> | undefined;
  let customer: CustomerRow | undefined;

  if (session.role === "owner" && session.owner_id) {
    owner = await db.queryOne<Omit<OwnerRow, "password_hash">>(
      "SELECT id, shop_id, name, email, created_at FROM owners WHERE id = ?",
      [session.owner_id]
    );
    if (!owner) return undefined;
  }

  if (session.role === "customer" && session.customer_id) {
    customer = await getCustomerById(session.customer_id, session.shop_id);
    if (!customer) return undefined;
  }

  return { ...session, owner, customer, shop };
}

// ---------- Customers ----------

export async function getCustomerById(
  customerId: number,
  shopId?: number
): Promise<CustomerRow | undefined> {
  const db = await getDb();
  const sql =
    shopId !== undefined
      ? "SELECT id, shop_id, name, phone, language, CASE WHEN pin_hash IS NOT NULL THEN 1 ELSE 0 END AS has_pin FROM customers WHERE id = ? AND shop_id = ?"
      : "SELECT id, shop_id, name, phone, language, CASE WHEN pin_hash IS NOT NULL THEN 1 ELSE 0 END AS has_pin FROM customers WHERE id = ?";
  const args = shopId !== undefined ? [customerId, shopId] : [customerId];
  const row = await db.queryOne<CustomerRow & { has_pin?: number }>(sql, args);
  if (!row) return undefined;
  return { ...row, has_pin: Boolean(row.has_pin) };
}

export async function findCustomerForLogin(params: {
  phone: string;
  shopId: number;
}): Promise<(CustomerRow & { pin_hash: string | null }) | undefined> {
  const db = await getDb();
  const normalized = params.phone.replace(/\s+/g, "").trim();
  const rows = await db.queryAll<CustomerRow & { pin_hash: string | null }>(
    "SELECT id, shop_id, name, phone, language, pin_hash FROM customers WHERE shop_id = ?",
    [params.shopId]
  );
  return rows.find((c) => c.phone.replace(/\s+/g, "").trim() === normalized);
}

export async function setCustomerPinHash(
  shopId: number,
  customerId: number,
  pinHash: string
): Promise<boolean> {
  const db = await getDb();
  const res = await db.run("UPDATE customers SET pin_hash = ? WHERE id = ? AND shop_id = ?", [
    pinHash,
    customerId,
    shopId,
  ]);
  return res.changes > 0;
}

export async function listCustomers(shopId: number): Promise<CustomerRow[]> {
  const db = await getDb();
  const rows = await db.queryAll<Omit<CustomerRow, "has_pin"> & { has_pin: number }>(
    "SELECT id, shop_id, name, phone, language, CASE WHEN pin_hash IS NOT NULL THEN 1 ELSE 0 END AS has_pin FROM customers WHERE shop_id = ? ORDER BY id ASC",
    [shopId]
  );
  return rows.map((r) => ({ ...r, has_pin: Boolean(r.has_pin) }));
}

export async function createCustomerInDb(params: {
  shopId: number;
  name: string;
  phone: string;
  language: CustomerLanguage;
  pinHash?: string | null;
  actorId?: number | null;
}): Promise<CustomerRow> {
  const db = await getDb();
  return db.withTransaction(async (tx) => {
    const res = await tx.run(
      `INSERT INTO customers (shop_id, name, phone, language, pin_hash) VALUES (?, ?, ?, ?, ?)`,
      [
        params.shopId,
        params.name.trim(),
        params.phone.trim(),
        params.language,
        params.pinHash ?? null,
      ]
    );
    const created = (await tx.queryOne<CustomerRow>(
      "SELECT id, shop_id, name, phone, language FROM customers WHERE id = ?",
      [res.lastInsertRowid]
    ))!;

    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "customer_created",
      entityType: "customer",
      entityId: created.id,
      details: { name: created.name, language: created.language },
    });

    return { ...created, has_pin: Boolean(params.pinHash) };
  });
}

export async function updateCustomerInDb(params: {
  shopId: number;
  customerId: number;
  name?: string;
  phone?: string;
  language?: CustomerLanguage;
  pinHash?: string | null;
  actorId?: number | null;
}): Promise<CustomerRow | null> {
  const db = await getDb();
  const existing = await getCustomerById(params.customerId, params.shopId);
  if (!existing) return null;

  await db.withTransaction(async (tx) => {
    await tx.run(
      `
      UPDATE customers
      SET name = COALESCE(?, name),
          phone = COALESCE(?, phone),
          language = COALESCE(?, language),
          pin_hash = COALESCE(?, pin_hash)
      WHERE id = ? AND shop_id = ?
      `,
      [
        params.name?.trim() ?? null,
        params.phone?.trim() ?? null,
        params.language ?? null,
        params.pinHash ?? null,
        params.customerId,
        params.shopId,
      ]
    );

    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "customer_updated",
      entityType: "customer",
      entityId: params.customerId,
    });
  });

  return (await getCustomerById(params.customerId, params.shopId)) ?? null;
}

// ---------- Financial Ledger & Balances ----------

export async function getCustomerDue(
  customerId: number,
  shopId?: number
): Promise<{
  total_billed: number;
  total_paid: number;
  due: number;
}> {
  const db = await getDb();
  if (shopId !== undefined) {
    const cust = await getCustomerById(customerId, shopId);
    if (!cust) {
      throw new Error("Customer not found in this shop.");
    }
  }

  const row = await db.queryOne<{ total_billed: number; total_paid: number }>(
    `
    SELECT
      COALESCE((
        SELECT SUM(total) FROM orders
        WHERE customer_id = ?
          AND status IN ('confirmed', 'delivered')
          AND cancelled_at IS NULL
      ), 0) AS total_billed,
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
  const rows = await db.queryAll<Omit<CustomerWithDue, "has_pin"> & { has_pin: number }>(
    `
    SELECT
      c.id,
      c.shop_id,
      c.name,
      c.phone,
      c.language,
      CASE WHEN c.pin_hash IS NOT NULL THEN 1 ELSE 0 END AS has_pin,
      COALESCE(o.total_billed, 0) AS total_billed,
      COALESCE(p.total_paid, 0) AS total_paid,
      ROUND(COALESCE(o.total_billed, 0) - COALESCE(p.total_paid, 0), 2) AS due
    FROM customers c
    LEFT JOIN (
      SELECT customer_id, SUM(total) AS total_billed
      FROM orders
      WHERE status IN ('confirmed', 'delivered') AND cancelled_at IS NULL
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

  return rows.map((r) => ({ ...r, has_pin: Boolean(r.has_pin) }));
}

export async function getCatalogItems(shopId: number): Promise<CatalogItemRow[]> {
  const db = await getDb();
  return db.queryAll<CatalogItemRow>(
    `SELECT id, shop_id, name, aliases_json, unit, price_per_unit,
            COALESCE(stock_qty, 50) AS stock_qty,
            COALESCE(low_stock_threshold, 10) AS low_stock_threshold
     FROM catalog_items
     WHERE shop_id = ?
     ORDER BY id ASC`,
    [shopId]
  );
}

export async function upsertCatalogItem(params: {
  shopId: number;
  id?: number;
  name: string;
  aliases?: string[];
  unit: string;
  pricePerUnit: number;
  stockQty: number;
  lowStockThreshold?: number;
  actorId?: number | null;
}): Promise<CatalogItemRow> {
  const db = await getDb();
  return db.withTransaction(async (tx) => {
    if (params.id) {
      const existing = await tx.queryOne<CatalogItemRow>(
        "SELECT id, shop_id FROM catalog_items WHERE id = ? AND shop_id = ?",
        [params.id, params.shopId]
      );
      if (!existing) {
        throw new Error("Product not found in this shop.");
      }

      await tx.run(
        `
        UPDATE catalog_items
        SET name = ?, aliases_json = COALESCE(?, aliases_json), unit = ?, price_per_unit = ?, stock_qty = ?, low_stock_threshold = ?
        WHERE id = ? AND shop_id = ?
        `,
        [
          params.name.trim(),
          params.aliases ? JSON.stringify(params.aliases) : null,
          params.unit.trim(),
          params.pricePerUnit,
          params.stockQty,
          params.lowStockThreshold ?? 10,
          params.id,
          params.shopId,
        ]
      );

      await logAuditEvent(tx, {
        shopId: params.shopId,
        actorRole: "owner",
        actorId: params.actorId ?? null,
        action: "product_updated",
        entityType: "catalog_item",
        entityId: params.id,
        details: { pricePerUnit: params.pricePerUnit, stockQty: params.stockQty },
      });

      return (await tx.queryOne<CatalogItemRow>(
        "SELECT id, shop_id, name, aliases_json, unit, price_per_unit, stock_qty, low_stock_threshold FROM catalog_items WHERE id = ?",
        [params.id]
      ))!;
    }

    const res = await tx.run(
      `
      INSERT INTO catalog_items (shop_id, name, aliases_json, unit, price_per_unit, stock_qty, low_stock_threshold)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [
        params.shopId,
        params.name.trim(),
        JSON.stringify(params.aliases ?? [params.name.trim().toLowerCase()]),
        params.unit.trim(),
        params.pricePerUnit,
        params.stockQty,
        params.lowStockThreshold ?? 10,
      ]
    );

    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "product_created",
      entityType: "catalog_item",
      entityId: res.lastInsertRowid,
      details: { name: params.name, pricePerUnit: params.pricePerUnit },
    });

    return (await tx.queryOne<CatalogItemRow>(
      "SELECT id, shop_id, name, aliases_json, unit, price_per_unit, stock_qty, low_stock_threshold FROM catalog_items WHERE id = ?",
      [res.lastInsertRowid]
    ))!;
  });
}

export async function adjustCatalogStock(params: {
  shopId: number;
  itemId: number;
  stockQty: number;
  lowStockThreshold?: number;
  actorId?: number | null;
}): Promise<CatalogItemRow | null> {
  const db = await getDb();
  const existing = await db.queryOne<CatalogItemRow>(
    "SELECT * FROM catalog_items WHERE id = ? AND shop_id = ?",
    [params.itemId, params.shopId]
  );
  if (!existing) return null;

  await db.withTransaction(async (tx) => {
    await tx.run(
      `
      UPDATE catalog_items
      SET stock_qty = ?, low_stock_threshold = COALESCE(?, low_stock_threshold)
      WHERE id = ? AND shop_id = ?
      `,
      [params.stockQty, params.lowStockThreshold ?? null, params.itemId, params.shopId]
    );
    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "stock_updated",
      entityType: "catalog_item",
      entityId: params.itemId,
      details: { prevStock: existing.stock_qty, nextStock: params.stockQty },
    });
  });

  return (
    (await db.queryOne<CatalogItemRow>(
      "SELECT id, shop_id, name, aliases_json, unit, price_per_unit, stock_qty, low_stock_threshold FROM catalog_items WHERE id = ?",
      [params.itemId]
    )) ?? null
  );
}

/**
 * Computes item line totals and overall order total in deterministic server code from shop catalog prices.
 * Verifies every matched product belongs to `shopId`. Never delegates price math to an LLM or client.
 */
export async function priceItemsFromCatalog(
  shopId: number,
  rawItems: Array<{ catalogItemId?: number | null; name: string; qty: number; unit: string }>,
  discount = 0
): Promise<{
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  hasUnpricedItems: boolean;
  unpricedNames: string[];
}> {
  const catalog = await getCatalogItems(shopId);
  let subtotal = 0;
  let hasUnpricedItems = false;
  const unpricedNames: string[] = [];

  const items: OrderItem[] = rawItems.map((item) => {
    if (!Number.isFinite(item.qty) || item.qty <= 0) {
      throw new Error(`Invalid quantity for "${item.name}".`);
    }

    let match: CatalogItemRow | undefined;
    if (item.catalogItemId) {
      match = catalog.find((c) => c.id === item.catalogItemId);
      if (!match) {
        throw new Error(`Product #${item.catalogItemId} does not belong to this shop.`);
      }
    } else {
      const normalized = item.name.trim().toLowerCase();
      match = catalog.find((cat) => {
        if (cat.name.toLowerCase() === normalized) return true;
        if (
          normalized.includes(cat.name.toLowerCase()) ||
          cat.name.toLowerCase().includes(normalized)
        ) {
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
    }

    if (!match) {
      hasUnpricedItems = true;
      unpricedNames.push(item.name);
      return {
        catalogItemId: null,
        name: item.name,
        qty: item.qty,
        unit: item.unit,
        unitPrice: null,
        lineTotal: null,
      };
    }

    const lineTotal = Math.round(item.qty * match.price_per_unit * 100) / 100;
    subtotal += lineTotal;
    return {
      catalogItemId: match.id,
      name: match.name,
      qty: item.qty,
      unit: item.unit || match.unit,
      unitPrice: match.price_per_unit,
      lineTotal,
    };
  });

  const roundedSubtotal = Math.round(subtotal * 100) / 100;
  const safeDiscount = Math.min(Math.max(0, Number(discount) || 0), roundedSubtotal);
  const total = Math.round((roundedSubtotal - safeDiscount) * 100) / 100;

  return {
    items,
    subtotal: roundedSubtotal,
    discount: Math.round(safeDiscount * 100) / 100,
    total,
    hasUnpricedItems,
    unpricedNames,
  };
}

export async function getLastConfirmedOrder(
  customerId: number,
  shopId?: number
): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const row = await db.queryOne<OrderRow>(
    shopId !== undefined
      ? `
        SELECT o.id, o.customer_id, o.items_json, o.total, o.discount, o.status, o.deliver_on, o.cancelled_at, o.idempotency_key, o.created_at
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        WHERE o.customer_id = ? AND c.shop_id = ? AND o.status IN ('confirmed', 'delivered') AND o.cancelled_at IS NULL
        ORDER BY datetime(o.created_at) DESC, o.id DESC
        LIMIT 1
        `
      : `
        SELECT id, customer_id, items_json, total, discount, status, deliver_on, cancelled_at, idempotency_key, created_at
        FROM orders
        WHERE customer_id = ? AND status IN ('confirmed', 'delivered') AND cancelled_at IS NULL
        ORDER BY datetime(created_at) DESC, id DESC
        LIMIT 1
        `,
    shopId !== undefined ? [customerId, shopId] : [customerId]
  );

  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export async function getOrderById(
  orderId: number,
  shopId?: number
): Promise<(OrderRow & { items: OrderItem[]; shop_id: number }) | null> {
  const db = await getDb();
  const row = await db.queryOne<OrderRow & { shop_id: number }>(
    shopId !== undefined
      ? `
        SELECT o.id, o.customer_id, o.items_json, o.total, COALESCE(o.discount, 0) AS discount,
               o.status, o.deliver_on, o.cancelled_at, o.idempotency_key, o.created_at, c.shop_id
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        WHERE o.id = ? AND c.shop_id = ?
        `
      : `
        SELECT o.id, o.customer_id, o.items_json, o.total, COALESCE(o.discount, 0) AS discount,
               o.status, o.deliver_on, o.cancelled_at, o.idempotency_key, o.created_at, c.shop_id
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        WHERE o.id = ?
        `,
    shopId !== undefined ? [orderId, shopId] : [orderId]
  );
  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export async function createDraftOrder(params: {
  customerId: number;
  items: OrderItem[];
  total: number;
  discount?: number;
  deliverOn: string;
  idempotencyKey?: string | null;
}): Promise<OrderRow & { items: OrderItem[]; duplicate?: boolean }> {
  const db = await getDb();

  if (params.idempotencyKey) {
    const existing = await db.queryOne<OrderRow>(
      `SELECT id, customer_id, items_json, total, COALESCE(discount, 0) AS discount, status, deliver_on, cancelled_at, idempotency_key, created_at
       FROM orders WHERE customer_id = ? AND idempotency_key = ?`,
      [params.customerId, params.idempotencyKey]
    );
    if (existing) {
      return { ...existing, items: parseOrderItems(existing.items_json), duplicate: true };
    }
  }

  const res = await db.run(
    `
    INSERT INTO orders (customer_id, items_json, total, discount, status, deliver_on, idempotency_key)
    VALUES (?, ?, ?, ?, 'draft', ?, ?)
    `,
    [
      params.customerId,
      JSON.stringify(params.items),
      params.total,
      params.discount ?? 0,
      params.deliverOn,
      params.idempotencyKey ?? null,
    ]
  );

  const created = await getOrderById(res.lastInsertRowid);
  if (!created) {
    throw new Error("Failed to read back created draft order.");
  }
  return created;
}

export async function updateDraftOrder(params: {
  shopId: number;
  orderId: number;
  items?: Array<{ catalogItemId?: number | null; name: string; qty: number; unit: string }>;
  discount?: number;
  deliverOn?: string | null;
  actorId?: number | null;
}): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const existing = await getOrderById(params.orderId, params.shopId);
  if (!existing || existing.cancelled_at) return null;

  const rawItems = params.items ?? existing.items;
  const nextDiscount = params.discount !== undefined ? params.discount : (existing.discount ?? 0);
  const priced = await priceItemsFromCatalog(params.shopId, rawItems, nextDiscount);
  if (priced.hasUnpricedItems) {
    throw new Error(
      `Catalog price missing for: ${priced.unpricedNames.join(", ")}. Add items to catalog first.`
    );
  }

  const nextDeliverOn = params.deliverOn !== undefined ? params.deliverOn : existing.deliver_on;

  await db.withTransaction(async (tx) => {
    await tx.run(
      `UPDATE orders SET items_json = ?, total = ?, discount = ?, deliver_on = ? WHERE id = ?`,
      [JSON.stringify(priced.items), priced.total, priced.discount, nextDeliverOn, params.orderId]
    );
    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "order_updated",
      entityType: "order",
      entityId: params.orderId,
      details: { prevTotal: existing.total, nextTotal: priced.total, discount: priced.discount },
    });
  });

  return getOrderById(params.orderId, params.shopId);
}

/**
 * Confirms a draft order using authoritative server-side catalog pricing (never trusting a client-supplied total),
 * deducts product stock, records optional initial payment/promise, and writes an audit log atomically.
 */
export async function confirmOrderInDb(params: {
  shopId: number;
  orderId: number;
  items?: Array<{ catalogItemId?: number | null; name: string; qty: number; unit: string }>;
  discount?: number;
  deliverOn?: string | null;
  paidAmount?: number;
  paymentPromise?: { dueDate: string; note: string } | null;
  actorId?: number | null;
}): Promise<{
  order: OrderRow & { items: OrderItem[] };
  paidAmount: number;
  dueAfter: number;
}> {
  const db = await getDb();
  const existing = await getOrderById(params.orderId, params.shopId);
  if (!existing) {
    throw new Error(`Order #${params.orderId} not found in this shop.`);
  }
  if (existing.cancelled_at) {
    throw new Error(`Order #${params.orderId} is cancelled and cannot be confirmed.`);
  }
  if (existing.status !== "draft") {
    throw new Error(`Order #${params.orderId} is already ${existing.status}.`);
  }

  const rawItems = params.items ?? existing.items;
  const discount = params.discount !== undefined ? params.discount : (existing.discount ?? 0);
  const priced = await priceItemsFromCatalog(params.shopId, rawItems, discount);
  if (priced.hasUnpricedItems) {
    throw new Error(
      `Cannot confirm order: unpriced item(s) [${priced.unpricedNames.join(", ")}] are not in this shop's catalog.`
    );
  }
  if (priced.items.length === 0) {
    throw new Error("Order must contain at least one item.");
  }

  const nextDeliverOn = params.deliverOn !== undefined ? params.deliverOn : existing.deliver_on;
  const paidAmount = Math.round(Math.max(0, Number(params.paidAmount ?? 0)) * 100) / 100;

  const currentDue = (await getCustomerDue(existing.customer_id, params.shopId)).due;
  const maxPayable = Math.round((currentDue + priced.total) * 100) / 100;
  if (paidAmount > maxPayable) {
    throw new Error(
      `Initial payment ₹${paidAmount} exceeds total payable balance ₹${maxPayable}.`
    );
  }

  await db.withTransaction(async (tx) => {
    const updateRes = await tx.run(
      `
      UPDATE orders
      SET items_json = ?, total = ?, discount = ?, deliver_on = ?, status = 'confirmed'
      WHERE id = ? AND status = 'draft' AND cancelled_at IS NULL
      `,
      [JSON.stringify(priced.items), priced.total, priced.discount, nextDeliverOn, params.orderId]
    );
    if (updateRes.changes === 0) {
      throw new Error(`Order #${params.orderId} could not be confirmed (already updated).`);
    }

    // Deduct stock from catalog items safely
    for (const item of priced.items) {
      if (item.catalogItemId) {
        await tx.run(
          `UPDATE catalog_items
           SET stock_qty = MAX(0, ROUND(COALESCE(stock_qty, 0) - ?, 3))
           WHERE id = ? AND shop_id = ?`,
          [item.qty, item.catalogItemId, params.shopId]
        );
      }
    }

    if (paidAmount > 0) {
      await tx.run(
        `INSERT INTO payments (customer_id, order_id, amount, note) VALUES (?, ?, ?, ?)`,
        [existing.customer_id, params.orderId, paidAmount, `Paid on order #${params.orderId} confirmation`]
      );
    }

    if (params.paymentPromise && params.paymentPromise.dueDate && params.paymentPromise.note) {
      await tx.run(
        `INSERT INTO promises (customer_id, kind, due_date, note, done) VALUES (?, 'payment', ?, ?, 0)`,
        [existing.customer_id, params.paymentPromise.dueDate, params.paymentPromise.note]
      );
    }

    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "order_confirmed",
      entityType: "order",
      entityId: params.orderId,
      details: { total: priced.total, discount: priced.discount, paidAmount },
    });
  });

  const updated = (await getOrderById(params.orderId, params.shopId))!;
  const { due } = await getCustomerDue(existing.customer_id, params.shopId);
  return { order: updated, paidAmount, dueAfter: due };
}

export async function cancelOrderInDb(params: {
  shopId: number;
  orderId: number;
  reason?: string;
  actorId?: number | null;
}): Promise<{ order: OrderRow & { items: OrderItem[] }; dueAfter: number }> {
  const db = await getDb();
  const existing = await getOrderById(params.orderId, params.shopId);
  if (!existing) {
    throw new Error(`Order #${params.orderId} not found in this shop.`);
  }
  if (existing.cancelled_at) {
    const { due } = await getCustomerDue(existing.customer_id, params.shopId);
    return { order: existing, dueAfter: due };
  }
  if (existing.status === "delivered") {
    throw new Error("Delivered orders cannot be cancelled.");
  }

  await db.withTransaction(async (tx) => {
    await tx.run(`UPDATE orders SET cancelled_at = datetime('now') WHERE id = ?`, [params.orderId]);

    if (existing.status === "confirmed") {
      for (const item of existing.items) {
        if (item.catalogItemId) {
          await tx.run(
            `UPDATE catalog_items SET stock_qty = ROUND(COALESCE(stock_qty, 0) + ?, 3) WHERE id = ? AND shop_id = ?`,
            [item.qty, item.catalogItemId, params.shopId]
          );
        }
      }
    }

    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "order_cancelled",
      entityType: "order",
      entityId: params.orderId,
      details: { prevStatus: existing.status, reason: params.reason ?? "Cancelled by owner" },
    });
  });

  const updated = (await getOrderById(params.orderId, params.shopId))!;
  const { due } = await getCustomerDue(existing.customer_id, params.shopId);
  return { order: updated, dueAfter: due };
}

export async function markOrderDeliveredInDb(
  orderId: number,
  shopId?: number,
  actorId?: number | null
): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const existing = await getOrderById(orderId, shopId);
  if (!existing || existing.cancelled_at) return null;
  if (existing.status !== "confirmed") {
    throw new Error(`Only confirmed orders can be marked delivered (current status: ${existing.status}).`);
  }

  await db.withTransaction(async (tx) => {
    await tx.run(
      `UPDATE orders SET status = 'delivered' WHERE id = ? AND status = 'confirmed' AND cancelled_at IS NULL`,
      [orderId]
    );
    await logAuditEvent(tx, {
      shopId: existing.shop_id,
      actorRole: "owner",
      actorId: actorId ?? null,
      action: "order_delivered",
      entityType: "order",
      entityId: orderId,
    });
  });

  return getOrderById(orderId, shopId);
}

/**
 * Records a payment atomically with shop ownership verification, idempotency protection,
 * overpayment guard, promise closure, and audit logging.
 */
export async function recordPaymentInDb(params: {
  shopId: number;
  customerId: number;
  orderId?: number | null;
  amount: number;
  note?: string | null;
  idempotencyKey?: string | null;
  allowOverpayment?: boolean;
  actorId?: number | null;
}): Promise<{ paymentId: number; dueAfter: number; duplicate: boolean }> {
  const db = await getDb();
  const roundedAmount = Math.round(Number(params.amount) * 100) / 100;
  if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  const customer = await getCustomerById(params.customerId, params.shopId);
  if (!customer) {
    throw new Error("Customer not found in this shop.");
  }

  if (params.orderId) {
    const order = await getOrderById(params.orderId, params.shopId);
    if (!order || order.customer_id !== params.customerId) {
      throw new Error("Referenced order does not belong to this customer and shop.");
    }
    if (order.cancelled_at || order.status === "draft") {
      throw new Error("Cannot record payment against a draft or cancelled order.");
    }
  }

  return db.withTransaction(async (tx) => {
    if (params.idempotencyKey) {
      const existingPay = await tx.queryOne<{ id: number }>(
        `SELECT id FROM payments WHERE customer_id = ? AND idempotency_key = ?`,
        [params.customerId, params.idempotencyKey]
      );
      if (existingPay) {
        const bal = await tx.queryOne<{ total_billed: number; total_paid: number }>(
          `
          SELECT
            COALESCE((SELECT SUM(total) FROM orders WHERE customer_id = ? AND status IN ('confirmed', 'delivered') AND cancelled_at IS NULL), 0) AS total_billed,
            COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = ?), 0) AS total_paid
          `,
          [params.customerId, params.customerId]
        );
        const currentDue =
          Math.round((Number(bal?.total_billed ?? 0) - Number(bal?.total_paid ?? 0)) * 100) / 100;
        return { paymentId: existingPay.id, dueAfter: currentDue, duplicate: true };
      }
    }

    const balBefore = await tx.queryOne<{ total_billed: number; total_paid: number }>(
      `
      SELECT
        COALESCE((SELECT SUM(total) FROM orders WHERE customer_id = ? AND status IN ('confirmed', 'delivered') AND cancelled_at IS NULL), 0) AS total_billed,
        COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = ?), 0) AS total_paid
      `,
      [params.customerId, params.customerId]
    );
    const dueBefore =
      Math.round((Number(balBefore?.total_billed ?? 0) - Number(balBefore?.total_paid ?? 0)) * 100) /
      100;

    if (!params.allowOverpayment && roundedAmount > dueBefore) {
      throw new Error(
        dueBefore <= 0
          ? "This customer currently has ₹0 outstanding due."
          : `Payment ₹${roundedAmount} exceeds outstanding balance ₹${dueBefore}.`
      );
    }

    const res = await tx.run(
      `INSERT INTO payments (customer_id, order_id, amount, note, idempotency_key) VALUES (?, ?, ?, ?, ?)`,
      [
        params.customerId,
        params.orderId ?? null,
        roundedAmount,
        params.note ?? null,
        params.idempotencyKey ?? null,
      ]
    );

    const dueAfter = Math.round((dueBefore - roundedAmount) * 100) / 100;

    if (dueAfter <= 0) {
      await tx.run(`UPDATE promises SET done = 1 WHERE customer_id = ? AND kind = 'payment'`, [
        params.customerId,
      ]);
    }

    await logAuditEvent(tx, {
      shopId: params.shopId,
      actorRole: "owner",
      actorId: params.actorId ?? null,
      action: "payment_recorded",
      entityType: "payment",
      entityId: res.lastInsertRowid,
      details: { customerId: params.customerId, amount: roundedAmount, dueBefore, dueAfter },
    });

    return { paymentId: res.lastInsertRowid, dueAfter, duplicate: false };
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
      o.id, o.customer_id, o.items_json, o.total, COALESCE(o.discount, 0) AS discount,
      o.status, o.deliver_on, o.cancelled_at, o.created_at,
      c.name AS customer_name, c.phone AS customer_phone, c.language AS customer_language
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.shop_id = ? AND o.status = 'draft' AND o.cancelled_at IS NULL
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
      o.id, o.customer_id, o.items_json, o.total, COALESCE(o.discount, 0) AS discount,
      o.status, o.deliver_on, o.cancelled_at, o.created_at,
      c.name AS customer_name, c.phone AS customer_phone
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.shop_id = ?
      AND o.status = 'confirmed'
      AND o.cancelled_at IS NULL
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

export async function getCustomerLastPayment(customerId: number): Promise<PaymentRow | null> {
  const db = await getDb();
  const row = await db.queryOne<PaymentRow>(
    `SELECT id, customer_id, order_id, amount, note, idempotency_key, created_at
     FROM payments
     WHERE customer_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [customerId]
  );
  return row ?? null;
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

  const recentPayments = await db.queryAll<PaymentRow>(
    `
    SELECT p.id, p.customer_id, p.order_id, p.amount, p.note, p.idempotency_key, p.created_at
    FROM payments p
    JOIN customers c ON c.id = p.customer_id
    WHERE c.shop_id = ?
    ORDER BY p.id DESC
    `,
    [shopId]
  );

  const lastPaymentMap = new Map<number, PaymentRow>();
  for (const pay of recentPayments) {
    if (!lastPaymentMap.has(pay.customer_id)) {
      lastPaymentMap.set(pay.customer_id, pay);
    }
  }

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
      last_payment: lastPaymentMap.get(c.id) ?? null,
    }));
}

// ---------- Geniffy Memory Refs ----------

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
  const prefix = `shop_${shopId}`;
  const fromRefs = await db.queryAll<{ space_id: string }>(
    "SELECT DISTINCT space_id FROM memory_refs WHERE shop_id = ? AND (space_id = ? OR space_id LIKE ?)",
    [shopId, prefix, `${prefix}_%`]
  );
  const fromCustomers = await db.queryAll<{ id: number }>(
    "SELECT id FROM customers WHERE shop_id = ?",
    [shopId]
  );

  const spaces = new Set<string>();
  spaces.add(prefix);
  for (const row of fromRefs) spaces.add(row.space_id);
  for (const c of fromCustomers) spaces.add(`${prefix}_cust_${c.id}`);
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

// ---------- Chat Messages ----------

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

export async function getChatHistory(
  customerId: number,
  limit = 30,
  shopId?: number
): Promise<ChatMessageRow[]> {
  const db = await getDb();
  const rows = await db.queryAll<ChatMessageRow>(
    shopId !== undefined
      ? `
        SELECT id, shop_id, customer_id, role, content, order_id, created_at
        FROM chat_messages
        WHERE customer_id = ? AND shop_id = ?
        ORDER BY id DESC
        LIMIT ?
        `
      : `
        SELECT id, shop_id, customer_id, role, content, order_id, created_at
        FROM chat_messages
        WHERE customer_id = ?
        ORDER BY id DESC
        LIMIT ?
        `,
    shopId !== undefined ? [customerId, shopId, limit] : [customerId, limit]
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

// ---------- Orders, Customer Portal & Business Intelligence ----------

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
      o.id, o.customer_id, o.items_json, o.total, COALESCE(o.discount, 0) AS discount,
      o.status, o.deliver_on, o.cancelled_at, o.created_at,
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
  customerId: number,
  shopId?: number
): Promise<(OrderRow & { items: OrderItem[] }) | null> {
  const db = await getDb();
  const row = await db.queryOne<OrderRow>(
    shopId !== undefined
      ? `
        SELECT o.id, o.customer_id, o.items_json, o.total, COALESCE(o.discount, 0) AS discount,
               o.status, o.deliver_on, o.cancelled_at, o.created_at
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        WHERE o.customer_id = ? AND c.shop_id = ? AND o.status = 'draft' AND o.cancelled_at IS NULL
        ORDER BY o.id DESC
        LIMIT 1
        `
      : `
        SELECT id, customer_id, items_json, total, COALESCE(discount, 0) AS discount,
               status, deliver_on, cancelled_at, created_at
        FROM orders
        WHERE customer_id = ? AND status = 'draft' AND cancelled_at IS NULL
        ORDER BY id DESC
        LIMIT 1
        `,
    shopId !== undefined ? [customerId, shopId] : [customerId]
  );

  if (!row) return null;
  return { ...row, items: parseOrderItems(row.items_json) };
}

export async function getCustomerPortalHistory(
  shopId: number,
  customerId: number
): Promise<{
  customer: CustomerRow;
  balance: { total_billed: number; total_paid: number; due: number };
  orders: Array<OrderRow & { items: OrderItem[] }>;
  payments: PaymentRow[];
  promises: PromiseRow[];
} | null> {
  const db = await getDb();
  const customer = await getCustomerById(customerId, shopId);
  if (!customer) return null;

  const [balance, orderRows, payments, promises] = await Promise.all([
    getCustomerDue(customerId, shopId),
    db.queryAll<OrderRow>(
      `SELECT id, customer_id, items_json, total, COALESCE(discount, 0) AS discount, status, deliver_on, cancelled_at, created_at
       FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 30`,
      [customerId]
    ),
    db.queryAll<PaymentRow>(
      `SELECT id, customer_id, order_id, amount, note, created_at
       FROM payments WHERE customer_id = ? ORDER BY id DESC LIMIT 30`,
      [customerId]
    ),
    db.queryAll<PromiseRow>(
      `SELECT id, customer_id, kind, due_date, note, done
       FROM promises WHERE customer_id = ? ORDER BY done ASC, due_date ASC`,
      [customerId]
    ),
  ]);

  return {
    customer,
    balance,
    orders: orderRows.map((o) => ({ ...o, items: parseOrderItems(o.items_json) })),
    payments,
    promises,
  };
}

export async function getLowStockItems(shopId: number): Promise<CatalogItemRow[]> {
  const items = await getCatalogItems(shopId);
  return items.filter((item) => item.stock_qty <= item.low_stock_threshold);
}

export async function getOwnerDashboardStats(
  shopId: number,
  todayISO: string
): Promise<OwnerDashboardStats> {
  const db = await getDb();
  const [allOrders, customers, deliveries, lowStockItems] = await Promise.all([
    getAllOrdersWithCustomers(shopId),
    getShopCustomersWithDues(shopId),
    getTodayDeliveries(shopId, todayISO),
    getLowStockItems(shopId),
  ]);

  let pendingCount = 0;
  let outForDeliveryCount = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;

  for (const ord of allOrders) {
    if (ord.cancelled_at) {
      cancelledCount += 1;
      continue;
    }
    if (ord.status === "draft") pendingCount += 1;
    if (ord.status === "confirmed") outForDeliveryCount += 1;
    if (ord.status === "delivered") deliveredCount += 1;
  }

  const pendingDues = customers.reduce((sum, c) => sum + (c.due > 0 ? c.due : 0), 0);
  const duesCustomerCount = customers.filter((c) => c.due > 0).length;

  const dailyRows = await db.queryAll<{ day: string; sales: number; orders: number }>(
    `
    SELECT
      date(o.created_at, '+330 minutes') AS day,
      ROUND(SUM(o.total), 2) AS sales,
      COUNT(*) AS orders
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.shop_id = ? AND o.status IN ('confirmed', 'delivered') AND o.cancelled_at IS NULL
    GROUP BY day
    `,
    [shopId]
  );

  const dailyMap = new Map<string, { sales: number; orders: number }>();
  for (const r of dailyRows) {
    if (r.day) dailyMap.set(r.day, { sales: Number(r.sales ?? 0), orders: Number(r.orders ?? 0) });
  }

  const todayBucket = dailyMap.get(todayISO);
  const todaySales = todayBucket?.sales ?? 0;
  const ordersToday = todayBucket?.orders ?? 0;

  const yestRow = await db.queryOne<{ d: string }>(`SELECT date(?, '-1 day') AS d`, [todayISO]);
  const yesterdaySales = yestRow?.d ? (dailyMap.get(yestRow.d)?.sales ?? 0) : 0;

  const payTodayRow = await db.queryOne<{ total_paid: number }>(
    `
    SELECT COALESCE(SUM(p.amount), 0) AS total_paid
    FROM payments p
    JOIN customers c ON c.id = p.customer_id
    WHERE c.shop_id = ? AND date(p.created_at, '+330 minutes') = ?
    `,
    [shopId, todayISO]
  );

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
    yesterdaySales: Math.round(yesterdaySales * 100) / 100,
    totalPaymentsToday: Math.round(Number(payTodayRow?.total_paid ?? 0) * 100) / 100,
    ordersToday,
    totalOrders: allOrders.filter((o) => !o.cancelled_at).length,
    pendingCount,
    outForDeliveryCount,
    deliveredCount,
    cancelledCount,
    pendingDues: Math.round(pendingDues * 100) / 100,
    duesCustomerCount,
    pendingDeliveries: deliveries.length,
    lowStockCount: lowStockItems.length,
    salesOverview,
  };
}

export async function getBusinessIntelligence(
  shopId: number,
  todayISO: string
): Promise<BusinessIntelligenceView> {
  const db = await getDb();
  const [stats, allOrders, customers, lowStockItems, recentPayments] = await Promise.all([
    getOwnerDashboardStats(shopId, todayISO),
    getAllOrdersWithCustomers(shopId),
    getShopCustomersWithDues(shopId),
    getLowStockItems(shopId),
    db.queryAll<PaymentRow & { customer_name: string }>(
      `
      SELECT p.id, p.customer_id, p.order_id, p.amount, p.note, p.created_at, c.name AS customer_name
      FROM payments p
      JOIN customers c ON c.id = p.customer_id
      WHERE c.shop_id = ?
      ORDER BY p.id DESC
      LIMIT 15
      `,
      [shopId]
    ),
  ]);

  const confirmedOrders = allOrders.filter((o) => o.status !== "draft" && !o.cancelled_at);
  const productMap = new Map<string, TopProductStat>();
  const customerOrderStats = new Map<number, { count: number; spent: number }>();

  for (const order of confirmedOrders) {
    const cStat = customerOrderStats.get(order.customer_id) ?? { count: 0, spent: 0 };
    cStat.count += 1;
    cStat.spent += order.total;
    customerOrderStats.set(order.customer_id, cStat);

    for (const item of order.items) {
      const key = `${item.name.toLowerCase()}__${item.unit}`;
      const existing = productMap.get(key) ?? {
        name: item.name,
        unit: item.unit,
        qtySold: 0,
        revenue: 0,
        orderCount: 0,
      };
      existing.qtySold = Math.round((existing.qtySold + item.qty) * 1000) / 1000;
      existing.revenue = Math.round((existing.revenue + Number(item.lineTotal ?? 0)) * 100) / 100;
      existing.orderCount += 1;
      productMap.set(key, existing);
    }
  }

  const topSellingProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.qtySold - a.qtySold)
    .slice(0, 6);

  const frequentCustomers: FrequentCustomerStat[] = customers
    .map((c) => {
      const cStat = customerOrderStats.get(c.id) ?? { count: 0, spent: 0 };
      return {
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        orderCount: cStat.count,
        totalSpent: Math.round(cStat.spent * 100) / 100,
        due: c.due,
      };
    })
    .filter((c) => c.orderCount > 0)
    .sort((a, b) => b.orderCount - a.orderCount || b.totalSpent - a.totalSpent)
    .slice(0, 6);

  const recentTransactions: RecentTransactionItem[] = [
    ...recentPayments.map((p) => ({
      id: `pay-${p.id}`,
      type: "payment" as const,
      customerId: p.customer_id,
      customerName: p.customer_name,
      amount: p.amount,
      detail: p.order_id ? `Payment for Order #${p.order_id}` : p.note || "Khata payment received",
      createdAt: p.created_at,
    })),
    ...confirmedOrders.slice(0, 10).map((o) => ({
      id: `ord-${o.id}`,
      type: "order" as const,
      customerId: o.customer_id,
      customerName: o.customer_name,
      amount: o.total,
      detail: `Order #${o.id} (${o.status})`,
      createdAt: o.created_at,
    })),
  ]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 10);

  return {
    stats,
    topSellingProducts,
    frequentCustomers,
    lowStockItems,
    recentTransactions,
    hasEnoughDataForTrend: confirmedOrders.length >= 3,
  };
}
