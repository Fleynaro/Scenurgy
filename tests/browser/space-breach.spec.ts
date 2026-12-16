import { expect, test } from "@playwright/test";

test("real capital cut in Free flight emits bounded smoke and resets cleanly", async ({ page }, info) => {
  test.setTimeout(125_000);
  await page.setViewportSize({ width: 1400, height: 900 });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (/shader.*error|unable to compile/i.test(e.text())) errors.push(e.text());
  });
  await page.goto("/games.html");
  await page.getByRole("link", { name: "Space flight" }).click();
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await page.getByLabel("First nearby ship").selectOption("star-wars/venator");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("eco");
  await page.getByLabel("Materials").selectOption("hd");
  await page.getByRole("button", { name: "Start flight" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 75_000 });
  const count = (field: string) => canvas.getAttribute("data-" + field).then(Number);
  const shot = async (name: string) => {
    await info.attach(name, {
      body: await canvas.screenshot({ type: "jpeg", quality: 94 }),
      contentType: "image/jpeg",
    });
  };
  await expect(canvas).toHaveAttribute("data-breaches", "0");
  await expect(canvas).toHaveAttribute("data-residue", "0");
  await shot("pristine-venator");
  await canvas.focus();
  await page.keyboard.down("KeyF");
  try {
    await expect.poll(() => count("breaches"), { timeout: 24_000 }).toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("KeyF");
  }
  await expect.poll(() => count("residue")).toBeGreaterThan(0);
  expect(await count("cuts")).toBeGreaterThan(0);
  expect(await count("breaches")).toBeLessThanOrEqual(3);
  expect(await count("contact-integrity")).toBeGreaterThan(0.8);
  await shot("venator-committed-apertures");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible();
  const held = await count("breaches");
  await page.waitForTimeout(500);
  expect(await count("breaches")).toBe(held);
  // R is a session action only when the viewport has resumed.
  await page.getByRole("button", { name: "Continue flight" }).click();
  await expect(page.getByRole("heading", { name: "Paused" })).not.toBeVisible();
  await page.keyboard.press("KeyR");
  await expect(canvas).toHaveAttribute("data-breaches", "0");
  await expect(canvas).toHaveAttribute("data-breach-flames", "0");
  await expect(canvas).toHaveAttribute("data-residue", "0");
  expect(errors).toEqual([]);
});
