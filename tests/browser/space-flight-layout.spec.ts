import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("live fleet glides through a stationary turn, cockpit and control remap", async ({ page }, info) => {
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
  await expect(scheme).toHaveValue("squadrons", budget);
  await page.getByRole("button", { name: "Fleet battle" }).click();
  await expect(page.getByLabel("Capitals per side")).toHaveValue("2");
  // The hangar follows the previously selected pilot's faction (X-wing by
  // default); request the Republic explicitly before selecting ARC-170.
  await page.getByLabel("Era", { exact: true }).selectOption("republic");
  await page.getByLabel("Your faction").selectOption("republic");
  await page.getByLabel("Pilot ship").selectOption("star-wars/arc-170");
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
  await page.keyboard.down("Space");
  await expect(canvas).toHaveAttribute("data-drive-mode", "boost", budget);
  await expect.poll(() => metric("speed-mps"), budget).toBeGreaterThan(4);
  await page.keyboard.up("Space");
  await page.keyboard.down("KeyS");
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await page.keyboard.up("KeyS");
  const anchor = await state();
  if (await canvas.evaluate((node) => node.ownerDocument.pointerLockElement === node)) {
    await canvas.dispatchEvent("mousemove", { movementX: -50, movementY: 0 });
  } else {
    await page.mouse.move(580, 335);
    await page.mouse.down();
    await page.mouse.move(530, 335, { steps: 3 });
    await page.mouse.up();
  }
  await expect.poll(async () => Math.abs((await state()).yaw - anchor.yaw), budget).toBeGreaterThan(0.02);
  const turned = await state();
  const before = anchor.position?.split(",").map(Number) ?? [];
  const after = turned.position?.split(",").map(Number) ?? [];
  expect(before).toHaveLength(3);
  expect(after).toHaveLength(3);
  const stationaryDrift = Math.hypot(...after.map((metres, i) => metres - (before[i] ?? NaN)));
  // Exact contact-free stopping and steering is tested in space-motion.
  // In the live fleet another hull can still push a braked craft slightly.
  expect(stationaryDrift).toBeLessThan(0.05);
  expect(turned.speed).toBe("0.000");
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
  await expect(scheme).toHaveValue("squadrons",budget);
  const paused = await state();
  const controls = page.locator(".space-controls-notes");
  await controls.locator("summary").click();
  await expect(controls.locator("li").filter({ hasText: "V / C · Change view" })).toBeVisible();
  await controls.locator("summary").click();
  await scheme.selectOption("legacy");
  await expect(scheme).toHaveValue("legacy");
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
  console.log("Integrated layout telemetry", { first, anchor, turned, stationaryDrift, paused, resumed: await state() });
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Exit",exact:true}).click();
  await expect(scheme).toHaveValue("legacy",budget);
  expect(errors).toEqual([]);
});

test("free flight keeps throttle, spends boost and drifts across an in-flight layout switch", async ({ page }, info) => {
  test.setTimeout(95000);
  const budget = { timeout: 12000 };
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
  await page.getByLabel("Resolution").selectOption("100");
  const scheme = page.getByLabel("Control scheme");
  await scheme.selectOption("squadrons");
  await page.getByRole("button", { name: "Start flight" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 55000 });
  const snap = () => canvas.evaluate((node) => ({
    throttle: Number(node.dataset.throttle), speed: Number(node.dataset.speedMps),
    charge: Number(node.dataset.boostCharge), mode: node.dataset.driveMode,
    heading: node.dataset.attitude?.split(",").map(Number),
    motion: node.dataset.velocity?.split(",").map(Number),
    position: node.dataset.position,
  }));
  await canvas.focus();
  await page.keyboard.down("KeyW");
  await expect(canvas).toHaveAttribute("data-throttle", "1.0000", budget);
  await page.keyboard.up("KeyW");
  const released = await snap();
  await expect.poll(async () => (await snap()).speed, budget).toBeGreaterThan(released.speed + 5);
  expect((await snap()).throttle).toBe(1);
  await page.keyboard.press("Space");
  await expect(canvas).toHaveAttribute("data-drive-mode", "boost", budget);
  await expect.poll(async () => (await snap()).charge, budget).toBeLessThan(0.93);
  await page.keyboard.press("Escape");
  await expect(scheme).toHaveValue("squadrons", budget);
  const paused = await snap();
  await scheme.selectOption("legacy");
  expect(await snap()).toEqual(paused);
  await page.getByRole("button", { name: "Continue flight" }).click();
  await expect(canvas).toHaveAttribute("data-paused", "false", budget);
  await page.keyboard.down("KeyX");
  await expect(canvas).toHaveAttribute("data-drive-mode", "drift", budget);
  const before = await snap();
  if (await canvas.evaluate((node) => node.ownerDocument.pointerLockElement === node)) {
    await canvas.dispatchEvent("mousemove", { movementX: -200, movementY: 0 });
  } else {
    await page.mouse.move(580, 335);
    await page.mouse.down();
    await page.mouse.move(380, 335);
    await page.mouse.up();
  }
  await expect.poll(async () => Math.abs((await snap()).heading?.[1] ?? 0), budget)
    .toBeGreaterThan(0.13);
  const slide = await snap();
  expect(slide.mode).toBe("drift");
  expect(slide.motion?.[0]).toBeCloseTo(before.motion?.[0] ?? NaN, 2);
  expect(slide.speed).toBeLessThan(before.speed);
  expect(slide.position).not.toBe(before.position);
  expect(slide.charge).toBe(before.charge);
  await expect(page.locator(".space-drive")).toContainText("drift", budget);
  const body = await page.screenshot({ type: "jpeg", quality: 96 });
  if (process.env.FLEET_FRAMES)
    await writeFile(process.env.FLEET_FRAMES + "/layout-drift.jpg", body);
  await info.attach("drift", { body, contentType: "image/jpeg" });
  await page.keyboard.up("KeyX");
  await expect.poll(async () => (await snap()).motion?.[0], budget).toBeGreaterThan(20);
  await page.keyboard.press("Digit1");
  await expect(canvas).toHaveAttribute("data-engine-power", "engines", budget);
  await expect.poll(async () => (await snap()).charge, budget).toBeGreaterThan(slide.charge);
  await page.keyboard.down("Space");
  await expect(canvas).toHaveAttribute("data-speed-mps", "0.000", budget);
  await page.keyboard.up("Space");
  expect((await snap()).throttle).toBe(0);
  console.log("Shared flight drive", { released, paused, before, slide, stop: await snap() });
  expect(errors).toEqual([]);
});
