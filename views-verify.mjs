import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.VERIFY_BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;

const EMAIL = `views-verify-${randomBytes(4).toString("hex")}@example.com`;
const PW = `v-${randomBytes(12).toString("hex")}`;

const results = [];
let failed = 0;
function check(name, ok, detail = "") {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
}
function report(crash) {
  console.log(results.join("\n"));
  if (crash) console.log(`\nCRASHED: ${crash}`);
  console.log(`\n${results.length - failed}/${results.length} passed`);
}
process.on("uncaughtException", (e) => { report(e.message); process.exit(1); });
process.on("unhandledRejection", (e) => { report(e?.message ?? String(e)); process.exit(1); });

// ---- create a throwaway account -------------------------------------------
const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: PW, email_confirm: true }),
});
const created = await createRes.json();
if (!created.id) { console.log("could not create account", JSON.stringify(created).slice(0, 300)); process.exit(1); }
const USER_ID = created.id;
writeFileSync("/tmp/lifeos-views-pw.txt", PW);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

// ---- sign in ---------------------------------------------------------------
await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PW);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
check("signed in", true, page.url());

// ---- seed a little data so the new tables have something to show -----------
const seed = [
  ["step_entries", { user_id: USER_ID, logged_on: "2026-12-15", steps: 8420, walk_minutes: 65, distance_km: 6.1, note: "long walk" }],
  ["water_entries", { user_id: USER_ID, logged_on: "2026-12-15", amount_ml: 500 }],
  ["water_entries", { user_id: USER_ID, logged_on: "2026-12-15", amount_ml: 750 }],
  ["daily_tasks", { user_id: USER_ID, task_date: "2026-12-15", title: "Order repeat prescription", time_block: "Morning", done: false }],
];
for (const [table, row] of seed) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: "POST",
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
    body: JSON.stringify(row),
  });
  if (!r.ok) console.log(`seed ${table} failed:`, (await r.text()).slice(0, 200));
}

// ---- /fitness must now list steps, water, food diary and the food table ----
await page.goto(`${BASE}/fitness`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("h2", { timeout: 20000 });
const headings = await page.locator("section h2").allTextContents();
const want = ["Steps", "Water", "Food diary", "Food reference"];
for (const w of want) check(`/fitness lists "${w}"`, headings.includes(w), headings.join(", "));

// A section that failed to load says so rather than showing nothing.
const loadFailures = await page.locator('text=This table could not be read').count();
check("no table failed to load", loadFailures === 0, `${loadFailures} failures`);

// Steps row must show the seeded figure.
const stepsSection = page.locator("section").filter({ has: page.locator('h2:text-is("Steps")') }).first();
const stepsText = await stepsSection.textContent();
check("steps row shows 8420", /8[,.]?420/.test(stepsText || ""), (stepsText || "").slice(0, 100));

// Water: two rows seeded, both must appear.
const waterSection = page.locator("section").filter({ has: page.locator('h2:text-is("Water")') }).first();
const waterRows = await waterSection.locator("tbody tr").count();
check("both water entries shown", waterRows === 2, `${waterRows} rows`);

// The food diary must now have an add form, not be read-only.
const foodSection = page.locator("section").filter({ has: page.locator('h2:text-is("Food diary")') }).first();
const foodSummary = await foodSection.locator("details summary").count();
check("food diary has an add form", foodSummary === 1);

// The shared food table must render and must offer no Remove control.
const refSection = page.locator("section").filter({ has: page.locator('h2:text-is("Food reference")') }).first();
const refRows = await refSection.locator("tbody tr").count();
check("food reference lists foods", refRows > 50, `${refRows} rows`);
const refRemove = await refSection.locator('button:has-text("Remove")').count();
check("food reference offers no Remove", refRemove === 0, `${refRemove} buttons`);
const refEdit = await refSection.locator('button:has-text("Edit")').count();
check("food reference offers no Edit", refEdit === 0, `${refEdit} buttons`);

// ---- /home must list daily tasks ------------------------------------------
await page.goto(`${BASE}/home`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("h2", { timeout: 20000 });
const homeHeadings = await page.locator("section h2").allTextContents();
check('/home lists "Daily tasks"', homeHeadings.includes("Daily tasks"), homeHeadings.join(", "));
const taskSection = page.locator("section").filter({ has: page.locator('h2:text-is("Daily tasks")') }).first();
const taskText = await taskSection.textContent();
check("task row shows the title", /Order repeat prescription/.test(taskText || ""), (taskText || "").slice(0, 100));

// ---- write through the new forms -------------------------------------------
await page.goto(`${BASE}/fitness`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("h2", { timeout: 20000 });

const stepsAdd = page.locator("section").filter({ has: page.locator('h2:text-is("Steps")') }).first();
await stepsAdd.locator("details summary").click();
await stepsAdd.locator('input[name="logged_on"]').fill("2026-12-16");
await stepsAdd.locator('input[name="steps"]').fill("9123");
await stepsAdd.locator('button[type="submit"]:has-text("Add steps")').click();
await page.waitForSelector('p[role="status"]:has-text("Saved")', { timeout: 30000 });
await page.waitForTimeout(1200);
const stepsAfter = await page.locator("section").filter({ has: page.locator('h2:text-is("Steps")') }).first().textContent();
check("step entry saved through the form", /9[,.]?123/.test(stepsAfter || ""), (stepsAfter || "").slice(0, 120));

// A required field left empty must be refused with a plain message.
const waterAdd = page.locator("section").filter({ has: page.locator('h2:text-is("Water")') }).first();
await waterAdd.locator("details summary").click();
await waterAdd.locator('input[name="logged_on"]').fill("2026-12-16");
await waterAdd.locator('button[type="submit"]:has-text("Add water")').click();
await page.waitForTimeout(1500);
const waterAlert = await waterAdd.locator('p[role="alert"]').count();
check("empty water amount is refused", waterAlert > 0, `${waterAlert} alerts`);

// ---- no console errors -----------------------------------------------------
check("no console errors", consoleErrors.length === 0, consoleErrors.slice(0, 2).join(" | "));

await browser.close();

// ---- clean up --------------------------------------------------------------
await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${USER_ID}`, {
  method: "DELETE",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
});

report();
process.exit(failed > 0 ? 1 : 0);
