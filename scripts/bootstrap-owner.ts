import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { z } from "zod";
import { hashPassword } from "../src/lib/auth";
import {
  BootstrapAlreadyCompletedError,
  bootstrapFirstOwnerInDb,
  getDbPath,
  isOwnerBootstrapped,
} from "../src/lib/db";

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

function getArgValue(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === flag && args[i + 1]) {
      return args[i + 1];
    }
    if (args[i].startsWith(`${flag}=`)) {
      return args[i].slice(flag.length + 1);
    }
  }
  return undefined;
}

const BootstrapSchema = z.object({
  name: z.string().trim().min(2, "Owner name must be at least 2 characters.").max(80),
  email: z.string().trim().email("Enter a valid owner email.").max(120),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  shopName: z.string().trim().min(2, "Shop name must be at least 2 characters.").max(100),
  phone: z.string().trim().max(30).optional().default(""),
  address: z.string().trim().max(200).optional().default(""),
});

async function main() {
  loadLocalEnv();

  const alreadyBootstrapped = await isOwnerBootstrapped();
  if (alreadyBootstrapped) {
    throw new BootstrapAlreadyCompletedError(
      "Shop #1 already has a registered owner. CLI bootstrap is permanently disabled."
    );
  }

  let name = getArgValue("--name") ?? process.env.BOOTSTRAP_OWNER_NAME;
  let email = getArgValue("--email") ?? process.env.BOOTSTRAP_OWNER_EMAIL;
  let password = getArgValue("--password") ?? process.env.BOOTSTRAP_OWNER_PASSWORD;
  let shopName = getArgValue("--shop") ?? process.env.BOOTSTRAP_SHOP_NAME;
  const phone = getArgValue("--phone") ?? process.env.BOOTSTRAP_SHOP_PHONE ?? "";
  const address = getArgValue("--address") ?? process.env.BOOTSTRAP_SHOP_ADDRESS ?? "";

  if (!name || !email || !password || !shopName) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      console.log("\n=== Mudi-Fied Protected First-Owner Bootstrap ===");
      console.log(
        `Target DB: ${
          process.env.TURSO_DATABASE_URL?.trim() && !process.env.KHATA_DB_PATH?.trim()
            ? "Turso Production"
            : `Local SQLite (${getDbPath()})`
        }\n`
      );
      if (!name) name = await rl.question("Owner Name: ");
      if (!shopName) shopName = (await rl.question("Shop Name [Mudi-Fied Kirana]: ")) || "Mudi-Fied Kirana";
      if (!email) email = await rl.question("Owner Email: ");
      if (!password) password = await rl.question("Password (min 8 chars): ");
    } finally {
      rl.close();
    }
  }

  const parsed = BootstrapSchema.safeParse({ name, email, password, shopName, phone, address });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid bootstrap owner details.");
  }

  const passwordHash = hashPassword(parsed.data.password);
  const { owner, shop } = await bootstrapFirstOwnerInDb({
    name: parsed.data.name,
    email: parsed.data.email,
    passwordHash,
    shopName: parsed.data.shopName,
    phone: parsed.data.phone,
    address: parsed.data.address,
    method: "cli",
  });

  console.log(
    `Bootstrap complete: Owner #${owner.id} (${owner.email}) now owns Shop #${shop.id} (${shop.name}).`
  );
  console.log("First-owner bootstrap is now permanently locked.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Bootstrap failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
