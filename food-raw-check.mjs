import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;
const EMAIL = `raw-${randomBytes(4).toString("hex")}@example.com`;
const PW = `r-${randomBytes(12).toString("hex")}`;

// The owner's own words, exactly as dictated. Nothing here is tidied up:
// the restaurant name is misspelled, the portion is contradicted, and three
// words are garbled.
const RAW = [
  "One thing I want to do as well is you know how I just tell you this is why I've eaten this is why I ate this is for example",
  "Okay, as an example this morning I went to dishumed the restaurant and I had breakfast there that I had the Veggie sausage and egg roti",
  "Which are around 13 pounds",
  "So I want you I want that functionality in life",
  "I was to be able to just take that use the AI or APIs for mini max and be able to get that information",
  "I logged the information protein calories etc. So but I'll tell you what I have I had all the whole day",
  "So I had that didn't eat the whole day had",
  "So that was around 9 a.m. And then I didn't eat again till about 4 5 p.m.",
  "Where I had like",
  "Like you know like those plastic boxes",
  "Take away boxes. I had like a quarter of that was a third of that was pasta",
  "Cheese pasta and then I had one and a half chicken thighs and then once I came home",
  "I had a lamb salad so curry with a three quarters of a non",
  "And then I had a protein shake with two protein scoops with creatine",
  "And then I had a banana and then I had the what is it called the mil",
  "Mil boner high protein pudding chocolate thing pudding",
].join(" ");

const created = await (
  await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PW, email_confirm: true }),
  })
).json();

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PW);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(1500);

const result = await page.evaluate(async (text) => {
  const r = await fetch("/api/ai/food", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });
  return { status: r.status, json: await r.json() };
}, RAW);

console.log("status:", result.status);
const body = result.json;
if (body.error) console.log("error:", body.error);
if (body.searches) console.log("searches:", JSON.stringify(body.searches));
const entries = body.proposal?.entries ?? [];
console.log(`entries: ${entries.length}`);
for (const e of entries) {
  console.log(
    `  ${e.logged_on} ${e.meal_category.padEnd(16)} ${e.name} | ${e.quantity} ${e.unit} | ${e.kcal} kcal | ${e.protein_g}g protein | note: ${e.note ?? "-"}`,
  );
}
const total = entries.reduce((s, e) => s + (e.kcal || 0), 0);
console.log("total kcal:", total);

await browser.close();
await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${created.id}`, {
  method: "DELETE",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
});
