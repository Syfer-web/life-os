import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.VERIFY_BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;

const NOTE = [
  "This morning I went to Dishoom for breakfast and had a veggie sausage and egg roti which cost around 13 pounds.",
  "That was around 9am and then I didn't eat again until about 4, 5pm where I had a third of a box of cheese pasta and one and a half chicken thighs.",
  "Once I came home I had a lamb salad curry with three quarters of a naan.",
  "Then I had a protein shake with two protein scoops with creatine, then a banana, then the Milbona high protein chocolate pudding.",
].join(" ");

const EMAIL = `food-e2e-${randomBytes(4).toString("hex")}@example.com`;
const PW = `f-${randomBytes(12).toString("hex")}`;

const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: PW, email_confirm: true }),
});
const created = await createRes.json();
if (!created.id) { console.log("could not create account", JSON.stringify(created).slice(0, 300)); process.exit(1); }
const USER_ID = created.id;

const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", (e) => consoleErrors.push(String(e)));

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
  check("sign in", signedIn);
  if (!signedIn) throw new Error("login failed");

  await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
  const prompt = page.locator("#ai_food_note");
  check("food prompt is on Today", await prompt.count() === 1);

  await prompt.fill(NOTE);
  await page.getByRole("button", { name: "Work out the entries" }).click();

  // Each entry collapses to one line, so the list is read at a glance.
  const rows = page.locator('#ai_food_prompt button[aria-expanded]');
  await rows.first().waitFor({ timeout: 240000 });
  const count = await rows.count();
  check("proposal returned entries", count > 0, `${count} entries`);

  const lines = await rows.evaluateAll((els) => els.map((e) => e.innerText.replace(/\n/g, " | ")));
  console.log("   entries:");
  lines.forEach((l) => console.log("     " + l));

  const names = lines.map((l) => l.split(" | ")[0]);
  const allText = lines.join(" ");
  check("roti is its own entry", names.some((n) => /roti/i.test(n)));
  check("veggie sausage is its own entry", names.some((n) => /sausage/i.test(n)));
  check("egg is its own entry", names.some((n) => /\begg\b/i.test(n)));
  check("pasta is present", names.some((n) => /pasta/i.test(n)));
  check("chicken thigh is present", names.some((n) => /chicken/i.test(n)));
  check("lamb curry is present", names.some((n) => /lamb/i.test(n)));
  check("naan is present", names.some((n) => /naan/i.test(n)));
  check("protein shake is present", names.some((n) => /protein/i.test(n)));
  check("banana is present", names.some((n) => /banana/i.test(n)));
  check("pudding is present", names.some((n) => /pudding/i.test(n)));

  // The money must land in a note, never as a portion.
  const moneyAsPortion = /13(\.0)?\s*(g|kg|ml|lb|lbs|portion|thigh|scoop|naan|banana)\b/i.test(allText);
  check("13 pounds is not used as a portion", !moneyAsPortion);

  // Portions are the amounts that were eaten.
  check("a third of the pasta is a third", /0\.3\d/.test(allText), allText);
  check("one and a half chicken thighs", /1\.5/.test(allText));
  check("three quarters of a naan", /0\.75/.test(allText));

  // Every entry must carry calories and protein.
  const kcal = lines.map((l) => Number((l.match(/(\d+) kcal/) || [])[1] ?? -1));
  const protein = lines.map((l) => Number((l.match(/([\d.]+) g protein/) || [])[1] ?? -1));
  check("every entry has calories", kcal.every((v) => v >= 0) && kcal.some((v) => v > 0), JSON.stringify(kcal));
  check("every entry has protein", protein.every((v) => v >= 0) && protein.some((v) => v > 0), JSON.stringify(protein));

  // The totals are shown so a wrong day is obvious without adding up.
  const totals = await page.locator("body").innerText();
  check("a day total is shown", /kcal/.test(totals));

  // Open one entry and check the editable fields and the cost note.
  await rows.first().click();
  const kcalInputs = page.locator('input[type="number"]');
  check("editing reveals the fields", (await kcalInputs.count()) > 0);
  const noteValues = await page.locator('input[placeholder*="estimated"]').evaluateAll((els) =>
    els.map((e) => e.value),
  );
  check("13 pounds is kept as the cost", noteValues.some((v) => /cost|£13|13 pounds/i.test(v)), JSON.stringify(noteValues));

  // Nothing is written until the owner confirms.
  const before = await fetch(`${SUPABASE_URL}/rest/v1/food_diary_entries?user_id=eq.${USER_ID}&select=id`, {
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  }).then((r) => r.json());
  check("nothing written before saving", before.length === 0, `${before.length} rows`);

  const saveButton = page.locator("button").filter({ hasText: /^Save \d+ entries?$/ });
  check("save button is present", (await saveButton.count()) === 1);
  await saveButton.click();
  await page.getByText(/entries? saved\./).waitFor({ timeout: 30000 });
  check("saved confirmation shown", true);

  const after = await fetch(`${SUPABASE_URL}/rest/v1/food_diary_entries?user_id=eq.${USER_ID}&select=id,name,kcal,protein_g,is_estimate,estimate_source,logged_on,meal_category`, {
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  }).then((r) => r.json());
  check("rows written", after.length === count, `${after.length} rows`);
  check("rows marked as estimates", after.every((r) => r.is_estimate === true && r.estimate_source === "ai assistant"));
  check("rows dated today", after.every((r) => r.logged_on === new Date().toISOString().slice(0, 10)));
  console.log("   saved:");
  after.forEach((r) => console.log(`     ${r.meal_category} ${r.name} ${r.kcal}kcal ${r.protein_g}p`));

  // The saved rows must show up on the food diary screen.
  await page.goto(`${BASE}/fitness`, { waitUntil: "networkidle" });
  const diary = await page.locator("body").innerText();
  check("saved entries appear on the food diary", after.every((r) => diary.includes(r.name)));

  const realErrors = consoleErrors.filter((e) => !/Failed to load resource/.test(e));
  check("no console errors", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));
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
