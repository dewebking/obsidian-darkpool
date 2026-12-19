import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const outDir = resolve("/opt/cursor/artifacts");
const docsDir = resolve("/workspace/docs/screenshots");
mkdirSync(outDir, { recursive: true });
mkdirSync(docsDir, { recursive: true });

const errors = [];

async function shot(page, name) {
  const artifact = resolve(outDir, `${name}.png`);
  const docs = resolve(docsDir, `${name}.png`);
  await page.screenshot({ path: artifact, fullPage: false });
  await page.screenshot({ path: docs, fullPage: false });
}

const browser = await chromium.launch({
  headless: true,
  args: ["--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist"],
});

const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
desktop.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
desktop.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
});

await desktop.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle", timeout: 60000 });
await desktop.waitForTimeout(1800);
await shot(desktop, "hero_3d_shader");

const canvas = desktop.locator("[data-testid='dark-pool-core'] canvas");
const canvasCount = await canvas.count();
if (canvasCount < 1) errors.push("WebGL canvas missing");

await desktop.locator("#desk").scrollIntoViewIfNeeded();
await desktop.waitForTimeout(400);
await desktop.getByTestId("side-buy").click();
await desktop.getByTestId("order-price").fill("100");
await desktop.getByTestId("order-size").fill("10");
await desktop.getByTestId("seal-order").click();
await desktop.waitForTimeout(1000);
await desktop.getByTestId("side-sell").click();
await desktop.getByTestId("order-price").fill("90");
await desktop.getByTestId("order-size").fill("10");
await desktop.getByTestId("seal-order").click();
await desktop.waitForTimeout(1000);
await shot(desktop, "dark_pool_sealed_order");

await desktop.getByTestId("match-orders").click();
await desktop.waitForTimeout(400);
const fillText = await desktop.getByTestId("last-fill").innerText();
if (!fillText.includes("Local decrypt")) errors.push("Match did not produce a fill card");

await desktop.locator("#spy").scrollIntoViewIfNeeded();
await desktop.waitForTimeout(300);
if (!(await desktop.getByTestId("spy-panel").count())) {
  await desktop.getByTestId("toggle-spy").click();
}
await shot(desktop, "mev_spy_view");
await desktop.getByTestId("toggle-spy").click();
await desktop.waitForTimeout(200);
await desktop.getByTestId("toggle-spy").click();

await desktop.locator("#otc").scrollIntoViewIfNeeded();
await desktop.getByTestId("otc-create").click();
await desktop.getByTestId("otc-counter").click();
await desktop.getByTestId("otc-settle").click();
await desktop.waitForTimeout(400);
const otc = await desktop.getByTestId("otc-status").innerText();
if (!otc.toLowerCase().includes("settled") && !otc.toLowerCase().includes("midpoint")) {
  errors.push(`OTC settle unexpected: ${otc}`);
}
await shot(desktop, "blind_otc_settled");

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
mobile.on("pageerror", (err) => errors.push(`mobile pageerror: ${err.message}`));
mobile.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`mobile console: ${msg.text()}`);
});
await mobile.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle", timeout: 60000 });
await mobile.waitForTimeout(1500);
await shot(mobile, "mobile_hero");
await mobile.locator("#desk").scrollIntoViewIfNeeded();
await mobile.waitForTimeout(300);
await shot(mobile, "mobile_desk");

await browser.close();

if (errors.length) {
  console.error("VERIFICATION ISSUES:");
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}
console.log("Verification passed");
console.log("Fill card:", fillText.replaceAll("\n", " | "));
console.log("OTC:", otc);
