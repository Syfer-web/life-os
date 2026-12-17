import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.VERIFY_BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;

const EMAIL = `pw-change-${randomBytes(4).toString("hex")}@example.com`;
const OLD = `old-${randomBytes(10).toString("hex")}`;
const NEW = `new-${randomBytes(10).toString("hex")}`;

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

const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: OLD, email_confirm: true }),
});
const created = await createRes.json();
if (!created.id) { console.log("could not create account", JSON.stringify(created).slice(0, 300)); process.exit(1); }
const USER_ID = created.id;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

async function signIn(password) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
}

await signIn(OLD);
check("signed in with the original password", true, page.url());

await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await page.waitForSelector('button:has-text("Change password")', { timeout: 20000 });
check("Settings offers Change password", true);

// Scoped to the form so the trigger button and the submit button do not clash.
const form = page.locator("form").filter({ has: page.locator('input[autocomplete="current-password"]') }).first();

// The button only opens the form once the page has hydrated, so wait for that
// before the first click and try again if the form has not appeared.
const trigger = page.locator("button").filter({ hasText: /^\s*Change password\s*$/ }).first();
await page.waitForFunction(() => !!document.querySelector('input[autocomplete="current-password"], button'), null, { timeout: 20000 });
for (let attempt = 1; attempt <= 3; attempt++) {
  await trigger.click();
  if (await form.locator('input[autocomplete="current-password"]').count()) break;
  await page.waitForTimeout(1500);
}
const cur = form.locator('input[autocomplete="current-password"]');
const nw = form.locator('input[autocomplete="new-password"]').first();
const cf = form.locator('input[autocomplete="new-password"]').nth(1);
const submit = form.locator('button[type="submit"]');

async function attempt(current, next, confirm) {
  await cur.fill(current);
  await nw.fill(next);
  await cf.fill(confirm);
  await submit.click();
  await page.waitForTimeout(1800);
  const alert = await form.locator('p[role="alert"]').first().textContent().catch(() => null);
  return alert;
}

let msg = await attempt("wrong-password", NEW, NEW);
check("wrong current password is refused", /not your current password/i.test(msg || ""), msg || "no alert");

msg = await attempt(OLD, "short", "short");
check("too-short password is refused", /at least 8 characters/i.test(msg || ""), msg || "no alert");

msg = await attempt(OLD, NEW, `${NEW}-different`);
check("mismatched confirmation is refused", /do not match/i.test(msg || ""), msg || "no alert");

msg = await attempt(OLD, OLD, OLD);
check("unchanged password is refused", /same as the current one/i.test(msg || ""), msg || "no alert");

// None of the rejections may have changed anything.
const oldStillWorks = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: creds.anon_key, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: OLD }),
});
check("original password still works after rejections", oldStillWorks.ok, `HTTP ${oldStillWorks.status}`);

msg = await attempt(OLD, NEW, NEW);
const okMsg = await page.locator('p[role="status"]:has-text("password has been changed")').count();
check("valid change succeeds", okMsg === 1, msg || "no error shown");

await browser.close();

// The new password must work and the old one must not.
const newRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: creds.anon_key, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: NEW }),
});
check("new password signs in", newRes.ok, `HTTP ${newRes.status}`);

const oldRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: creds.anon_key, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: OLD }),
});
check("old password no longer signs in", !oldRes.ok, `HTTP ${oldRes.status}`);

await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${USER_ID}`, {
  method: "DELETE",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
});

// The wrong-current-password check deliberately provokes a 400 from Supabase,
// so that one response is expected and must not count as a defect.
const realErrors = consoleErrors.filter((e) => !/status of 400/.test(e));
check("no unexpected console errors", realErrors.length === 0, realErrors.slice(0, 2).join(" | "));

report();
process.exit(failed > 0 ? 1 : 0);
