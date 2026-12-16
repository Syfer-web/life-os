import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.VERIFY_BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;

const EMAIL = `restore-cap-${randomBytes(4).toString("hex")}@example.com`;
const PW = `r-${randomBytes(12).toString("hex")}`;

const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: PW, email_confirm: true }),
});
const created = await createRes.json();
if (!created.id) { console.log("could not create account", JSON.stringify(created).slice(0, 300)); process.exit(1); }
const USER_ID = created.id;

const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PW);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });

// An empty backup is enough: the cap must bite before the work is attempted.
const statuses = [];
for (let i = 1; i <= 7; i++) {
  const status = await page.evaluate(async () => {
    const r = await fetch("/api/restore", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tables: {} }),
    });
    return r.status;
  });
  statuses.push(status);
}
const lastBody = await page.evaluate(async () => {
  const r = await fetch("/api/restore", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tables: {} }),
  });
  return { status: r.status, body: await r.text() };
});

await browser.close();
await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${USER_ID}`, {
  method: "DELETE",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
});

console.log("statuses:", statuses.join(", "));
console.log("final:", lastBody.status, lastBody.body.slice(0, 300));

const firstFiveOk = statuses.slice(0, 5).every((s) => s !== 429);
const restCapped = statuses.slice(5).every((s) => s === 429);
console.log(`\nfirst 5 not capped: ${firstFiveOk}`);
console.log(`calls 6+ capped with 429: ${restCapped}`);
process.exit(firstFiveOk && restCapped ? 0 : 1);
