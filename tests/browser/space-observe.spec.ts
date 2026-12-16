import { expect, test } from "@playwright/test";

test("watches an actual NPC fleet from Games, then returns to piloting", async ({ page }, info) => {
  test.setTimeout(155_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (/Unable to compile effect|SHADER ERROR/iu.test(e.text())) errors.push(e.text());
    if (process.env.FLEET_FRAMES && e.type() === "error") console.log(e.text());
  });
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  const metric = async (name: string) => Number(await canvas.getAttribute("data-" + name));
  const ready = async () => {
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 70_000 });
    await expect(canvas).toHaveAttribute("data-pixel-scale", "1.00");
  };
  const capture = async (name: string) => {
    if (!process.env.FLEET_FRAMES) return;
    const bytes = await page.screenshot({
      type: "jpeg",
      quality: 97,
      fullPage: name === "hangar",
      path: process.env.FLEET_FRAMES + "/" + name + ".jpg",
    });
    await info.attach(name, { body: bytes, contentType: "image/jpeg" });
    console.log(
      name,
      (await canvas.count()) ? await canvas.evaluate((c) => ({ ...c.dataset })) : "hangar",
    );
  };

  await page.goto("/games.html");
  await page.getByRole("link", { name: "Space flight" }).click();
  await click("Observe");
  await expect(page.getByLabel("Your faction")).toHaveCount(0);
  await expect(page.getByLabel("Pilot ship")).toHaveCount(0);
  await page.getByLabel("Era", { exact: true }).selectOption("empire");
  await page.getByLabel("Arena seed").fill("859");
  await page.getByLabel("Fighters per side").selectOption("3");
  await page.getByLabel("Include support craft").uncheck();
  await page.getByLabel("Materials").selectOption("hd");
  await page.getByLabel("Resolution").selectOption("100");
  await expect(page.locator(".battle-roster summary")).toContainText("10 ships");
  await capture("hangar");
  await click("Watch battle");
  await ready();
  await expect(canvas).toHaveAttribute("data-player", "");
  await expect(canvas).toHaveAttribute("data-faction", "");
  await expect(canvas).toHaveAttribute("data-seat", "false");
  await expect(canvas).toHaveAttribute("data-mode", "observe");
  await expect(canvas).toHaveAttribute("data-bodies", "10");
  await expect(
    page.locator(".game-instruments,.space-sight,.space-touch,.battle-marker"),
  ).toHaveCount(0);
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await expect(page.locator(".tv-count")).toHaveText(["5", "5"]);
  await expect(page.locator(".tv-name")).toHaveText(["Rebel Alliance", "Galactic Empire"]);
  await expect(page.getByRole("meter")).toHaveCount(4);
  // Real controls cannot steer a hidden player. The exchange counter must equal
  // all launches and slot zero must already be moving like the other capitals.
  await canvas.focus();
  await page.keyboard.down("KeyF");
  await page.keyboard.down("KeyW");
  try {
    await expect.poll(() => metric("npc-turns"), { timeout: 18_000 }).toBeGreaterThan(3);
    const at = await canvas.getAttribute("data-capital-offsets");
    await expect(canvas).not.toHaveAttribute("data-capital-offsets", at ?? "", { timeout: 8_000 });
    expect(await canvas.evaluate((c) => c.dataset.launches === c.dataset.npcTurns)).toBe(true);
    expect(await metric("queued")).toBeLessThanOrEqual(24);
    expect(await metric("cues")).toBeLessThanOrEqual(64);
  } finally {
    await page.keyboard.up("KeyF");
    await page.keyboard.up("KeyW");
  }
  await capture("fleet");
  // First transition is automatic. The next two exercise both manual entry
  // points and a real seat marker. No page-side clock or camera injection.
  await expect(canvas).toHaveAttribute("data-camera", "Capital", { timeout: 40_000 });
  const cast = (await canvas.getAttribute("data-cast"))?.split(",") ?? [];
  const flyby = cast[await metric("subject")];
  expect(flyby).toBeTruthy();
  await capture("capital");
  await click("Next shot");
  await expect(canvas).toHaveAttribute("data-camera", "Wing", { timeout: 8_000 });
  await capture("wing");
  const subject = await metric("subject");
  expect(cast[subject]).toBeTruthy();
  expect(cast[subject]).not.toBe(flyby);
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit", { timeout: 8_000 });
  expect(await metric("subject")).toBe(subject);
  expect((await canvas.getAttribute("data-display-lods"))?.split(",")[subject]).toBe("near");
  await capture("cockpit");
  await page.keyboard.press("KeyC");
  await expect(canvas).not.toHaveAttribute("data-camera", "Cockpit", { timeout: 8_000 });
  await capture("live");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Continue broadcast" })).toBeVisible();
  await expect(canvas).toHaveAttribute("data-paused", "true");
  const stamp = await metric("elapsed");
  const hulls = (await canvas.getAttribute("data-hulls"))?.split(",").map(Number) ?? [];
  const totals = [hulls.slice(0, 5), hulls.slice(5)].map((fleet) =>
    String(fleet.filter((v) => v > 0).length),
  );
  await expect(page.locator(".tv-count")).toHaveText(totals);
  await page.keyboard.press("KeyV");
  expect(await metric("elapsed")).toBe(stamp);
  await click("Reset");
  await expect(canvas).toHaveAttribute("data-npc-turns", "0");
  await expect(canvas).toHaveAttribute("data-shields", "1.000,1.000,1.000,1.000");
  await expect(canvas).toHaveAttribute("data-camera", "Fleet");
  await expect(page.locator(".tv-time")).toHaveText("00:00");
  await click("Continue broadcast");
  await expect.poll(() => metric("elapsed"), { timeout: 7_000 }).toBeGreaterThan(0);
  await click("Exit");
  await expect(page.locator(".tv-layer")).toHaveCount(0);
  await click("Free flight");
  await page.getByLabel("First nearby ship").selectOption("");
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await click("Start flight");
  await ready();
  await expect(canvas).toHaveAttribute("data-player", "x-wing");
  await expect(canvas).toHaveAttribute("data-camera", "Chase");
  await expect(page.locator(".tv-layer")).toHaveCount(0);
  await expect(page.locator(".game-instruments")).toBeVisible();
  await canvas.focus();
  await page.keyboard.down("KeyW");
  try {
    await expect.poll(() => metric("speed-mps"), { timeout: 7_000 }).toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("KeyW");
  }
  await capture("pilot");
  // Pilot flight owns pointer lock. Use the same Escape path as a player
  // before attempting the final toolbar click; Observe never owned the mouse.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Continue flight" })).toBeVisible();
  await expect(canvas).toHaveAttribute("data-paused", "true");
  await expect.poll(() => page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await click("Exit");
  await expect(canvas).toHaveCount(0);
  expect(errors).toEqual([]);
});
