import fs from "node:fs";
import path from "node:path";
import { getTodayIST } from "../src/lib/date";
import { getDb, getDbPath } from "../src/lib/db";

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

async function seed() {
  loadLocalEnv();
  const args = new Set(process.argv.slice(2));
  const shouldReset = args.has("--reset");
  const forceRemote = args.has("--force");

  const db = await getDb();
  const today = getTodayIST();
  const targetLabel = db.mode === "turso" ? "Turso remote database" : `SQLite (${getDbPath()})`;

  if (shouldReset && db.mode === "turso" && !forceRemote) {
    throw new Error(
      "Refusing --reset on Turso production database without --force to protect live data."
    );
  }

  const existing = await db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM customers");
  if (!shouldReset && (existing?.cnt ?? 0) > 0) {
    console.log(
      `Database (${targetLabel}) already has ${existing?.cnt} customers. Skipping seed to preserve existing data (pass --reset to overwrite).`
    );
    return;
  }

  console.log(`Seeding ${targetLabel} (today IST: ${today})...`);

  await db.withTransaction(async (tx) => {
    if (shouldReset) {
      await tx.run("DELETE FROM chat_messages");
      await tx.run("DELETE FROM memory_refs");
      await tx.run("DELETE FROM promises");
      await tx.run("DELETE FROM payments");
      await tx.run("DELETE FROM orders");
      await tx.run("DELETE FROM catalog_items");
      await tx.run("DELETE FROM customers");
    }

    // 4 fake customers (fake names, fake numbers) for Shop 1
    await tx.run(
      `INSERT INTO customers (shop_id, name, phone, language) VALUES (?, ?, ?, ?)`,
      [1, "Rina", "+91 90000 00001", "en"]
    );
    const bikramRes = await tx.run(
      `INSERT INTO customers (shop_id, name, phone, language) VALUES (?, ?, ?, ?)`,
      [1, "Bikram", "+91 90000 00002", "bn"]
    );
    const farhanaRes = await tx.run(
      `INSERT INTO customers (shop_id, name, phone, language) VALUES (?, ?, ?, ?)`,
      [1, "Farhana", "+91 90000 00003", "hinglish"]
    );
    const soumenRes = await tx.run(
      `INSERT INTO customers (shop_id, name, phone, language) VALUES (?, ?, ?, ?)`,
      [1, "Soumen", "+91 90000 00004", "bn"]
    );

    const bikramId = bikramRes.lastInsertRowid;
    const farhanaId = farhanaRes.lastInsertRowid;
    const soumenId = soumenRes.lastInsertRowid;

    // Fake test catalog prices
    const catalogSeed: Array<[string, string[], string, number]> = [
      ["Atta", ["atta", "aata", "wheat flour", "flour", "আটা"], "kg", 170],
      ["Sugar", ["sugar", "chini", "চিনি"], "kg", 50],
      ["Gobindobhog Rice", ["rice", "chawal", "chal", "চাল"], "kg", 90],
      ["Masoor Dal", ["dal", "masoor dal", "musur dal", "ডাল"], "kg", 130],
      ["Mustard Oil", ["mustard oil", "sarson tel", "sorser tel", "সরষের তেল", "oil"], "L", 180],
      ["Darjeeling Tea", ["tea", "cha", "chai", "চা"], "kg", 400],
    ];

    for (const [name, aliases, unit, price] of catalogSeed) {
      await tx.run(
        `INSERT INTO catalog_items (shop_id, name, aliases_json, unit, price_per_unit) VALUES (?, ?, ?, ?, ?)`,
        [1, name, JSON.stringify(aliases), unit, price]
      );
    }

    const bikramOrderRes = await tx.run(
      `INSERT INTO orders (customer_id, items_json, total, status, deliver_on) VALUES (?, ?, ?, ?, ?)`,
      [
        bikramId,
        JSON.stringify([
          { name: "Gobindobhog Rice", qty: 2, unit: "kg", unitPrice: 90, lineTotal: 180 },
          { name: "Mustard Oil", qty: 1, unit: "L", unitPrice: 180, lineTotal: 180 },
        ]),
        360,
        "confirmed",
        today,
      ]
    );
    await tx.run(`INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`, [
      bikramId,
      bikramOrderRes.lastInsertRowid,
      160,
    ]);

    const farhanaOrderRes = await tx.run(
      `INSERT INTO orders (customer_id, items_json, total, status, deliver_on) VALUES (?, ?, ?, ?, ?)`,
      [
        farhanaId,
        JSON.stringify([
          { name: "Masoor Dal", qty: 2, unit: "kg", unitPrice: 130, lineTotal: 260 },
          { name: "Sugar", qty: 2, unit: "kg", unitPrice: 50, lineTotal: 100 },
        ]),
        360,
        "delivered",
        today,
      ]
    );
    await tx.run(`INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`, [
      farhanaId,
      farhanaOrderRes.lastInsertRowid,
      100,
    ]);
    await tx.run(
      `INSERT INTO promises (customer_id, kind, due_date, note, done) VALUES (?, 'payment', ?, ?, 0)`,
      [farhanaId, today, "Promised ₹260 UPI by evening"]
    );

    const soumenOrderRes = await tx.run(
      `INSERT INTO orders (customer_id, items_json, total, status, deliver_on) VALUES (?, ?, ?, ?, ?)`,
      [
        soumenId,
        JSON.stringify([
          { name: "Darjeeling Tea", qty: 0.5, unit: "kg", unitPrice: 400, lineTotal: 200 },
        ]),
        200,
        "delivered",
        today,
      ]
    );
    await tx.run(`INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`, [
      soumenId,
      soumenOrderRes.lastInsertRowid,
      200,
    ]);
  });

  console.log(
    "Seed complete: 1 shop, 4 fake customers (Rina, Bikram, Farhana, Soumen), 6 fake catalog items."
  );
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
