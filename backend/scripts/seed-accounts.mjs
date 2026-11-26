/**
 * Creates the three accounts the application expects, plus the organization
 * and sample vehicle a customer needs in order to see a populated portal.
 *
 * Usage:
 *   cd backend
 *   npm run seed            # requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in backend/.env
 *   npm run seed -- --password "SharedPassword123!"
 *
 * The script is idempotent: existing auth users are updated (password +
 * confirmation) instead of duplicated. Passwords are printed once and are
 * never written to the repository.
 *
 * Accounts created
 *   admin      -> profiles.role = ADMIN     (full administrator)
 *   operator   -> profiles.role = ADMIN     (security operator; the schema
 *                                            only defines ADMIN/CUSTOMER today)
 *   DEMO0001   -> profiles.role = CUSTOMER  (synthetic customer, linked vehicle)
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { readFileSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error(
    "\nMissing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.\n" +
      "Put both in backend/.env (never commit that file), then run again.\n"
  );
  process.exit(1);
}

const argPassword = (() => {
  const index = process.argv.indexOf("--password");
  return index > -1 ? process.argv[index + 1] : null;
})();

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const makePassword = () =>
  argPassword ||
  `Nx${randomBytes(9).toString("base64url")}9!`;

const accounts = [
  {
    key: "admin",
    email: "admin@nexplate.internal",
    username: "admin",
    role: "ADMIN",
    displayName: "Security Admin",
    password: makePassword(),
  },
  {
    key: "operator",
    email: "operator@nexplate.internal",
    username: "operator",
    role: "ADMIN",
    displayName: "Gate Operator",
    password: makePassword(),
  },
  {
    key: "customer",
    email: "demo0001@nexplate.internal",
    username: "DEMO0001",
    role: "CUSTOMER",
    displayName: "Demo Customer",
    plateNumber: "DEMO0001",
    password: makePassword(),
  },
];

const REQUIRED_TABLES = [
  "profiles",
  "customers",
  "vehicles",
  "organizations",
  "invitations",
  "permissions",
  "detections",
  "visits",
  "alerts",
];

function printSchemaHelp(missing) {
  console.error(
    `\nThe database is reachable but these tables are missing: ${missing.join(", ")}.\n` +
      `Apply supabase/schema.sql (then the files in supabase/migrations/) in the\n` +
      `Supabase SQL editor, or with the CLI, and run this script again.\n`
  );
  try {
    const schema = readFileSync(resolve(repoRoot, "supabase/schema.sql"), "utf8");
    console.error(`schema.sql on disk: ${schema.split("\n").length} lines\n`);
  } catch {
    /* the guidance above is enough */
  }
}

async function assertSchema() {
  const missing = [];
  for (const table of REQUIRED_TABLES) {
    const { error } = await supabase.from(table).select("id", { count: "exact", head: true });
    if (error) missing.push(table);
  }
  if (missing.length) {
    printSchemaHelp(missing);
    process.exit(1);
  }
}

async function findExistingUser(email) {
  let page = 1;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    const match = (data?.users || []).find((user) => user.email?.toLowerCase() === email);
    if (match) return match;
    if (!data?.users?.length || data.users.length < 200) return null;
    page += 1;
  }
}

async function upsertAuthUser(account) {
  const existing = await findExistingUser(account.email);
  const payload = {
    email: account.email,
    password: account.password,
    email_confirm: true,
    user_metadata: {
      role: account.role,
      display_name: account.displayName,
      plate_number: account.plateNumber || null,
    },
  };

  if (existing) {
    const { data, error } = await supabase.auth.admin.updateUserById(existing.id, payload);
    if (error) throw new Error(`updateUserById(${account.email}): ${error.message}`);
    return data.user;
  }

  const { data, error } = await supabase.auth.admin.createUser(payload);
  if (error) throw new Error(`createUser(${account.email}): ${error.message}`);
  return data.user;
}

async function ensureOrganization() {
  const slug = "nexplate-hq";
  const { data: existing, error } = await supabase
    .from("organizations")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`organizations lookup: ${error.message}`);
  if (existing) return existing.id;

  const { data, error: insertError } = await supabase
    .from("organizations")
    .insert({ name: "NexPlate Headquarters", slug })
    .select("id")
    .single();
  if (insertError) throw new Error(`organizations insert: ${insertError.message}`);
  return data.id;
}

async function upsertProfile(user, account) {
  const { error } = await supabase.from("profiles").upsert(
    {
      id: user.id,
      role: account.role,
      display_name: account.displayName,
      plate_number: account.plateNumber || null,
    },
    { onConflict: "id" }
  );
  if (error) throw new Error(`profiles upsert (${account.email}): ${error.message}`);
}

async function upsertCustomer(user, account, organizationId) {
  const { error } = await supabase.from("customers").upsert(
    {
      id: user.id,
      customer_code: "CUST-00001",
      display_name: account.displayName,
      email: account.email,
      phone: "",
      house_no: "DEMO-01",
      organization_id: organizationId,
    },
    { onConflict: "id" }
  );
  if (error) throw new Error(`customers upsert (${account.email}): ${error.message}`);
}

async function upsertVehicle(user, account, organizationId) {
  const { error } = await supabase.from("vehicles").upsert(
    {
      plate_number: account.plateNumber,
      normalized_plate: account.plateNumber,
      vehicle_type: "Sedan",
      make: "Hyundai",
      model: "Creta",
      color: "White",
      owner_name: account.displayName,
      owner_phone: "",
      owner_email: account.email,
      purpose: "Resident",
      access_type: "Permanent",
      status: "AUTHORIZED",
      customer_id: user.id,
      house_no: "DEMO-01",
      customer_code: "CUST-00001",
      organization_id: organizationId,
    },
    { onConflict: "plate_number" }
  );
  if (error) throw new Error(`vehicles upsert (${account.plateNumber}): ${error.message}`);
}

async function main() {
  console.log(`\nNexPlate account seed → ${SUPABASE_URL}`);
  await assertSchema();
  const organizationId = await ensureOrganization();
  console.log(`organization: ${organizationId}`);

  const results = [];
  for (const account of accounts) {
    const user = await upsertAuthUser(account);
    await upsertProfile(user, account);
    if (account.role === "CUSTOMER") {
      await upsertCustomer(user, account, organizationId);
      await upsertVehicle(user, account, organizationId);
    }
    results.push({ ...account, id: user.id });
    console.log(`  ✓ ${account.role.padEnd(8)} ${account.email}`);
  }

  console.log("\nSign in with these credentials (shown once):\n");
  for (const account of results) {
    console.log(
      `  ${account.role === "CUSTOMER" ? "Customer portal" : "Admin console"}  ` +
        `username: ${account.username}  password: ${account.password}`
    );
  }
  console.log(
    "\nCustomer login uses the synthetic demo ID (DEMO0001), not the email." +
      "\nAdmin login uses the username (admin / operator).\n"
  );
}

main().catch((error) => {
  console.error(`\nSeed failed: ${error.message}\n`);
  process.exit(1);
});
