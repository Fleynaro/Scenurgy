import { expect, test } from "@playwright/test";

test("real Space Flight spools up, boosts, then fades without an on/off jump", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html?game=space");
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await page.getByLabel("First nearby ship").selectOption("");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("eco");
  await page.getByLabel("Control scheme").selectOption("legacy");
  await page.getByRole("button", { name: "Start flight" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
  await expect(canvas).toHaveAttribute("data-exhausts", "4");
  await expect(canvas).toHaveAttribute("data-exhaust-power", "0.1600");
  const idle = await canvas.screenshot({ type: "jpeg", quality: 90 });
  // Observe the exact data sampled by both shader inputs, not keyboard
  // event time or assumed display refresh intervals.
  await canvas.evaluate((node) => {
    const values: number[] = [];
    const watch = new MutationObserver(() => {
      const n = Number(node.getAttribute("data-exhaust-power"));
      if (n !== values[values.length - 1]) values.push(n);
    });
    watch.observe(node, { attributeFilter: ["data-exhaust-power"] });
    Object.assign(window, { engineSamples: values });
  });
  const power = async () => Number(await canvas.getAttribute("data-exhaust-power"));
  await canvas.focus();
  await page.keyboard.down("KeyW");
  try {
    await expect.poll(power, { timeout: 12_000 }).toBeGreaterThan(0.75);
    await page.keyboard.down("ShiftLeft");
    try {
      await expect.poll(power, { timeout: 12_000 }).toBeGreaterThan(0.94);
      await info.attach("boost", {
        body: await canvas.screenshot({ type: "jpeg", quality: 90 }),
        contentType: "image/jpeg",
      });
    } finally {
      await page.keyboard.up("ShiftLeft");
    }
  } finally {
    await page.keyboard.up("KeyW");
  }
  await page.keyboard.down("KeyS");
  try {
    await expect.poll(power, { timeout: 12_000 }).toBeLessThan(0.25);
  } finally {
    await page.keyboard.up("KeyS");
  }
  const values = await canvas.evaluate(() => {
    // The observer is installed in the page realm by this test.
    const trace: Window & { engineSamples?: number[] } = window;
    if (!trace.engineSamples) throw Error("Missing exhaust sample observer");
    return trace.engineSamples;
  });
  const first = values.findIndex((v) => v > 0.18);
  const boosted = values.findIndex((v) => v > 0.94);
  expect(first).toBeGreaterThanOrEqual(0);
  expect(values.slice(first, boosted).filter((v) => v > 0.2 && v < 0.75).length).toBeGreaterThan(1);
  expect(values.slice(boosted).filter((v) => v > 0.26 && v < 0.85).length).toBeGreaterThan(1);
  await info.attach("idle", { body: idle, contentType: "image/jpeg" });
  expect(errors).toEqual([]);
});
