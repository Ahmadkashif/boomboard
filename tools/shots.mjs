// Takes the pictures in docs/screenshots and public/share.png from a running server. usage: node tools/shots.mjs [address]
import { copyFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const at = process.argv[2] ?? "http://127.0.0.1:5243", out = "docs/screenshots";
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on("pageerror", (e) => console.log("ERROR", e.message));
// scrolls down so that every picture is asked for, and waits until all are there
const load = async (p) => { await p.evaluate(async () => { for (const i of document.images) { i.loading = "eager"; i.scrollIntoView(); await i.decode().catch(() => {}); } scrollTo(0, 0); }); await p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth)); };
const shot = (p, name, o = {}) => p.screenshot({ path: `${out}/${name}.png`, ...o });
await page.goto(`file://${process.cwd()}/tools/share.html`); await page.setViewportSize({ width: 1200, height: 630 }); await page.waitForTimeout(500); await page.screenshot({ path: "public/share.png" });
await page.setViewportSize({ width: 1280, height: 860 });
await page.goto(at); await load(page); await page.waitForTimeout(400); await shot(page, "home", { fullPage: true });
await page.getByRole("button", { name: "Try it with sample data" }).click(); await page.waitForURL("**/app"); await page.waitForTimeout(600);
await shot(page, "board", { fullPage: true });
await page.getByRole("button", { name: "Bring in the next sample forecast" }).click(); await page.getByText("New forecast read.").waitFor();
await page.getByRole("button", { name: "Plan again" }).click(); await page.locator(".panel.new").waitFor(); await page.waitForTimeout(300);
await page.locator(".panel.new").screenshot({ path: `${out}/changes.png` });
await page.getByRole("button", { name: "Use this plan" }).click(); await page.getByText("Plan sent.").waitFor();
await page.getByRole("button", { name: "North 160" }).click(); await page.waitForTimeout(300); await shot(page, "job-detail");
for (const p of ["jobs", "fields", "products", "rigs", "setup"]) { await page.goto(`${at}/app/${p}`); await page.waitForTimeout(300); await shot(page, p, { fullPage: true }); }
await page.goto(`${at}/app/rigs`); await page.getByRole("button", { name: "Make a link" }).first().click(); await page.locator("code").first().waitFor(); const link = await page.locator("code").nth(0).innerText();
const phone = await browser.newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 });
await phone.goto(link); await phone.waitForTimeout(400); await shot(phone, "cab-phone");
await phone.getByRole("button", { name: "Start this field" }).first().click(); await shot(phone, "cab-start", { fullPage: true });
await phone.getByLabel("Wind, mph").fill("6"); await phone.getByLabel("Temperature").fill("68"); await phone.getByLabel("south", { exact: true }).check({ force: true }); await phone.getByLabel("No, none that I can see").check();
await phone.getByLabel("Applicator license number").fill("SAMPLE-1"); await phone.getByLabel("Nozzle and pressure").fill("Sample nozzle, 40 psi"); await phone.getByRole("button", { name: "Check and start spraying" }).click();
await phone.getByRole("heading", { name: /^Spraying/ }).waitFor(); await shot(phone, "cab-spraying");
await phone.getByRole("button", { name: "Finish or stop" }).click(); await phone.getByRole("button", { name: "Save and close the field" }).click(); await phone.getByText("Saved to the record.").waitFor();
for (const p of ["records", "history"]) { await page.goto(`${at}/app/${p}`); await page.waitForTimeout(300); await shot(page, p, { fullPage: true }); }
const file = page.waitForEvent("download"); await page.goto(`${at}/app/records`); await page.getByRole("link", { name: "Download as PDF" }).first().click(); await (await file).saveAs(`${out}/spray-record.pdf`);
await phone.goto(at); await load(phone); await phone.waitForTimeout(400); await shot(phone, "home-phone", { fullPage: true });
const p3 = await browser.newPage({ viewport: { width: 360, height: 740 }, storageState: await page.context().storageState() });
await p3.goto(`${at}/app`); await p3.waitForTimeout(500); await shot(p3, "board-phone", { fullPage: true });
for (const f of ["board", "changes", "cab-phone"]) copyFileSync(`${out}/${f}.png`, `src/site/${f}.png`); // the website shows these three
await browser.close();
