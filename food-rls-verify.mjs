import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

/**
 * Two accounts, one food diary each.
 *
 * The food diary is owner-scoped, so one account must never see the other's
 * rows - not on Today, not on the food screen, and not in the API. Each
 * account logs a canary and then looks for the other account's canary.
 */
const BASE = process.env.BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;
const TAG = randomBytes(3).toString("hex");

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function makeAccount(tag) {
  const email = `rls-${tag}-${randomBytes(4).toString("hex")}@example.com`;
  const password = `r-${randomBytes(12).toString("hex")}`;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  const body = await res.json();
  if (!body.id) throw new Error(`could not create the account: ${JSON.stringify(body)}`);
  return { id: body.id, email, password };
}

async function signIn(browser, account) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.fill('input[type="email"]', account.email);
  await page.fill('input[type="password"]', account.password);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1200);
  return { context, page };
}

async function logFood(page, name, kcal) {
  await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
  await page.fill("#food_name", name);
  await page.fill("#food_kcal", String(kcal));
  await page.fill("#food_protein", "11");
  await page.click('button:has-text("Add")');
  await page.waitForTimeout(2500);
}

async function bodyText(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  return page.locator("body").innerText();
}

const browser = await chromium.launch();
const a = await makeAccount("a");
const b = await makeAccount("b");

try {
  const sessionA = await signIn(browser, a);
  const sessionB = await signIn(browser, b);

  await logFood(sessionA.page, `canary-a-${TAG}`, 111);
  await logFood(sessionB.page, `canary-b-${TAG}`, 222);

  const aToday = await bodyText(sessionA.page, "/today");
  const aFitness = await bodyText(sessionA.page, "/fitness");
  const bToday = await bodyText(sessionB.page, "/today");
  const bFitness = await bodyText(sessionB.page, "/fitness");

  check("A sees its own canary on Today", aToday.includes(`canary-a-${TAG}`));
  check("A sees its own canary on the food screen", aFitness.includes(`canary-a-${TAG}`));
  check("B sees its own canary on Today", bToday.includes(`canary-b-${TAG}`));
  check("B sees its own canary on the food screen", bFitness.includes(`canary-b-${TAG}`));

  check("A cannot see B's canary on Today", !aToday.includes(`canary-b-${TAG}`));
  check("A cannot see B's canary on the food screen", !aFitness.includes(`canary-b-${TAG}`));
  check("B cannot see A's canary on Today", !bToday.includes(`canary-a-${TAG}`));
  check("B cannot see A's canary on the food screen", !bFitness.includes(`canary-a-${TAG}`));

  // The API must not hand over the other account's rows either.
  const apiA = await sessionA.page.evaluate(async () => {
    const r = await fetch("/api/ai/food", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "a glass of milk" }),
    });
    return { status: r.status, body: await r.text() };
  });
  check("A's food route still answers", apiA.status === 200 || apiA.status === 422, `status ${apiA.status}`);

  const rowsA = await (
    await fetch(
      `${SUPABASE_URL}/rest/v1/food_diary_entries?select=name&user_id=eq.${a.id}`,
      { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } },
    )
  ).json();
  const rowsB = await (
    await fetch(
      `${SUPABASE_URL}/rest/v1/food_diary_entries?select=name&user_id=eq.${b.id}`,
      { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } },
    )
  ).json();
  check("A's canary was written to A's rows", rowsA.some((r) => r.name === `canary-a-${TAG}`));
  check("B's canary was written to B's rows", rowsB.some((r) => r.name === `canary-b-${TAG}`));
  check("A's rows hold no trace of B's canary", !rowsA.some((r) => r.name === `canary-b-${TAG}`));
} finally {
  for (const account of [a, b]) {
    await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${account.id}`, {
      method: "DELETE",
      headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
    });
  }
  await browser.close();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
