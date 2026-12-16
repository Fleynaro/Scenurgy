import { expect, test } from "@playwright/test";

for (const [era, side, model, planet, seed] of [
  ["republic", "republic", "arc-170", "coruscant", 321],
  ["empire", "rebels", "x-wing", "scarif", 859],
] as const) {
  test("flies the " + era + " fleet in the actual hangar", async ({ page }, info) => {
    test.setTimeout(115000);
    await page.setViewportSize({ width: 1366, height: 768 });
    if (process.env.SCENURGY_NO_GAMEPADS === "1")
      await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    const errors: string[] = [];
    if (process.env.FLEET_FRAMES) {
      page.on("pageerror", (e) => {
        console.log("Failed:", e.message);
      });
      page.on("console", (e) => {
        if (e.type() === "error") console.log("Console:", e.text());
      });
    }
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (/Unable to compile effect|SHADER ERROR/iu.test(e.text())) errors.push(e.text());
    });
    let game = page;
    if (era === "republic") {
      await page.goto("/games.html");
      await page.getByRole("link", { name: "Space flight" }).click();
    } else {
      await page.goto("/models.html?model=" + encodeURIComponent("star-wars/" + model));
      const open = page.getByRole("button", { name: "Space flight", exact: true });
      await expect(open).toBeEnabled({ timeout: 45000 });
      const tab = page.waitForEvent("popup");
      await open.click();
      game = await tab;
      game.on("pageerror", (e) => errors.push(e.message));
      game.on("console", (e) => {
        if (/Unable to compile effect|SHADER ERROR/iu.test(e.text())) errors.push(e.text());
      });
      await expect(game.getByLabel("Pilot ship")).toHaveValue("star-wars/" + model);
    }
    await game.getByRole("button", { name: "Fleet battle" }).click();
    await game.getByLabel("Era", { exact: true }).selectOption(era);
    await game.getByLabel("Your faction").selectOption(side);
    await game.getByLabel("Pilot ship").selectOption("star-wars/" + model);
    await game.getByLabel("Planet", { exact: true }).selectOption(planet);
    await game.getByLabel("Arena seed").fill(String(seed));
    await game.getByLabel("Fighters per side").selectOption("6");
    await game.getByLabel("Ship geometry").selectOption("standard");
    await game.getByLabel("Materials").selectOption("hd");
    await game.getByLabel("Resolution").selectOption("100");
    const capture = async (name: string) => {
      const bytes = await game.screenshot({
        type: "jpeg",
        quality: 97,
        fullPage: name === "hangar",
        ...(process.env.FLEET_FRAMES && {
          path: process.env.FLEET_FRAMES + "/" + era + "-" + name + ".jpg",
        }),
      });
      await info.attach(name, { body: bytes, contentType: "image/jpeg" });
    };
    const start = game.getByRole("button", { name: "Start battle" });
    await expect(start).toBeEnabled({ timeout: 20000 });
    await capture("hangar");
    if (process.env.FLEET_FRAMES) console.log("Launch:", era, model, planet);
    await start.click();
    const canvas = game.getByLabel("Space flight viewport", { exact: true });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 72000 });
    if (process.env.FLEET_FRAMES) console.log("Ready:", era, model, planet);
    await expect(canvas).toHaveAttribute("data-pixel-scale", "1.00");
    await expect(canvas).toHaveAttribute("data-era", era);
    await expect(canvas).toHaveAttribute("data-faction", side);
    await expect(canvas).toHaveAttribute("data-planet", planet);
    await expect(canvas).toHaveAttribute("data-bodies", "19");
    await expect(canvas).toHaveAttribute("data-player", model);
    await expect(game.locator(".battle-field")).toHaveCount(4);
    await expect(game.locator(".battle-marker")).toHaveCount(18);
    const metric = async (name: string) => Number(await canvas.getAttribute("data-" + name));
    await expect.poll(async () => metric("npc-turns"), { timeout: 18000 }).toBeGreaterThan(3);
    await capture("opening");
    await expect.poll(async () => metric("fields"), { timeout: 30000 }).toBeGreaterThan(0);
    const capitals = async () => (await canvas.getAttribute("data-capital-offsets") ?? "")
      .split(",").map(Number);
    const firstOffsets = await capitals();
    expect(firstOffsets).toHaveLength(4);
    await expect.poll(async () => {
      const latest = await capitals();
      return latest.length === 4 && latest.every((x, i) => Math.abs(x - (firstOffsets[i] ?? x)) > 1);
    }, { timeout: 12000 }).toBe(true);
    // 18 authored NPC circuits in the default stage, one stationary player.
    await expect(canvas).toHaveAttribute("data-engine-craft", "19");
    await expect.poll(async () => metric("lit-moving-craft")).toBeGreaterThanOrEqual(17);
    await capture("field");
    await canvas.focus();
    const before = (await metric("launches")) - (await metric("npc-turns"));
    await game.keyboard.down("KeyW");
    await game.keyboard.down("KeyF");
    try {
      await expect
        .poll(async () => (await metric("launches")) - (await metric("npc-turns")), {
          timeout: 13000,
        })
        .toBeGreaterThan(before);
      await expect.poll(async () => metric("speed-mps"), { timeout: 7000 }).toBeGreaterThan(0);
      await capture("flight");
    } finally {
      await game.keyboard.up("KeyF");
      await game.keyboard.up("KeyW");
    }
    await game.keyboard.press("KeyC");
    await expect(canvas).toHaveAttribute("data-camera", "Cockpit", { timeout: 8000 });
    await capture("cockpit");
    expect(await metric("queued")).toBeLessThanOrEqual(24);
    expect(await metric("cues")).toBeLessThanOrEqual(64);
    expect(await metric("hits")).toBeGreaterThan(0);
    console.log(
      "Fleet telemetry",
      await canvas.evaluate((c) =>
        Object.fromEntries(Object.entries((c as HTMLCanvasElement).dataset)),
      ),
    );
    await game.keyboard.press("Escape");
    await expect(game.getByRole("button", { name: "Continue flight" })).toBeVisible({
      timeout: 7000,
    });
    await game.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(canvas).toHaveAttribute("data-npc-turns", "0");
    await expect(canvas).toHaveAttribute("data-shields", "1.000,1.000,1.000,1.000");
    await game.getByRole("button", { name: "Exit", exact: true }).click();
    await expect(game.locator(".battle-overlay")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
