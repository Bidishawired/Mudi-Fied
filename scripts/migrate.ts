import fs from "node:fs";
import path from "node:path";
import { ensureSchema, getDb, getDbPath } from "../src/lib/db";

function loadLocalEnv() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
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

async function syncLocalDataToTurso() {
  const localPath = getDbPath();
  if (!fs.existsSync(localPath)) {
    console.log(`No local SQLite file found at ${localPath}; skipping data sync.`);
    return;
  }

  const db = await getDb();
  if (db.mode !== "turso") {
    console.log("TURSO_DATABASE_URL is not set; skipping remote sync.");
    return;
  }

  const { default: Database } = await import("better-sqlite3");
  const local = new Database(localPath, { readonly: true });

  try {
    const tables = [
      {
        name: "customers",
        cols: ["id", "shop_id", "name", "phone", "language"],
      },
      {
        name: "catalog_items",
        cols: ["id", "shop_id", "name", "aliases_json", "unit", "price_per_unit"],
      },
      {
        name: "orders",
        cols: ["id", "customer_id", "items_json", "total", "status", "deliver_on", "created_at"],
      },
      {
        name: "payments",
        cols: ["id", "customer_id", "order_id", "amount", "created_at"],
      },
      {
        name: "promises",
        cols: ["id", "customer_id", "kind", "due_date", "note", "done"],
      },
      {
        name: "memory_refs",
        cols: [
          "id",
          "shop_id",
          "customer_id",
          "space_id",
          "source_id",
          "memory_id",
          "kind",
          "summary_text",
          "created_at",
          "updated_at",
        ],
      },
      {
        name: "chat_messages",
        cols: ["id", "shop_id", "customer_id", "role", "content", "order_id", "created_at"],
      },
    ];

    await db.withTransaction(async (tx) => {
      for (const table of tables) {
        const rows = local.prepare(`SELECT ${table.cols.join(", ")} FROM ${table.name}`).all() as Array<
          Record<string, string | number | null>
        >;
        if (rows.length === 0) continue;

        const placeholders = table.cols.map(() => "?").join(", ");
        const sql = `INSERT OR IGNORE INTO ${table.name} (${table.cols.join(
          ", "
        )}) VALUES (${placeholders})`;

        for (const row of rows) {
          const args = table.cols.map((c) => row[c] ?? null);
          await tx.run(sql, args);
        }
        console.log(`Synced ${rows.length} rows (INSERT OR IGNORE) into ${table.name}.`);
      }
    });
  } finally {
    local.close();
  }
}

async function main() {
  loadLocalEnv();
  const syncLocal = process.argv.includes("--sync-local");
  const result = await ensureSchema();
  console.log(
    `Migration complete (mode=${result.mode}, newlyApplied=${
      result.appliedMigrations.length > 0 ? result.appliedMigrations.join(", ") : "none (up to date)"
    }).`
  );

  if (syncLocal) {
    await syncLocalDataToTurso();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Migration failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
