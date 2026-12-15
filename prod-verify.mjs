import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = "https://life-os-pi-mauve.vercel.app";
const EMAIL = readFileSync("/tmp/lifeos-prod-email.txt", "utf8").trim();
const PW = readFileSync("/tmp/lifeos-prod-pw.txt", "utf8").trim();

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

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();

const leaks = [];
page.on("response", async (r) => {
  if (!r.url().includes("/api/ai/")) return;
  try {
    const t = await r.text();
    if (/sk-[A-Za-z0-9]{20,}/.test(t)) leaks.push(r.url());
  } catch {}
});

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PW);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45000 });
check("signed in to production", true);

// The key is now on Vercel, so a parse must succeed rather than say
// "not configured on this server".
await page.goto(`${BASE}/fitness`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("details summary", { timeout: 30000 });
await page.locator("details summary").first().click();
await page.fill("#ai_weight_note", "95.2 this morning, about 1600 to 1900");
await page.click('button:has-text("Fill the form")');
try {
  await page.waitForSelector("#ai_logged_on", { timeout: 90000 });
  const w = await page.inputValue("#ai_weight_kg");
  check("production key works: weight parsed", w === "95.2", w);
} catch {
  const msg = await page.locator('[role="alert"]').first().textContent().catch(() => "");
  check("production key works: weight parsed", false, `no proposal — ${msg}`);
}

// Ask: the real proof the server-side key reaches MiniMax, and that search ran.
// The page has two Ask buttons - the older deterministic form and this one -
// so the click is scoped to the container holding #ai_question.
await page.goto(`${BASE}/assistant`, { waitUntil: "domcontentloaded" });
const aiBox = page.locator("div.space-y-3").filter({ has: page.locator("#ai_question") });
await aiBox.locator("#ai_question").fill("How many calories are in 100g of cooked basmati rice?");
await aiBox.locator('button:has-text("Ask")').click();
try {
  await page.waitForFunction(
    () => [...document.querySelectorAll("div.rounded-lg p.text-xs.muted")].some((p) =>
      /From the internet/i.test(p.textContent || ""),
    ),
    null,
    { timeout: 240000 },
  );
  const ans = await page.locator("p.whitespace-pre-wrap").last().textContent();
  check("production search answered", /\d/.test(ans || ""), (ans || "").slice(0, 120));
} catch {
  const msg = await page.locator('[role="alert"]').first().textContent().catch(() => "");
  check("production search answered", false, `no answer — ${msg}`);
}

check("no key in any AI response body", leaks.length === 0, leaks.join(", "));
const html = await page.content();
check("no key in page HTML", !/sk-[A-Za-z0-9]{20,}/.test(html));

await browser.close();
report();
process.exit(failed > 0 ? 1 : 0);
