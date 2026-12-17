import { chromium, devices } from "playwright";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.VERIFY_BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;

const EMAIL = `food-m-${randomBytes(4).toString("hex")}@example.com`;
const PW = `f-${randomBytes(12).toString("hex")}`;

const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: PW, email_confirm: true }),
});
const created = await createRes.json();
if (!created.id) { console.log("could not create account"); process.exit(1); }
const USER_ID = created.id;

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices["iPhone 13"] });
const page = await context.newPage();

try {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PW);
  await page.click('button[type="submit"]');
  let signedIn = false;
  for (let i = 0; i < 4 && !signedIn; i++) {
    try { await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 12000 }); signedIn = true; }
    catch { await page.waitForTimeout(800); await page.click('button[type="submit"]').catch(() => {}); }
  }
  check("sign in on mobile", signedIn);
  if (!signedIn) throw new Error("login failed");

  await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
  const prompt = page.locator("#ai_food_note");
  await prompt.scrollIntoViewIfNeeded();
  check("prompt is visible on mobile", await prompt.isVisible());

  const measure = async (label) => {
    const m = await page.evaluate(() => {
      const client = document.documentElement.clientWidth;
      const hits = Array.from(document.querySelectorAll("*"))
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.right > client + 1);
      const offenders = hits.map(({ el, r }) => ({
        tag: el.tagName,
        cls: (el.className || "").toString().slice(0, 60),
        right: Math.round(r.right),
        w: Math.round(r.width),
        text: (el.textContent || "").trim().slice(0, 30),
      }));
      // Which content refuses to shrink? A leaf whose scrollWidth is wider
      // than its own box is the one forcing the grid track out.
      const wide = Array.from(document.querySelectorAll("#ai_food_prompt, .grid.gap-4 *"))
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
        .map((el) => ({
          tag: el.tagName,
          cls: (el.className || "").toString().slice(0, 50),
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
          text: (el.textContent || "").trim().slice(0, 40),
        }))
        .slice(0, 8);
      return {
        scroll: document.documentElement.scrollWidth,
        client,
        innerWidth: window.innerWidth,
        bodyClientW: document.body.clientWidth,
        offenders: offenders.slice(0, 2),
        wide,
      };
    });
    check(`no horizontal overflow (${label})`, m.scroll <= m.client + 1, JSON.stringify(m));
  };

  await measure("empty prompt");

  await prompt.fill(
    "A really quite unusually long descriptive name for a cheese pasta with chicken thigh and vegetables from the canteen, plus a glass of milk",
  );
  const apiAnswer = page.waitForResponse(
    (r) => r.url().includes("/api/ai/food"),
    { timeout: 240000 },
  );
  await page.getByRole("button", { name: "Work out the entries" }).click();
  const response = await apiAnswer;
  const body = await response.json().catch(() => ({}));
  console.log(`   food route: ${response.status()} in ${Math.round(response.request().timing().responseEnd - response.request().timing().requestStart)}ms`);
  if (response.status() !== 200) {
    console.log(`   route error: ${JSON.stringify(body).slice(0, 300)}`);
  }
  const alertText = await page.locator('#ai_food_prompt [role="alert"]').first().textContent().catch(() => null);
  if (alertText) console.log(`   alert shown: ${alertText.trim()}`);
  await page
    .locator('#ai_food_prompt button[aria-expanded]')
    .first()
    .waitFor({ timeout: 30000 })
    .catch(() => {});
  check("proposal renders on mobile", (await page.locator('#ai_food_prompt button[aria-expanded]').count()) > 0);

  await measure("with proposal");

  // Every control must be reachable and big enough to tap.
  const small = await page.evaluate(() => {
    const scope = document.querySelector("#ai_food_prompt") ?? document.body;
    return Array.from(scope.querySelectorAll("button, input, select, textarea"))
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => ({
        tag: el.tagName,
        label: (el.textContent || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").slice(0, 30),
        h: Math.round(el.getBoundingClientRect().height),
        w: Math.round(el.getBoundingClientRect().width),
      }))
      .filter((x) => x.h < 30 || x.w < 30);
  });
  check("controls are big enough to tap", small.length === 0, JSON.stringify(small.slice(0, 6)));

  await page.locator("#ai_food_note").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/tmp/food-mobile-prompt.png", fullPage: false });
  await page.locator('#ai_food_prompt button[aria-expanded]').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/tmp/food-mobile-proposal.png", fullPage: false });
  console.log("   screenshots: /tmp/food-mobile-prompt.png /tmp/food-mobile-proposal.png");
} catch (err) {
  console.log("HARNESS ERROR:", err.message);
  check("harness ran to the end", false, err.message);
} finally {
  await browser.close();
  await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${USER_ID}`, {
    method: "DELETE",
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  });
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
process.exit(failed.length ? 1 : 0);
