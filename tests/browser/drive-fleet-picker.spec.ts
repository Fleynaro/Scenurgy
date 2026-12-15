import { expect, test } from "@playwright/test";

test("the driving garage selects each supported family and uses its own preset and passenger budget", async ({
  page,
}) => {
  await page.goto("/games.html?game=drive");
  const type = page.getByLabel("Vehicle type", { exact: true });
  const passengers = page.getByLabel("Passengers", { exact: true });
  await expect(type).toHaveValue("vehicles/modern-car");
  await passengers.selectOption("3");
  for (const [id, label, maximum] of [
    ["russia/vaz-2105", "VAZ classics · 2104–2107", 3],
    ["russia/vaz-2105-survey", "VAZ-2105 · Survey", 3],
    ["russia/vaz-2108", "VAZ-2108 · Самара", 3],
    ["russia/vaz-2110", "VAZ-2110 / 2111 / 2112", 3],
    ["russia/vaz-2114", "VAZ-2114 / 2115 · Самара II", 3],
    ["russia/lada-niva", "Lada Niva · Нива 4×4", 3],
    ["russia/zil", "ЗИЛ · ЗИС и ЗИЛ", 3],
    ["vehicles/motorcycle", "Motorcycle", 2],
    ["vehicles/modular-truck", "Truck", 3],
    ["star-wars/juggernaut", "HAVw A6 Juggernaut", 2],
    ["vehicles/passenger-bus", "Bus", 3],
  ] as const) {
    await type.selectOption(id);
    const presets = page.getByLabel(label, { exact: true });
    expect(await presets.locator("option").count()).toBeGreaterThan(1);
    if (id === "russia/vaz-2105") {
      for (const badge of ["2106", "2107", "2104"]) {
        const choice = presets.getByRole("option", { name: new RegExp("VAZ-" + badge) }).first();
        await presets.selectOption({ label: await choice.innerText() });
        await expect(presets.locator("option:checked")).toHaveText(new RegExp(badge));
      }
      await expect(page.locator(".game-picture img")).toHaveJSProperty("complete", true);
      await expect
        .poll(() =>
          page
            .locator(".game-picture img")
            .evaluate((el) => el instanceof HTMLImageElement && el.naturalWidth > 0),
        )
        .toBe(true);
    }
    await expect(presets.locator("option:checked")).toHaveCount(1);
    await expect(page.getByLabel(label + " geometry")).toHaveValue("standard");
    const counts = await passengers
      .locator("option")
      .evaluateAll((xs) =>
        xs.map((node) => (node instanceof HTMLOptionElement ? Number(node.value) : NaN)),
      );
    expect(Math.max(...counts)).toBe(maximum);
  }
  await expect(page.getByRole("button", { name: "Start driving", exact: true })).toBeEnabled();
});

