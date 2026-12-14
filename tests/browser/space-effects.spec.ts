import { expect, test } from "@playwright/test";
test("shows real outlet glow and a persistent impact cue in the fictional space arena", async ({
  page,
}, info) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 700, height: 490 });
  await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.log("ERROR", err.message);
  });
  page.on("console", (c) => {
    if (c.type() === "error" && /shader|compile/i.test(c.text()))
      errors.push(c.text().slice(0, 180));
  });
  await page.goto("/games.html?game=space");
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await page.getByLabel("First nearby ship").selectOption("star-wars/tie-fighter");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("eco");
  await page.getByRole("button", { name: "Start flight" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 40000 });
  await expect(canvas).toHaveAttribute("data-exhausts", "4");
  await canvas.focus();
  const stat = (k: string) => canvas.getAttribute(k).then(Number);
  await page.keyboard.down("KeyF");
  try {
    await expect.poll(() => stat("data-residue"), { timeout: 18000 }).toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("KeyF");
  }
  await info.attach("space-plumes-and-impact", {
    body: await page.screenshot({ type: "jpeg", quality: 91 }),
    contentType: "image/jpeg",
  });
  await expect.poll(() => stat("data-residue")).toBeGreaterThan(0);
  await expect.poll(() => stat("data-hits")).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
