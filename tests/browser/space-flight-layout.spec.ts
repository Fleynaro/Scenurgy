import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("live fleet does not spin in place and preserves the cockpit and pause controls", async ({ page }, info) => {
  test.setTimeout(105_000);
  const budget = { timeout: 12_000 };
  await page.setViewportSize({ width: 1152, height: 680 });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (/Unable to compile effect|SHADER ERROR/iu.test(e.text())) errors.push(e.text());
  });
  await page.goto("/games.html?game=space");
  const scheme = page.getByLabel("Control scheme");
  await expect(scheme).toHaveCount(0);
  await page.getByRole("button", { name: "Fleet battle" }).click();
  await expect(page.getByLabel("Capitals per side")).toHaveValue("2");
  // The hangar follows the previously selected pilot's faction (X-wing by
  // default); request the Republic explicitly before selecting ARC-170.
  await page.getByLabel("Era", { exact: true }).selectOption("republic");
  await page.getByLabel("Your faction").selectOption("republic");
  await page.getByLabel("Pilot ship").selectOption("star-wars/arc-170");
  const fighters = page.getByLabel("Fighters per side");
  await expect(fighters).toHaveValue("8");
  // Run the frame-sensitive cockpit checks on the explicitly compact fleet.
  await fighters.selectOption("6");
  await page.getByLabel("Ship geometry").selectOption("standard");
  await page.getByLabel("Materials").selectOption("hd");
  await page.getByLabel("Resolution").selectOption("100");
  const visual = () => page.screenshot({ type: "jpeg", quality: 97 });
  const capture = async (name: string, body: Buffer) => {
    if (process.env.FLEET_FRAMES)
      await writeFile(process.env.FLEET_FRAMES + "/layout-" + name + ".jpg", body);
    await info.attach(name, { body, contentType: "image/jpeg" });
  };
  const start = page.getByRole("button", { name: "Start battle" });
  await expect(start).toBeEnabled({ timeout: 18_000 });
  await start.click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  const metric = (name: string) => canvas.getAttribute("data-" + name).then(Number);
  const state = () =>
    canvas.evaluate((node) => ({
      position: node.dataset.position,
      yaw: Number(node.dataset.attitude?.split(",")[1]),
      offsets: node.dataset.capitalOffsets?.split(",").map(Number) ?? [],
      speed: node.dataset.speedMps,
    }));
  const startupError = page.getByRole("alert");
  await Promise.race([
    expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 67_000 }),
    startupError.waitFor({ state: "visible", timeout: 67_000 }).then(async () => {
      throw Error("Flight renderer: " + (await startupError.textContent()));
    }),
  ]);
  await expect(canvas).toHaveAttribute("data-seat", "true");
  await expect(page.locator("#space-hints")).toBeHidden();
  await expect(canvas).toHaveAccessibleDescription(/V \/ C · Change view/u);
  await expect(canvas).toHaveAttribute("data-bodies", "19");
  await expect(canvas).toHaveAttribute("data-engine-craft", "19");
  const first = await state();
  expect(first.offsets).toHaveLength(4);
  await canvas.focus();
  await page.keyboard.down("ShiftLeft");
  await expect(canvas).toHaveAttribute("data-drive-mode", "boost", budget);
  await expect.poll(() => metric("speed-mps"), budget).toBeGreaterThan(4);
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.down("KeyS");
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await page.keyboard.up("KeyS");
  const anchor = await state();
  await page.keyboard.down("KeyA");
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await page.keyboard.up("KeyA");
  const turned = await state();
  expect(turned.position).toBe(anchor.position);
  expect(turned.yaw).toBe(anchor.yaw);
  await expect
    .poll(async () => (await state()).offsets.filter((x,i) => Math.abs(x-(first.offsets[i]??x))>0.25).length, budget)
    .toBe(4);
  await expect.poll(() => metric("lit-moving-craft"), budget).toBeGreaterThanOrEqual(17);
  // Camera selection updates the HUD immediately, but a heavily loaded
  // canvas may skip render submissions. Fleet offsets here are published
  // by admitted renderer frames, not by the keyboard handler or each RAF.
  async function admittedFrames() {
    for (let i = 0; i < 2; i++) {
      const previous = (await state()).offsets.join(",");
      await expect.poll(async () => (await state()).offsets.join(","), budget).not.toBe(previous);
    }
  }
  const chase = await visual();
  await capture("chase", chase);
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit", budget);
  await admittedFrames();
  // Validate that pixels actually changed in the center/lower world view,
  // excluding the HUD labels. False positives from moving distant objects
  // are much smaller than an ARC-170 dashboard and canopy entering view.
  async function sampleWorld(frame: Buffer) {
    return page.evaluate(async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: "image/jpeg" }));
      const crop = new OffscreenCanvas(32, 12);
      const ctx = crop.getContext("2d");
      if (!ctx) throw Error("No screenshot decoder");
      ctx.drawImage(bitmap, bitmap.width * 0.20, bitmap.height * 0.67,
        bitmap.width * 0.60, bitmap.height * 0.14, 0, 0, crop.width, crop.height);
      bitmap.close();
      return Array.from(ctx.getImageData(0, 0, crop.width, crop.height).data);
    }, [...frame]);
  }
  const chasePixels = await sampleWorld(chase);
  let cockpit = await visual();
  await expect.poll(async () => {
    cockpit = await visual();
    const inside = await sampleWorld(cockpit);
    let changed = 0;
    for (let i = 0; i < inside.length; i += 4) {
      const diff = [0, 1, 2].reduce((d, k) => d + Math.abs((inside[i + k] ?? 0) - (chasePixels[i + k] ?? 0)), 0);
      if (diff > 100) changed++;
    }
    return changed / (inside.length / 4);
  }, budget).toBeGreaterThan(0.28);
  await capture("cockpit", cockpit);
  await page.keyboard.press("KeyC");
  await expect(canvas).toHaveAttribute("data-camera", "Nose", budget);
  await admittedFrames();
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-camera", "Chase", budget);
  await admittedFrames();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading",{name:"Paused"})).toBeVisible(budget);
  await expect(scheme).toHaveCount(0);
  const paused = await state();
  const controls = page.locator(".space-controls-notes");
  await controls.locator("summary").click();
  await expect(controls.locator("li").filter({ hasText: "V / C · Change view" })).toBeVisible();
  await controls.locator("summary").click();
  expect(await state()).toEqual(paused);
  await capture("classic", await visual());
  await page.getByRole("button",{name:"Continue flight"}).click();
  await expect(canvas).toHaveAttribute("data-paused","false",budget);
  await page.keyboard.down("Space");
  await page.keyboard.down("ShiftLeft");
  await expect.poll(async () => (await state()).offsets.join(","), budget).not.toBe(paused.offsets.join(","));
  await expect(canvas).toHaveAttribute("data-drive-mode","stopped");
  await page.keyboard.up("Space");
  await expect(canvas).toHaveAttribute("data-drive-mode","boost",budget);
  await expect.poll(() => metric("speed-mps"),budget).toBeGreaterThan(1);
  await page.keyboard.up("ShiftLeft");
  console.log("Integrated layout telemetry", { first, anchor, turned, paused, resumed: await state() });
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Exit",exact:true}).click();
  await expect(page.getByRole("button", { name: "Fleet battle" })).toBeVisible(budget);
  await expect(scheme).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Classic SpaceSim exposes held Shift boost, coasting, braking and reserve recharge", async ({ page }, info) => {
  test.setTimeout(75_000);
  const budget = { timeout: 12_000 };
  await page.setViewportSize({ width: 1152, height: 680 });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.addInitScript(() => {
    if (location.protocol !== "about:") localStorage.setItem("scenurgy.games.space.controls.v1", "squadrons");
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html?game=space");
  const scheme = page.getByLabel("Control scheme");
  await expect(scheme).toHaveCount(0);
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await page.getByLabel("First nearby ship").selectOption("");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("standard");
  await page.getByLabel("Materials").selectOption("hd");
  await page.getByLabel("Resolution").selectOption("100");
  await page.getByRole("button", { name: "Start flight" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 55_000 });
  const metric = (name: string) => canvas.getAttribute("data-" + name).then(Number);
  const gauge = page.getByRole("meter", { name: "Boost reserve" });
  await expect(gauge).toHaveAttribute("aria-valuenow", "100");
  await canvas.focus();
  await page.keyboard.down("KeyW");
  await expect.poll(() => metric("speed-mps"), budget).toBeGreaterThan(12);
  await page.keyboard.up("KeyW");
  await expect(canvas).toHaveAttribute("data-throttle", "0.0000", budget);
  const coasting = await canvas.getAttribute("data-speed-mps");
  const before = await canvas.getAttribute("data-position");
  await expect.poll(() => canvas.getAttribute("data-position"), budget).not.toBe(before);
  expect(await canvas.getAttribute("data-speed-mps")).toBe(coasting);
  await page.keyboard.down("ShiftLeft");
  await expect(canvas).toHaveAttribute("data-drive-mode", "boost", budget);
  await expect.poll(() => metric("boost-charge"), budget).toBeLessThan(0.92);
  await expect.poll(() => metric("speed-mps"), budget).toBeGreaterThan(Number(coasting) + 10);
  await expect(gauge).not.toHaveAttribute("aria-valuenow", "100");
  const body = await page.screenshot({ type: "jpeg", quality: 96 });
  if (process.env.FLEET_FRAMES) await writeFile(process.env.FLEET_FRAMES + "/classic-boost.jpg", body);
  await info.attach("Classic boost reserve", { body, contentType: "image/jpeg" });
  await expect(gauge).toHaveAttribute("aria-valuenow", "0", { timeout: 18_000 });
  await expect(canvas).toHaveAttribute("data-drive-mode", "cruise", budget);
  const exhaustedAt = await canvas.getAttribute("data-position");
  await expect.poll(() => canvas.getAttribute("data-position"), budget).not.toBe(exhaustedAt);
  expect(await metric("boost-charge")).toBe(0);
  await page.keyboard.up("ShiftLeft");
  await expect(canvas).toHaveAttribute("data-drive-mode", "cruise", budget);
  const released = await metric("boost-charge");
  await expect.poll(() => metric("boost-charge"), budget).toBeGreaterThan(released + 0.015);
  await page.keyboard.down("Space");
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await page.keyboard.up("Space");
  const zero = {
    at: await canvas.getAttribute("data-position"),
    facing: await canvas.getAttribute("data-attitude"),
  };
  const aim = async () => {
    if (await canvas.evaluate((node) => node.ownerDocument.pointerLockElement === node)) {
      await canvas.dispatchEvent("mousemove", { movementX: -125, movementY: 20 });
    } else {
      await page.mouse.move(580, 335);
      await page.mouse.down();
      await page.mouse.move(455, 355, { steps: 3 });
      await page.mouse.up();
    }
  };
  await page.keyboard.down("KeyZ");
  await aim();
  await page.keyboard.up("KeyZ");
  await page.keyboard.down("Space");
  await aim();
  await page.keyboard.up("Space");
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  expect(await canvas.getAttribute("data-position")).toBe(zero.at);
  expect(await canvas.getAttribute("data-attitude")).toBe(zero.facing);
  await aim();
  await expect.poll(() => metric("speed-mps"), budget).toBeGreaterThan(0.08);
  await expect.poll(() => canvas.getAttribute("data-attitude"), budget).not.toBe(zero.facing);
  expect(await metric("speed-mps")).toBeLessThanOrEqual(2);
  expect(await metric("throttle")).toBe(0);
  expect(await canvas.getAttribute("data-position")).not.toBe(zero.at);
  const nudge = await page.screenshot({ type: "jpeg", quality: 96 });
  if (process.env.FLEET_FRAMES) await writeFile(process.env.FLEET_FRAMES + "/classic-steer.jpg", nudge);
  await info.attach("Classic forward assist", { body: nudge, contentType: "image/jpeg" });
  await page.keyboard.down("KeyS");
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await page.keyboard.up("KeyS");
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit", budget);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible(budget);
  await expect(scheme).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("powered Alt roll drains the boost meter while the Classic camera stays level", async ({ page }, info) => {
  test.setTimeout(65_000);
  const budget = { timeout: 12_000 };
  await page.setViewportSize({ width: 1152, height: 680 });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html?game=space");
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await page.getByLabel("First nearby ship").selectOption("");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("standard");
  await page.getByLabel("Materials").selectOption("hd");
  await page.getByRole("button", { name: "Start flight" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  const boost = page.getByRole("meter", { name: "Boost reserve" });
  const value = (key: string) => canvas.getAttribute("data-" + key).then(Number);
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 48_000 });
  await canvas.focus();
  await page.keyboard.down("Alt");
  await expect(canvas).toHaveAttribute("data-auto-roll", "false", budget);
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await expect(boost).toHaveAttribute("aria-valuenow", "100");
  await page.keyboard.up("Alt");
  await page.keyboard.down("KeyW");
  await expect.poll(() => value("speed-mps"), budget).toBeGreaterThan(25);
  await page.keyboard.up("KeyW");
  await expect(canvas).toHaveAttribute("data-drive-mode", "cruise", budget);
  const speed = await value("speed-mps");
  const viewBank = await value("screen-bank");
  await page.keyboard.down("Alt");
  await expect(canvas).toHaveAttribute("data-auto-roll", "true", budget);
  await expect.poll(() => value("hull-bank"), budget).toBeGreaterThan(0.65);
  expect(await value("screen-bank")).toBeCloseTo(viewBank, 3);
  expect(await value("speed-mps")).toBe(speed);
  await expect(boost).not.toHaveAttribute("aria-valuenow", "100");
  await expect(page.locator(".space-drive")).toContainText("powered roll");
  const frame = await page.screenshot({ type: "jpeg", quality: 96 });
  if (process.env.FLEET_FRAMES) await writeFile(process.env.FLEET_FRAMES + "/classic-alt-roll.jpg", frame);
  await info.attach("Powered roll with level chase view", { body: frame, contentType: "image/jpeg" });
  await page.keyboard.up("Alt");
  await expect(canvas).toHaveAttribute("data-auto-roll", "false", budget);
  expect(await value("screen-bank")).toBeCloseTo(viewBank, 3);
  const hull = await value("hull-bank");
  const before = await canvas.getAttribute("data-position");
  await expect.poll(() => canvas.getAttribute("data-position"), budget).not.toBe(before);
  expect(await value("hull-bank")).toBeCloseTo(hull, 3);
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit", budget);
  await page.keyboard.down("Alt");
  await expect.poll(() => value("hull-bank"), budget).toBeGreaterThan(hull + 0.35);
  expect(await value("screen-bank")).toBeCloseTo(viewBank, 3);
  // Real KeyboardEvents include altKey on Space while Alt remains down.
  await page.keyboard.down("Space");
  await expect(canvas).toHaveAttribute("data-auto-roll", "false", budget);
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await page.keyboard.up("Space");
  await page.keyboard.up("Alt");
  expect(errors).toEqual([]);
});
