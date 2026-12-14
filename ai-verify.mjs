import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = "http://localhost:3156";
const EMAIL = process.env.VERIFY_EMAIL;
const PW = readFileSync("/tmp/lifeos-ai-pw.txt", "utf8").trim();

const results = [];
let failed = 0;
function check(name, ok, detail = "") {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
}

// Print what passed even if a later step throws, so a crash does not hide the
// evidence for the steps that already ran.
function report(crash) {
  console.log(results.join("\n"));
  if (crash) console.log(`\nCRASHED: ${crash}`);
  console.log(`\n${results.length - failed}/${results.length} passed`);
}
process.on("uncaughtException", (e) => {
  report(e.message);
  process.exit(1);
});
process.on("unhandledRejection", (e) => {
  report(e?.message ?? String(e));
  process.exit(1);
});

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();

const consoleErrors = [];
const networkLeak = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("response", async (r) => {
  if (r.url().includes("/api/ai/")) {
    try {
      const body = await r.text();
      if (/sk-[A-Za-z0-9]{20,}/.test(body)) networkLeak.push(r.url());
    } catch {}
  }
});

// ---- sign in --------------------------------------------------------------
await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PW);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
check("signed in", true, page.url());

// ---- the parser proposes but does not write --------------------------------
await page.goto(`${BASE}/fitness`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("details summary", { timeout: 20000 });
await page.locator("details summary").first().click();

await page.fill("#ai_weight_note", "95.2 this morning, about 1600 to 1900");
await page.click('button:has-text("Fill the form")');
await page.waitForSelector("#ai_logged_on", { timeout: 60000 });

const proposedDate = await page.inputValue("#ai_logged_on");
const proposedWeight = await page.inputValue("#ai_weight_kg");
const proposedMin = await page.inputValue("#ai_kcal_min");
const proposedMax = await page.inputValue("#ai_kcal_max");
check("proposal date is today", proposedDate === "2026-12-14", proposedDate);
check("proposal weight parsed", proposedWeight === "95.2", proposedWeight);
check("proposal calories parsed", proposedMin === "1600" && proposedMax === "1900", `${proposedMin}-${proposedMax}`);

// Nothing may be written until Confirm. 2026-12-14 already holds 94.95.
const beforeSave = await page.locator("table tbody tr").allTextContents();
const stillOld = beforeSave.some((r) => r.includes("94.95")) && !beforeSave.some((r) => r.includes("95.2"));
check("nothing written before confirm", stillOld, `${beforeSave.length} rows listed`);

// ---- confirm writes through the validated action ---------------------------
await page.click('button:has-text("Save this entry")');
await page.waitForSelector('p[role="status"]:has-text("Saved")', { timeout: 30000 });
await page.waitForTimeout(1200);
const afterSave = await page.locator("table tbody tr").allTextContents();
check("entry saved after confirm", afterSave.some((r) => r.includes("95.2")), `${afterSave.length} rows listed`);

// ---- same-day upsert: the proposal must have UPDATED 14 Dec, not added -----
const dec14 = afterSave.filter((r) => r.includes("2026-12-14") || r.includes("14 Dec"));
check("same day updated, not duplicated", dec14.length === 1, `${dec14.length} rows for 14 Dec`);

// ---- a second parse must also not write on its own -------------------------
await page.fill("#ai_weight_note", "yesterday 95.4, 1500 to 1800");
await page.click('button:has-text("Fill the form")');
await page.waitForSelector("#ai_logged_on", { timeout: 60000 });
const secondDate = await page.inputValue("#ai_logged_on");
check("relative date resolved to yesterday", secondDate === "2026-12-13", secondDate);
await page.click('button:has-text("Discard")');
await page.waitForTimeout(800);
const afterDiscard = await page.locator("table tbody tr").allTextContents();
check("discard wrote nothing", !afterDiscard.some((r) => r.includes("95.4")));

// ---- ask about own data: must NOT search the web ---------------------------
await page.goto(`${BASE}/assistant`, { waitUntil: "domcontentloaded" });
await page.fill("#ai_question", "What was my weight on 13 December?");
await page.click('button:has-text("Ask")');
await page.waitForSelector("p.whitespace-pre-wrap", { timeout: 90000 });
const dataAnswer = await page.locator("p.whitespace-pre-wrap").first().textContent();
// Scope the source line to the answer card. The page's intro paragraph also
// mentions "the internet", so an unscoped locator matches the wrong element.
const answerCard = page.locator("div.rounded-lg").filter({ has: page.locator("p.whitespace-pre-wrap") }).first();
const dataSource = await answerCard.locator("p.text-xs.muted").first().textContent();
check("answers from own records", /95\.3/.test(dataAnswer || ""), (dataAnswer || "").slice(0, 120));
check("did not search the web for own data", /own records/i.test(dataSource || ""), dataSource || "");

// ---- ask something only the web can answer ---------------------------------
await page.fill("#ai_question", "How many calories are in 100g of cooked basmati rice?");
await page.click('button:has-text("Ask")');
try {
  // Ask clears the previous answer, so the count goes 1 -> 0 -> 1. Waiting for
  // "> 1" never resolves. Wait for the source line to name the internet.
  // waitForFunction takes (fn, arg, options); options second would be read as
  // the arg and leave the default 30s timeout in force.
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("div.rounded-lg p.text-xs.muted")].some((p) =>
        /From the internet/i.test(p.textContent || ""),
      ),
    null,
    { timeout: 240000 },
  );
} catch {
  check("web question answered", false, "timed out waiting for the answer");
}
const webAnswer = await page.locator("p.whitespace-pre-wrap").last().textContent();
const webSource = await page
  .locator("div.rounded-lg p.text-xs.muted")
  .filter({ hasText: /internet/i })
  .last()
  .textContent();
check("web question answered", /\d/.test(webAnswer || ""), (webAnswer || "").slice(0, 140));
check("web answer labelled as internet", /internet/i.test(webSource || ""), webSource || "");

// ---- the key must never reach the browser ----------------------------------
const html = await page.content();
check("no API key in page HTML", !/sk-[A-Za-z0-9]{20,}/.test(html));
check("no API key in any AI response body", networkLeak.length === 0, networkLeak.join(", "));
check("no console errors", consoleErrors.length === 0, consoleErrors.slice(0, 2).join(" | "));

await browser.close();

console.log(results.join("\n"));
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed > 0 ? 1 : 0);
