import { getTodayIST } from "../src/lib/date";
import { getDb, getDbPath } from "../src/lib/db";

function seed() {
  const db = getDb();
  const today = getTodayIST();

  console.log(`Seeding SQLite database at ${getDbPath()} (today IST: ${today})...`);

  const tx = db.transaction(() => {
    db.exec(`
      DELETE FROM chat_messages;
      DELETE FROM memory_refs;
      DELETE FROM promises;
      DELETE FROM payments;
      DELETE FROM orders;
      DELETE FROM catalog_items;
      DELETE FROM customers;
      DELETE FROM sqlite_sequence;
    `);

    const insertCustomer = db.prepare(
      `INSERT INTO customers (shop_id, name, phone, language) VALUES (?, ?, ?, ?)`
    );

    // 4 fake customers (fake names, fake numbers) for Shop 1
    // Customer #1: Rina (clean slate for the 4-step SAVE -> RETURN -> RETRIEVE -> CONTINUE demo)
    insertCustomer.run(1, "Rina", "+91 90000 00001", "en");
    // Customer #2: Bikram (Bangla speaker with an open delivery & partial due)
    const bikramId = Number(
      insertCustomer.run(1, "Bikram", "+91 90000 00002", "bn").lastInsertRowid
    );
    // Customer #3: Farhana (Hinglish speaker with due + payment promise due today)
    const farhanaId = Number(
      insertCustomer.run(1, "Farhana", "+91 90000 00003", "hinglish").lastInsertRowid
    );
    // Customer #4: Soumen (settled customer, zero due)
    const soumenId = Number(
      insertCustomer.run(1, "Soumen", "+91 90000 00004", "bn").lastInsertRowid
    );

    // Fake test catalog prices (used by SQL/server code only; LLM never computes money)
    // Note: 5 kg Atta (5 * ₹170 = ₹850) + 1 kg Sugar (1 * ₹50 = ₹50) = ₹900 total (half = ₹450 due)
    const insertCatalog = db.prepare(
      `INSERT INTO catalog_items (shop_id, name, aliases_json, unit, price_per_unit) VALUES (?, ?, ?, ?, ?)`
    );
    insertCatalog.run(1, "Atta", JSON.stringify(["atta", "aata", "wheat flour", "flour", "আটা"]), "kg", 170);
    insertCatalog.run(1, "Sugar", JSON.stringify(["sugar", "chini", "চিনি"]), "kg", 50);
    insertCatalog.run(1, "Gobindobhog Rice", JSON.stringify(["rice", "chawal", "chal", "চাল"]), "kg", 90);
    insertCatalog.run(1, "Masoor Dal", JSON.stringify(["dal", "masoor dal", "musur dal", "ডাল"]), "kg", 130);
    insertCatalog.run(1, "Mustard Oil", JSON.stringify(["mustard oil", "sarson tel", "sorser tel", "সরষের তেল", "oil"]), "L", 180);
    insertCatalog.run(1, "Darjeeling Tea", JSON.stringify(["tea", "cha", "chai", "চা"]), "kg", 400);

    // Sample existing orders/payments/promises for Bikram, Farhana, and Soumen
    const insertOrder = db.prepare(
      `INSERT INTO orders (customer_id, items_json, total, status, deliver_on) VALUES (?, ?, ?, ?, ?)`
    );
    const insertPayment = db.prepare(
      `INSERT INTO payments (customer_id, order_id, amount) VALUES (?, ?, ?)`
    );
    const insertPromise = db.prepare(
      `INSERT INTO promises (customer_id, kind, due_date, note, done) VALUES (?, ?, ?, ?, 0)`
    );

    const bikramOrderId = Number(
      insertOrder.run(
        bikramId,
        JSON.stringify([
          { name: "Gobindobhog Rice", qty: 2, unit: "kg", unitPrice: 90, lineTotal: 180 },
          { name: "Mustard Oil", qty: 1, unit: "L", unitPrice: 180, lineTotal: 180 },
        ]),
        360,
        "confirmed",
        today
      ).lastInsertRowid
    );
    insertPayment.run(bikramId, bikramOrderId, 160);

    const farhanaOrderId = Number(
      insertOrder.run(
        farhanaId,
        JSON.stringify([
          { name: "Masoor Dal", qty: 2, unit: "kg", unitPrice: 130, lineTotal: 260 },
          { name: "Sugar", qty: 2, unit: "kg", unitPrice: 50, lineTotal: 100 },
        ]),
        360,
        "delivered",
        today
      ).lastInsertRowid
    );
    insertPayment.run(farhanaId, farhanaOrderId, 100);
    insertPromise.run(farhanaId, "payment", today, "Promised ₹260 UPI by evening");

    const soumenOrderId = Number(
      insertOrder.run(
        soumenId,
        JSON.stringify([{ name: "Darjeeling Tea", qty: 0.5, unit: "kg", unitPrice: 400, lineTotal: 200 }]),
        200,
        "delivered",
        today
      ).lastInsertRowid
    );
    insertPayment.run(soumenId, soumenOrderId, 200);
  });

  tx();
  console.log("Seed complete: 1 shop, 4 fake customers (Rina, Bikram, Farhana, Soumen), 6 fake catalog items.");
}

seed();
