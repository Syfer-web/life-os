import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.VERIFY_BASE ?? "http://localhost:3156";
const creds = JSON.parse(readFileSync("/Users/sr/.hermes/credentials/life_os_supabase.json", "utf8"));
const SUPABASE_URL = creds.url;
const SERVICE = creds.service_role_key;

const NOTE = process.env.FOOD_NOTE ?? [
  "This morning I went to Dishoom for breakfast and had a veggie sausage and egg roti which cost around 13 pounds.",
  "That was around 9am and then I didn't eat again until about 4, 5pm where I had a third of a box of cheese pasta and one and a half chicken thighs.",
  "Once I came home I had a lamb salad curry with three quarters of a naan.",
  "Then I had a protein shake with two protein scoops with creatine, then a banana, then the Milbona high protein chocolate pudding.",
].join(" ");

const EMAIL = `food-parse-${randomBytes(4).toString("hex")}@example.com`;
const PW = `f-${randomBytes(12).toString("hex")}`;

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

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
// The form is a client component, so a click before React has hydrated
// reloads the page and lands back here. Wait for the page to settle, then
// submit again if the first attempt did not take.
await page.waitForTimeout(1500);
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PW);
await page.click('button[type="submit"]');
let signedIn = false;
for (let attempt = 0; attempt < 3 && !signedIn; attempt++) {
  try {
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
    signedIn = true;
  } catch {
    const alertText = await page.locator('[role="alert"]').first().textContent().catch(() => null);
    console.log(`login attempt ${attempt + 1} did not take. Page said:`, alertText);
    await page.waitForTimeout(1000);
    await page.click('button[type="submit"]').catch(() => {});
  }
}
if (!signedIn) {
  console.log("Body:", (await page.locator("body").innerText()).slice(0, 400));
  throw new Error("login failed");
}

console.log("NOTE SENT:\n" + NOTE + "\n");

const result = await page.evaluate(async (note) => {
  const started = Date.now();
  const r = await fetch("/api/ai/food", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: note }),
  });
  const body = await r.json();
  return { status: r.status, body, ms: Date.now() - started };
}, NOTE);

console.log(`status ${result.status} in ${(result.ms / 1000).toFixed(1)}s`);
if (result.body.error) console.log("ERROR:", result.body.error);
if (result.body.searches?.length) {
  console.log("\nsearches:");
  result.body.searches.forEach((s) => console.log("  -", s));
}
console.log("\nPROPOSAL:");
console.log(JSON.stringify(result.body.proposal ?? result.body, null, 2));

await browser.close();
await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${USER_ID}`, {
  method: "DELETE",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
});