for (const [model, label] of [
  ["russia/vaz-2105", "VAZ classics · 2104–2107"],
  ["russia/vaz-2105-survey", "VAZ-2105 · Survey"],
  ["russia/vaz-2108", "VAZ-2108 · Самара"],
  ["russia/vaz-2110", "VAZ-2110 / 2111 / 2112"],
  ["russia/vaz-2114", "VAZ-2114 / 2115 · Самара II"],
  ["russia/lada-niva", "Lada Niva · Нива 4×4"],
  ["russia/zil", "ЗИЛ · ЗИС и ЗИЛ"],
  ["vehicles/motorcycle", "Motorcycle"],
  ["vehicles/modular-truck", "Truck"],
  ["star-wars/juggernaut", "HAVw A6 Juggernaut"],
  ["vehicles/passenger-bus", "Bus"],
] as const) {
  test(`drives and resets the selected ${label.toLowerCase()} on generated terrain`, async ({
    page,
  }, info) => {
    test.setTimeout(155_000);
    if (process.env.SCENURGY_NO_GAMEPADS === "1")
      await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/games.html?game=drive");
    await page.getByLabel("Vehicle type", { exact: true }).selectOption(model);
    if (model === "russia/vaz-2105")
      await page.getByLabel(label, { exact: true }).selectOption({ label: "VAZ-2106 · шампань" });
    if (model === "russia/vaz-2114")
      await page
        .getByLabel(label, { exact: true })
        .selectOption({ label: "VAZ-2115 · серебристая" });
    if (model === "vehicles/motorcycle")
      await page.getByLabel(label, { exact: true }).selectOption({ label: "Gorse · Scrambler" });
    if (model === "star-wars/juggernaut")
      await expect(page.getByRole("radio", { name: /^Field/u })).toBeChecked();
    await page.getByRole("radio", { name: /^Field/u }).check();
    await page.getByLabel(label + " geometry").selectOption("eco");
    await page.getByLabel("Passengers", { exact: true }).selectOption("1");
    await page.getByRole("button", { name: "Start driving", exact: true }).click();
    const canvas = page.getByLabel("Driving viewport");
    const alert = page.getByRole("alert");
    await Promise.race([
      expect(canvas)
        .toHaveAttribute("data-ready", "true", { timeout: 100_000 })
        .catch(async (error: unknown) => {
          const status = (await page.getByRole("status").allTextContents()).join(" ");
          throw new Error("The generated drive did not start: " + status, { cause: error });
        }),
      alert.waitFor({ timeout: 105_000 }).then(async () => {
        throw Error((await alert.innerText()) || "Could not start driving");
      }),
    ]);
    await expect(canvas).toHaveAttribute("data-vehicle-model", model);
    await expect(canvas).toHaveAttribute("data-occupants", "2");
    const start = await canvas.getAttribute("data-position");
    const heading = Number(await canvas.getAttribute("data-heading"));
    await canvas.focus();
    await page.keyboard.down("KeyW");
    try {
      await expect
        .poll(async () => Number(await canvas.getAttribute("data-speed-kmh")), {
          timeout: 22_000,
        })
        .toBeGreaterThan(3);
      await page.keyboard.down("KeyD");
      await expect
        .poll(async () => Math.abs(Number(await canvas.getAttribute("data-heading")) - heading), {
          timeout: 14_000,
        })
        .toBeGreaterThan(0.06);
    } finally {
      await page.keyboard.up("KeyD");
      await page.keyboard.up("KeyW");
    }
    await expect(canvas).not.toHaveAttribute("data-position", start ?? "");
    await info.attach(label.toLowerCase() + "-drive", {
      body: JSON.stringify(
        await canvas.evaluate((el) =>
          el instanceof HTMLCanvasElement ? Object.fromEntries(Object.entries(el.dataset)) : {},
        ),
      ),
      contentType: "application/json",
    });
    await page.keyboard.press("KeyC");
    await expect(canvas).toHaveAttribute("data-camera", "Cockpit", { timeout: 10_000 });
    // The global shortcut resets even while the cursor is captured. Verify
    // motion really stopped, not just an already-zero cosmetic value.
    await page.keyboard.press("KeyR");
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-speed-kmh")))
      .toBeLessThan(0.35);
    await expect(canvas).toHaveAttribute("data-vehicle-damage", "0.00000");
    if (model === "star-wars/juggernaut") {
      await canvas.focus();
      await page.keyboard.press("KeyF");
      await expect(canvas).toHaveAttribute("data-camera", "Deck");
      await expect(canvas).toHaveAttribute("data-boarding-door", "1.0000", { timeout: 16000 });
      await page.keyboard.down("KeyW");
      try {
        await expect
          .poll(async () => Number(await canvas.getAttribute("data-deck-metres")), {
            timeout: 18000,
          })
          .toBeGreaterThan(3);
      } finally {
        await page.keyboard.up("KeyW");
      }
      await page.keyboard.press("KeyF");
      await expect(canvas).toHaveAttribute("data-camera", "Chase", { timeout: 16000 });
      await expect(canvas).toHaveAttribute("data-boarding-door", "0.0000");
    }
    expect(errors).toEqual([]);
  });
}
