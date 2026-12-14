import { expect, test } from "@playwright/test";

const cameraMetrics = ["fps", "driveMs", "generationMs", "uploadPeakMs", "frameMs"] as const;

for (const world of ["Field", "City"] as const) {
  test(`drives a real car in a generated ${world.toLowerCase()} window`, async ({ page }, info) => {
    test.setTimeout(120_000);
    if (process.env.SCENURGY_NO_GAMEPADS === "1")
      await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    const crashes: string[] = [];
    page.on("pageerror", (error) => crashes.push(error.message));
    await page.goto("/games.html");
    await page.getByRole("link", { name: "Test drive" }).click();
    await page.getByRole("radio", { name: new RegExp("^" + world, "u") }).check();
    await page.getByLabel("Car geometry").selectOption("eco");
    await page.getByRole("button", { name: "Start driving" }).click();
    const canvas = page.getByRole("main").getByLabel("Driving viewport");
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 85_000 });
    const start = await canvas.getAttribute("data-position");
    expect(start).toBeTruthy();
    await canvas.focus();
    try {
      await page.keyboard.down("KeyW");
      await expect
        .poll(async () => Number(await canvas.getAttribute("data-speed-kmh")), { timeout: 18_000 })
        .toBeGreaterThan(2);
      await expect(canvas).not.toHaveAttribute("data-position", start ?? "");
    } finally {
      await page.keyboard.up("KeyW");
    }
    const observations = await canvas.evaluate((node, names) => {
      if (!(node instanceof HTMLCanvasElement)) throw Error("Missing drive canvas");
      return {
        metrics: Object.fromEntries(names.map((name) => [name, node.dataset[name] ?? null])),
        speedKmh: node.dataset.speedKmh,
        page: node.dataset.page,
        position: node.dataset.position,
      };
    }, cameraMetrics);
    await info.attach("browser-driving-metrics", {
      body: JSON.stringify(observations, null, 2),
      contentType: "application/json",
    });
    await info.attach("generated-driving-view", {
      body: await canvas.screenshot({ type: "jpeg", quality: 84 }),
      contentType: "image/jpeg",
    });
    if ((await canvas.getAttribute("data-mouse")) === "captured")
      await page.keyboard.press("Escape");
    else await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Paused", exact: true })).toBeVisible();
    const parked = await canvas.getAttribute("data-position");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              resolve();
            }),
          );
        }),
    );
    await expect(canvas).toHaveAttribute("data-position", parked ?? "");
    await page.getByRole("button", { name: "Exit", exact: true }).click();
    await expect(page.getByRole("button", { name: "Start driving" })).toBeVisible();
    expect(crashes).toEqual([]);
  });
}
