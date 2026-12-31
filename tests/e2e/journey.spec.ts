import { expect, test } from "@playwright/test";
import { checkPage, lastMail, linkIn, newEmail, password, signIn, signUp } from "./helpers";

// Each run has its own address, so the sign-up limit does not stop the tests.
test.beforeEach(async ({ context }, info) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.1.${info.workerIndex}.${info.parallelIndex + info.testId.charCodeAt(0) + info.testId.charCodeAt(5)}` });
});

test("sign up, work, upload, invite, reset, export and delete", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  const email = await signUp(page);
  await expect(page.getByRole("heading", { name: "Five things, then your board" })).toBeVisible();
  await page.goto("/app/products");
  await page.getByRole("button", { name: "Add Engenia" }).click();
  await expect(page.getByRole("heading", { name: "Engenia", exact: true })).toBeVisible();

  // Invite a colleague, who joins from the link in the message.
  const guest = newEmail("guest");
  await page.goto("/app/settings");
  await page.getByLabel("Email of the person to invite").fill(guest);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText(guest)).toBeVisible();
  const other = await browser.newContext();
  const theirs = await other.newPage();
  await theirs.goto(linkIn(lastMail(guest)));
  await expect(theirs.getByRole("heading", { name: "Join Corner Shop" })).toBeVisible();
  await checkPage(theirs);
  await theirs.getByLabel("Your name").fill("Guest");
  await theirs.getByLabel("Password").fill(password);
  await theirs.getByRole("button", { name: "Create account and join" }).click();
  await theirs.waitForURL("**/app");
  await theirs.goto("/app/products");
  await expect(theirs.getByRole("heading", { name: "Engenia", exact: true })).toBeVisible();
  await theirs.goto("/app/settings");
  await expect(theirs.getByRole("button", { name: "Delete workspace" })).toHaveCount(0);
  await other.close();

  // Forget the password, reset it from the message, and find the work still there.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/");
  await page.goto("/forgot");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send me a link" }).click();
  await expect(page.getByText("a link is on its way")).toBeVisible();
  await page.goto(linkIn(lastMail(email)));
  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await page.waitForURL("**/sign-in?reset=1");
  await signIn(page, email, "a brand new password");
  await page.goto("/app/products");
  await expect(page.getByRole("heading", { name: "Engenia", exact: true })).toBeVisible();

  await page.goto("/app/history");
  await expect(page.getByText("Product added: Engenia")).toBeVisible();
  await page.goto("/app/settings");
  const zip = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download everything" }).click();
  expect((await zip).suggestedFilename()).toMatch(/\.zip$/);
  await page.getByRole("button", { name: "Delete workspace" }).click();
  await page.getByRole("button", { name: "Yes, delete workspace" }).click();
  await page.waitForURL("**/welcome");
  expect(errors).toEqual([]);
});

test("set up a branch with your own data, plan it, spray it from the cab, and get the record", async ({ page, browser }) => {
  await signUp(page, "Dana", "River Branch");
  await page.goto("/app/setup");
  await page.getByLabel("Latitude").fill("42.02, -93.55");
  await expect(page.getByLabel("Longitude")).toHaveValue("-93.55");
  await page.getByRole("button", { name: "Check the place" }).click();
  await expect(page.getByText("The nearest town is Testville, IA")).toBeVisible();
  await page.getByRole("button", { name: "Save and go on" }).click();
  await page.waitForURL("**/app");

  await page.goto("/app/products");
  await page.getByLabel("Product name").fill("Calm mix");
  await page.getByLabel("Highest wind", { exact: true }).check();
  await page.getByLabel("Highest wind, mph").fill("10");
  await page.getByLabel("Highest wind, the label's words").fill("Do not apply above 10 mph.");
  await page.getByLabel("What the operator must tick before starting").fill("Boom is 24 inches or lower");
  await page.getByRole("button", { name: "Add product" }).click();
  await expect(page.getByRole("heading", { name: "Calm mix" })).toBeVisible();

  await page.goto("/app/rigs");
  await page.getByLabel("Rig name").fill("Rig 7");
  await page.getByRole("button", { name: "Add rig" }).click();
  await expect(page.getByRole("heading", { name: "Rig 7" })).toBeVisible();
  const link = await page.locator("code").innerText();

  await page.goto("/app/fields");
  await page.getByLabel("Field name").fill("Mill field");
  await page.getByLabel("Crop", { exact: true }).fill("Corn");
  await page.getByLabel("Acres", { exact: true }).fill("80");
  await page.getByLabel("Latitude").fill("42.05, -93.6");
  await page.getByRole("button", { name: "Add a neighbor" }).click();
  await page.getByLabel("What is there").fill("orchard");
  await page.getByRole("button", { name: "Add field" }).click();
  await expect(page.getByRole("heading", { name: "Mill field" })).toBeVisible();

  await page.goto("/app/jobs");
  await page.getByLabel("Work orders").fill("Work order,Field,Grower,Crop,Acres,Product,Latitude,Longitude\n1,mill field,,,80,Calm mix,,\n2,Far field,G,Corn,60,Calmer,42.1,-93.5");
  await page.getByRole("button", { name: "Read the list" }).click();
  await expect(page.getByText("Choose the product.")).toBeVisible();
  await page.getByLabel("Field", { exact: true }).nth(1).selectOption({ label: "Add Far field as a new field" });
  await page.getByLabel("Product: Calmer").selectOption({ label: "Calm mix" });
  await checkPage(page);
  await page.getByRole("button", { name: "Add 2 jobs" }).click();
  await expect(page.getByText("Added 2 jobs and 1 new field")).toBeVisible();

  await page.goto("/app");
  await page.getByRole("button", { name: "Plan the day" }).click();
  await expect(page.getByRole("heading", { name: "Your plan is ready to check" })).toBeVisible();
  await page.getByRole("button", { name: "Use this plan" }).click();
  await expect(page.getByText("Plan sent. 2 jobs")).toBeVisible();
  await checkPage(page);

  const phone = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const cab = await phone.newPage();
  expect((await cab.goto(link))!.headers()["x-robots-tag"]).toContain("noindex");
  await expect(cab.getByRole("heading", { name: "Rig 7" })).toBeVisible();
  await cab.getByRole("button", { name: "Start this field" }).first().click();
  await cab.getByLabel("Wind, mph").fill("14");
  await cab.getByLabel("Temperature").fill("70");
  await cab.getByLabel("south", { exact: true }).check({ force: true });
  await cab.getByLabel("No, none that I can see").check();
  await cab.getByLabel("Boom is 24 inches or lower").check();
  await cab.getByLabel("Your name").fill("Pat");
  await cab.getByLabel("Applicator license number").fill("L-77");
  await checkPage(cab);
  await cab.getByRole("button", { name: "Check and start spraying" }).click();
  await expect(cab.getByText("Don't start.")).toBeVisible();
  await cab.getByLabel("Wind, mph").fill("7");
  await cab.getByRole("button", { name: "Check and start spraying" }).click();
  await expect(cab.getByRole("heading", { name: /^Spraying/ })).toBeVisible();
  await cab.getByRole("button", { name: "Finish or stop" }).click();
  await cab.getByRole("button", { name: "Save and close the field" }).click();
  await expect(cab.getByText("Saved to the record.")).toBeVisible();
  await checkPage(cab);
  await phone.close();

  await page.goto("/app/records");
  await expect(page.getByText("Pat, license L-77")).toBeVisible();
  await page.getByText("Add a correction").click();
  await page.getByLabel("What was wrong").fill("License should read L-78");
  await page.getByRole("button", { name: "Add correction" }).click();
  await expect(page.getByText("Corrected by Dana")).toBeVisible();
  const file = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download as PDF" }).click();
  expect((await file).suggestedFilename()).toMatch(/^spray-record-.*\.pdf$/);
  await checkPage(page);
});

test("in the sample, a new forecast moves jobs, one is kept, and the plan is sent", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with sample data" }).click();
  await page.waitForURL("**/app");
  await expect(page.getByText("Sample data and made-up weather")).toBeVisible();
  await page.getByRole("button", { name: "Bring in the next sample forecast" }).click();
  await expect(page.getByText("New forecast read.")).toBeVisible();
  await page.getByRole("button", { name: "Plan again" }).click();
  await expect(page.getByRole("heading", { name: /The new plan moves \d+ jobs?/ })).toBeVisible();
  await page.getByLabel("Keep it where it was").first().check();
  await page.getByRole("button", { name: "Use this plan, keep 1" }).click();
  await expect(page.getByText(/Plan sent\. \d+ jobs/)).toBeVisible();
  await page.getByRole("button", { name: "North 160" }).click();
  await expect(page.getByRole("heading", { name: "North 160" })).toBeVisible();
  await page.getByText("Limits and where they come from").click();
  await expect(page.getByText("below 3 mph or above 10 mph").first()).toBeVisible();
  await checkPage(page);
});

test("the menu reaches every page, and the contact form answers", async ({ page }) => {
  const menu = page.getByRole("button", { name: "Menu" }), narrow = page.viewportSize()!.width < 768;
  await page.goto("/");
  if (narrow) { expect((await page.locator(".site-head").boundingBox())!.height).toBeLessThan(80); await menu.click(); }
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pricing" }).click();
  await expect(page.getByText("$1,090 a month")).toBeVisible();
  await page.goto("/contact");
  await page.getByLabel("Your name").fill("Dana");
  await page.getByLabel("Your email").fill("dana@example.com");
  await page.getByLabel("Message").fill("The wind limit looks wrong.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("We have your message")).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with sample data" }).click();
  await page.waitForURL("**/app");
  for (const [name, title] of [["Records", "Spray records"], ["Workspace", "Workspace"], ["History", "History"], ["Jobs", "Jobs"]]) {
    if (narrow) await menu.click();
    if (name === "Records") { await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveCount(9); await checkPage(page); }
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  }
  await page.getByRole("button", { name: "Finished (5)" }).click();
  await expect(page.getByRole("heading", { name: "Windmill quarter, S-095" })).toBeVisible();
});

test("the home page example shows every job at every wind", async ({ page }) => {
  await page.goto("/");
  const demo = page.getByRole("region", { name: "Try the board" }), wind = page.getByLabel("Change the wind");
  let later = 0, loose = 0;
  for (let mph = -6; mph <= 10; mph++) {
    await wind.fill(String(mph));
    await expect(demo).toHaveAttribute("data-wind", String(mph));
    const ids = await demo.locator("[data-job]").evaluateAll((els) => els.map((e) => e.getAttribute("data-job")));
    expect(ids, `wind ${mph}`).toHaveLength(11);
    expect(new Set(ids).size, `wind ${mph}`).toBe(11);
    later += await demo.getByText(/next day \d/).count(); loose += await demo.getByRole("heading", { name: "Not on a rig" }).count();
  }
  expect(later, "jobs on the next day are named").toBeGreaterThan(0);
  expect(loose, "jobs with no rig are named").toBeGreaterThan(0);
});

test("wrong password says so", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toBeVisible();
});

test("every page is accessible and fits the screen", async ({ page }) => {
  test.setTimeout(180_000); // about twenty pages, each checked by axe
  for (const path of ["/", "/how-it-works", "/method", "/pricing", "/help", "/contact", "/privacy", "/terms", "/sign-up", "/sign-in", "/forgot", "/reset", "/no-such-page"]) { await page.goto(path); await checkPage(page); }
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with sample data" }).click();
  await page.waitForURL("**/app");
  for (const path of ["/app", "/app/jobs", "/app/fields", "/app/products", "/app/rigs", "/app/records", "/app/setup", "/app/history"]) { await page.goto(path); await checkPage(page); }
  await page.context().clearCookies();
  await signUp(page);
  for (const path of ["/app", "/app/setup", "/app/jobs", "/app/settings", "/app/account"]) { await page.goto(path); await checkPage(page); }
});
