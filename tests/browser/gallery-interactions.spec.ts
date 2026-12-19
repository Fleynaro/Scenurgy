import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";

/** @param page - Real Models workbench. @param model - Installed card and preset.
 * @returns Live controls and a native canvas witness. Count real build messages
 * without changing request data, worker execution, transfers or return values. */
async function workbench(page: Page, model: string) {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.addInitScript(() => {
    const method = Object.getOwnPropertyDescriptor(Worker.prototype, "postMessage")
      ?.value as Worker["postMessage"];
    Worker.prototype.postMessage = new Proxy(method, {
      apply(original, worker, args: unknown[]) {
        const task = args[0];
        if (task && typeof task === "object" && "kind" in task && task.kind === "build")
          performance.mark("gallery-build-request");
        Reflect.apply(original, worker, args);
      },
    });
  });
  await page.goto("/models.html?model=" + model);
  const canvas = page.getByLabel("3D model");
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await ready();
  const builds = () =>
    page.evaluate(() => performance.getEntriesByName("gallery-build-request").length);
  const resident = await builds();
  expect(resident).toBeGreaterThan(0);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const current = page.getByLabel("Current position");
  async function settled(fraction: number) {
    await expect(page.locator(".interaction-card")).toHaveAttribute("data-moving", "false", {
      timeout: 15000,
    });
    await expect(current).toHaveAttribute("data-current", String(fraction));
  }
  async function frame() {
    await ready();
    const pixels = await canvas.evaluate((el) =>
      el instanceof HTMLCanvasElement ? el.toDataURL() : "",
    );
    expect(pixels.length).toBeGreaterThan(2500);
    return createHash("sha256").update(pixels).digest("hex");
  }
  return {
    button,
    current,
    settled,
    frame,
    noRebuild: async () => {
      expect(await builds()).toBe(resident);
    },
  };
}

test("resident road lights dim independently without a second vehicle build", async ({
  page,
}, info) => {
  const { button, settled, noRebuild, frame } = await workbench(page, "vehicles%2Fmodern-car");
  await page.getByLabel("Camera angle").selectOption("front");
  await button("Interact").click();
  const select = page.getByLabel("Control", { exact: true });
  async function light(label: string) {
    const option = select.locator("option").filter({ hasText: label });
    await expect(option).toHaveCount(1);
    const value = await option.getAttribute("value");
    if (!value) throw Error("Missing electrical address");
    await select.selectOption(value);
  }
  const slider = page.getByLabel("Target position");
  await light("Headlights");
  const samples = new Set<string>();
  for (const percent of [0, 35, 100]) {
    await slider.fill(String(percent));
    await settled(percent / 100);
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    samples.add(await frame());
    await page
      .getByLabel("3D model")
      .screenshot({ path: info.outputPath("head-" + String(percent) + ".jpg") });
  }
  expect(samples.size).toBe(3);
  await light("Left turn signals");
  await slider.fill("26");
  await settled(0.26);
  await light("Right turn signals");
  await settled(1);
  await light("Reversing lights");
  await settled(0);
  await slider.fill("67");
  await settled(0.67);
  await light("Headlights");
  await settled(1);
  await light("Left turn signals");
  await settled(0.26);
  await noRebuild();
});

test("live bulkheads use independent occurrence paths and one retained model", async ({
  page,
}, info) => {
  const { button, settled, frame, noRebuild } = await workbench(
    page,
    "levels%2Flayout&preset=Independent+bulkheads",
  );
  await button("Interact").click();
  const choice = page.getByLabel("Control", { exact: true });
  await expect(choice.locator("option")).toHaveCount(2);
  await expect(choice.locator("option:checked")).toContainText("alpha");
  await settled(0);
  const bothShut = await frame();
  await button("Open").click();
  await settled(1);
  const firstOpen = await frame();
  expect(firstOpen).not.toBe(bothShut);
  await choice.selectOption({ index: 1 });
  await expect(choice.locator("option:checked")).toContainText("beta");
  await settled(0);
  await page.getByLabel("Target position").fill("45");
  await settled(0.45);
  expect(await frame()).not.toBe(firstOpen);
  await page.screenshot({ path: info.outputPath("bulkheads-100-45.png") });
  await choice.selectOption({ index: 0 });
  await settled(1);
  await button("Close").click();
  await settled(0);
  await choice.selectOption({ index: 1 });
  await settled(0.45);
  await button("Close").click();
  await settled(0);
  expect(await frame()).toBe(bothShut);
  await noRebuild();
});

test("hangar travel, stop, neutral and flight preserve pose and guard the damage snapshot", async ({
  page,
}, info) => {
  const { button, current, settled, frame, noRebuild } = await workbench(
    page,
    "star-wars%2Fvenator",
  );
  await page.getByLabel("Camera angle").selectOption("top");
  await button("Interact").click();
  await settled(0);
  const original = await frame();
  await button("Open").click();
  await expect
    .poll(async () => Number(await current.getAttribute("data-current")))
    .toBeGreaterThan(0);
  await button("Stop").click();
  const stopped = Number(await current.getAttribute("data-current"));
  expect(stopped).toBeGreaterThan(0);
  expect(stopped).toBeLessThan(1);
  await settled(stopped);
  // Stop may land just above half travel. A rounded controlled value of
  // "50" would swallow the next explicit request for exactly 50%.
  const thumb = await page.getByLabel("Target position").inputValue();
  expect(Number(thumb)).toBeCloseTo(stopped * 100, 8);
  expect(await frame()).not.toBe(original);
  await page.getByLabel("Target position").fill("50");
  await settled(0.5);
  await page.screenshot({ path: info.outputPath("hangar-half.png") });
  await button("Parameters").click();
  await expect(page.getByLabel("Hangar opening value")).toHaveValue("0");
  await page.getByLabel("Rendering quality").selectOption("hd");
  await button("Contextual scene").click();
  await button("Interact").click();
  await settled(0.5);
  const toolbar = page.getByLabel("Mesh LOD", { exact: true });
  await button("Flight mode").click();
  await expect(toolbar).not.toBeVisible();
  const damage = page.getByLabel("Enable damage");
  await expect(damage).toBeDisabled();
  await button("Interact").click();
  await settled(0.5);
  await button("Return all to Initial to enable damage").click();
  await settled(0);
  await expect(damage).toBeEnabled();
  await noRebuild();
  await damage.check();
  await expect(page.locator(".flight")).toHaveAttribute("data-damage", "armed", { timeout: 25000 });
  await expect(page.getByText(/locked to the damage snapshot/u)).toBeVisible();
  await damage.uncheck();
  await expect(page.getByText(/locked to the damage snapshot/u)).toBeVisible();
  await button("Reset damage").click();
  await settled(0);
  await page.getByLabel("Target position").fill("25");
  await settled(0.25);
  await button("Exit flight").click();
  await settled(0.25);
  await noRebuild();
  // A different tessellation of this same instance may carry the gesture.
  // An explicit rebuild of an unchanged recipe is a fresh instance instead.
  await button("Parameters").click();
  await page.getByLabel("Live update").uncheck();
  await button("Interact").click();
  const status = page.locator(".stage-info[data-triangles]");
  const before = await status.getAttribute("data-triangles");
  await toolbar.press("ArrowDown");
  await expect(toolbar).toHaveValue("mid");
  await expect
    .poll(() => status.getAttribute("data-triangles"), { timeout: 25000 })
    .not.toBe(before);
  await settled(0.25);
  await button("Parameters").click();
  await button("Regenerate").click();
  await expect(button("Regenerate")).toBeEnabled({ timeout: 25000 });
  await button("Interact").click();
  await settled(0);
});

test("ordinary non-interactive assets expose no inert control in either view", async ({ page }) => {
  const { button, noRebuild } = await workbench(page, "indoor-props%2Fbowl");
  await expect(button("Interact")).toHaveCount(0);
  await button("Flight mode").click();
  await expect(page.locator(".flight")).toBeVisible();
  await expect(button("Interact")).toHaveCount(0);
  await noRebuild();
});

test("named lift destinations drive the installed cabin and allow a mid-trip hold", async ({
  page,
}, info) => {
  const { button, current, settled, frame, noRebuild } = await workbench(
    page,
    "star-wars%2Fjedi-temple-lift",
  );
  await button("Interact").click();
  const destination = page.getByLabel("Destination", { exact: true });
  await expect(page.getByLabel("Target position")).toHaveCount(0);
  await expect(destination).toHaveValue("lower");
  await settled(0);
  const lower = await frame();
  await page.screenshot({ path: info.outputPath("lift-lower.png") });
  await destination.selectOption("upper");
  await expect
    .poll(async () => Number(await current.getAttribute("data-current")))
    .toBeGreaterThan(0);
  await button("Stop").click();
  const held = Number(await current.getAttribute("data-current"));
  expect(held).toBeGreaterThan(0);
  expect(held).toBeLessThan(1);
  await settled(held);
  await expect(destination.locator("option:checked")).toContainText("Stopped");
  await page.screenshot({ path: info.outputPath("lift-held.png") });
  await destination.selectOption("upper");
  await settled(1);
  expect(await frame()).not.toBe(lower);
  await page.screenshot({ path: info.outputPath("lift-upper.png") });
  await button("Initial · Lower landing").click();
  await settled(0);
  expect(await frame()).toBe(lower);
  await noRebuild();
});

test("car hood and trunk open independently on one resident model", async ({ page }, info) => {
  const { button, settled, frame, noRebuild } = await workbench(page, "vehicles%2Fmodern-car");
  await page.getByLabel("Camera angle").selectOption("top");
  await page.getByLabel("Rendering quality").selectOption("hd");
  await button("Interact").click();
  const control = page.getByLabel("Control", { exact: true });
  const select = async (label: RegExp) => {
    const option = control.locator("option").filter({ hasText: label });
    await expect(option).toHaveCount(1);
    const id = await option.getAttribute("value");
    if (!id) throw new Error("Missing control address");
    await control.selectOption(id);
  };
  const repaint = async () => {
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    return frame();
  };
  await select(/hood|bonnet/i);
  await settled(0);
  const closed = await repaint();
  await button("Open").click();
  await settled(1);
  const exposedBay = await repaint();
  expect(exposedBay).not.toBe(closed);
  await select(/trunk|boot/i);
  await settled(0);
  await button("Open").click();
  await settled(1);
  const bothOpen = await repaint();
  expect(bothOpen).not.toBe(exposedBay);
  expect(bothOpen).not.toBe(closed);
  await page.getByLabel("3D model").screenshot({ path: info.outputPath("car-bays-hd.png") });
  await page.getByLabel("Camera angle").selectOption("perspective");
  await repaint();
  await page.getByLabel("3D model").screenshot({ path: info.outputPath("car-open-hd.png") });
  await page.getByLabel("Camera angle").selectOption("top");
  await select(/hood|bonnet/i);
  await settled(1);
  await button("Close").click();
  await settled(0);
  await select(/trunk|boot/i);
  await settled(1);
  await button("Close").click();
  await settled(0);
  expect(await repaint()).toBe(closed);
  await noRebuild();
});

test("desk lamp power switches the retained lens and scene illumination", async ({
  page,
}, info) => {
  const { button, settled, frame, noRebuild } = await workbench(page, "indoor-props%2Fdesk-lamp");
  await button("Interact").click();
  await settled(1);
  const lit = await frame();
  const canvas = page.getByLabel("3D model");
  // Sample nonoverlapping model pixels, excluding the gallery DOM.
  const samples = () =>
    canvas.evaluate(async (el) => {
      if (!(el instanceof HTMLCanvasElement)) throw Error("Missing model framebuffer");
      const img = new Image();
      img.src = el.toDataURL();
      await img.decode();
      const pixel = document.createElement("canvas");
      pixel.width = img.width;
      pixel.height = img.height;
      const ctx = pixel.getContext("2d");
      if (!ctx) throw Error("Missing sample target");
      ctx.drawImage(img, 0, 0);
      return [
        [0.662, 0.41, 0.012],
        [0.62, 0.795, 0.041],
      ].map(([x, y, size]) => {
        if (x === undefined || y === undefined || size === undefined) throw Error("Missing region");
        const { data } = ctx.getImageData(
          Math.floor(pixel.width * (x - size)),
          Math.floor(pixel.height * (y - size)),
          Math.floor(pixel.width * size * 2),
          Math.floor(pixel.height * size * 2),
        );
        let brightness = 0;
        for (let i = 0; i < data.length; i += 4)
          brightness += ((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0)) / 3;
        return brightness / (data.length / 4);
      });
    });
  const [litLens = 0, litDesk = 0] = await samples();
  await canvas.screenshot({ path: info.outputPath("desk-lamp-on.png"), animations: "disabled" });
  const power = page.getByLabel("Target position", { exact: true });
  await power.fill("40");
  await settled(0.4);
  const [partialLens = 0, partialDesk = 0] = await samples();
  await button("Turn off").click();
  await settled(0);
  expect(await frame()).not.toBe(lit);
  const [offLens = 0, offDesk = 0] = await samples();
  expect(litLens - offLens).toBeGreaterThan(4);
  expect(litDesk - offDesk).toBeGreaterThan(18);
  expect(partialLens).toBeGreaterThan(offLens);
  expect(partialDesk).toBeGreaterThan(offDesk);
  expect(partialDesk).toBeLessThan(litDesk);
  await canvas.screenshot({ path: info.outputPath("desk-lamp-off.png"), animations: "disabled" });
  await button("Turn on").click();
  await settled(1);
  expect(await frame()).toBe(lit);
  await noRebuild();
});

test("burner and grouped pendant circuits switch in place without darkening other heads", async ({
  page,
}, info) => {
  // One flame is transient. Four pendant diffusers are permanent glass linked
  // in two circuits. Both use the same retained player and signed-off budget.
  for (const [id, count] of [
    ["oil-lamp", 1],
    ["pendant-light", 2],
  ] as const) {
    const { button, settled, frame, noRebuild } = await workbench(page, "indoor-props%2F" + id);
    await button("Interact").click();
    await settled(1);
    const switchLight = (on: boolean) =>
      id === "oil-lamp"
        ? page.getByLabel("Destination", { exact: true }).selectOption(on ? "on" : "off")
        : button(on ? "Turn on" : "Turn off").click();
    const control = page.getByLabel("Control", { exact: true });
    const canvas = page.getByLabel("3D model");
    const states = new Set<string>([await frame()]);
    const pick = async (i: number) => {
      if (count === 2) {
        await expect(control.locator("option")).toHaveCount(2);
        await control.selectOption({ index: i });
      }
    };
    await canvas.screenshot({ path: info.outputPath(id + "-on.png") });
    for (let i = 0; i < count; i++) {
      await pick(i);
      await settled(1);
      await switchLight(false);
      await settled(0);
      states.add(await frame());
      await canvas.screenshot({ path: info.outputPath(id + "-off-" + String(i) + ".png") });
    }
    expect(states.size).toBe(count + 1);
    for (let i = count - 1; i >= 0; i--) {
      await pick(i);
      await settled(0);
      await switchLight(true);
      await settled(1);
      expect(await frame()).toBe([...states][i]);
    }
    await noRebuild();
  }
});

test("abacus counts beads on one real row without rebuilding another", async ({ page }, info) => {
  const { button, settled, frame, noRebuild } = await workbench(page, "indoor-props%2Fabacus");
  await button("Interact").click();
  const row = page.getByLabel("Control", { exact: true });
  const count = page.getByLabel("Destination", { exact: true });
  await expect(row.locator("option")).toHaveCount(7);
  await settled(0.3);
  const start = await frame();
  await count.selectOption("stop.10");
  await settled(1);
  const allLeft = await frame();
  expect(allLeft).not.toBe(start);
  await page.screenshot({ path: info.outputPath("abacus-ten.png") });
  await row.selectOption({ index: 1 });
  await settled(0.5);
  await expect(count).toHaveValue("stop.5");
  await row.selectOption({ index: 0 });
  await settled(1);
  await count.selectOption("stop.0");
  await settled(0);
  expect(await frame()).not.toBe(allLeft);
  await button("Initial · 3").click();
  await settled(0.3);
  expect(await frame()).toBe(start);
  await noRebuild();
});

for (const id of ["tabletop-chest", "curtain", "notebook"]) {
  test(
    "retained household fittings: " + id + " opens and returns without a rebuild",
    async ({ page }, info) => {
      const { button, settled, frame, noRebuild } = await workbench(page, "indoor-props%2F" + id);
      await button("Interact").click();
      await settled(0);
      const shut = await frame();
      await button("Open").click();
      await settled(1);
      expect(await frame()).not.toBe(shut);
      await page.screenshot({ path: info.outputPath(id + "-open.png") });
      await button("Close").click();
      await settled(0);
      expect(await frame()).toBe(shut);
      await noRebuild();
    },
  );
}

test("escape pod hatches retain their stock from closed to open and back", async ({
  page,
}, info) => {
  const { button, settled, frame, noRebuild } = await workbench(
    page,
    "star-wars%2Finvisible-hand-escape-pod-hatch&preset=Docked",
  );
  await button("Interact").click();
  await expect(page.getByText("Escape hatch", { exact: true })).toBeVisible();
  await settled(0);
  const closed = await frame();
  await page
    .getByLabel("3D model")
    .screenshot({ path: info.outputPath("escape-hatch-closed.png") });
  await button("Open").click();
  await settled(1);
  expect(await frame()).not.toBe(closed);
  await page.getByLabel("3D model").screenshot({ path: info.outputPath("escape-hatch-open.png") });
  await button("Close").click();
  await settled(0);
  expect(await frame()).toBe(closed);
  await noRebuild();
});

test("Jedi Temple approach banks operate independently on the actual viewport", async ({
  page,
}, info) => {
  const { button, settled, frame, noRebuild } = await workbench(
    page,
    "star-wars%2Fjedi-temple-flight-aperture",
  );
  await button("Interact").click();
  const control = page.getByLabel("Control", { exact: true });
  await expect(control.locator("option:checked")).toContainText("Port approach lights");
  await settled(1);
  const both = await frame();
  await page.getByLabel("Destination").selectOption("off");
  await settled(0);
  expect(await frame()).not.toBe(both);
  await page.getByLabel("3D model").screenshot({ path: info.outputPath("port-out.png") });
  await control.selectOption({ index: 1 });
  await settled(1);
  await expect(control.locator("option:checked")).toContainText("Starboard approach lights");
  await control.selectOption({ index: 0 });
  await page.getByLabel("Destination").selectOption("on");
  await settled(1);
  expect(await frame()).toBe(both);
  await noRebuild();
});

test("surveyed service lift stops select lower, middle and upper on a retained car", async ({
  page,
}) => {
  const { button, settled, frame, noRebuild } = await workbench(
    page,
    "star-wars%2Finvisible-hand-turbolift-shaft&preset=Sealed+three-stop+travel",
  );
  await button("Interact").click();
  const destination = page.getByLabel("Destination", { exact: true });
  await expect(destination).toHaveValue("deck-2");
  await settled(0.5);
  const middle = await frame();
  await destination.selectOption("upper");
  await settled(1);
  expect(await frame()).not.toBe(middle);
  await destination.selectOption("lower");
  await settled(0);
  expect(await frame()).not.toBe(middle);
  await destination.selectOption("deck-2");
  await settled(0.5);
  expect(await frame()).toBe(middle);
  await noRebuild();
});

test("car side doors open independently without a new Gallery build", async ({ page }, info) => {
  const { button, settled, frame, noRebuild } = await workbench(page, "vehicles%2Fmodern-car");
  const camera = page.getByLabel("Camera angle");
  await camera.selectOption("top");
  await page.getByLabel("Rendering quality").selectOption("hd");
  await button("Interact").click();
  const control = page.getByLabel("Control", { exact: true });
  await expect(
    control.locator("option").filter({ hasText: /^(Hood|Trunk|(Front|Rear) (left|right) door)$/ }),
  ).toHaveCount(6);
  const read = async () => {
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    return frame();
  };
  const closed = await read();
  const poses = new Set([closed]);
  const doors = ["Front right door", "Rear right door", "Front left door", "Rear left door"];
  const canvas = page.getByLabel("3D model");
  for (const label of doors) {
    await control.selectOption({ label });
    await settled(0);
    await button("Open").click();
    await settled(1);
    poses.add(await read());
  }
  expect(poses.size).toBe(5);
  await canvas.screenshot({ path: info.outputPath("car-doors-top-hd.png") });
  for (const angle of ["front", "back", "left", "right", "perspective"]) {
    await camera.selectOption(angle);
    await read();
    await canvas.screenshot({ path: info.outputPath("car-doors-" + angle + "-hd.png") });
  }
  await camera.selectOption("top");
  for (const label of [...doors].reverse()) {
    await control.selectOption({ label });
    await settled(1);
    await button("Close").click();
    await settled(0);
  }
  expect(await read()).toBe(closed);
  await noRebuild();
});

test("washing machine door and drum have independent motion on the retained appliance", async ({
  page,
}, info) => {
  const { button, settled, frame, noRebuild } = await workbench(
    page,
    "indoor-props%2Fwashing-machine",
  );
  await button("Interact").click();
  const choice = page.getByLabel("Control", { exact: true });
  const choose = async (label: string) => {
    const index = (await choice.locator("option").allTextContents()).findIndex((s) =>
      s.includes(label),
    );
    expect(index).toBeGreaterThanOrEqual(0);
    await choice.selectOption({ index });
  };
  const adjust = (value: number) => page.getByLabel("Target position").fill(String(value));
  await choose("Loading door");
  await settled(0);
  const closed = await frame();
  await adjust(100);
  await settled(1);
  const open = await frame();
  expect(open).not.toBe(closed);
  await choose("Drum rotation");
  await adjust(25);
  await settled(0.25);
  expect(await frame()).not.toBe(open);
  await choose("Detergent drawer");
  await adjust(86);
  await settled(0.86);
  await page.screenshot({ path: info.outputPath("household-washer.jpg"), quality: 90 });
  await choose("Loading door");
  await settled(1);
  await noRebuild();
});

test("car running gear composes steering, rolling and suspension on retained geometry", async ({
  page,
}, info) => {
  const { button, settled, frame, noRebuild } = await workbench(page, "vehicles%2Fmodern-car");
  await page.getByLabel("Camera angle").selectOption("right");
  await button("Interact").click();
  const control = page.getByLabel("Control", { exact: true });
  const read = async () => {
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    return frame();
  };
  const poses = new Set([await read()]);
  for (const [label, action] of [
    [/Roll wheels/, "360°"],
    [/Steer$/, "Right"],
    [/frontRight.*Wheel travel/, "Compress"],
  ] as const) {
    const option = control.locator("option").filter({ hasText: label });
    await expect(option).toHaveCount(1);
    const value = await option.getAttribute("value");
    if (!value) throw Error("Missing running gear control");
    await control.selectOption(value);
    if (action === "360°") {
      // A complete revolution looks like the bind pose. Check a real
      // intermediate position before exercising the endpoint and rewind.
      const slider = page.getByLabel("Target position");
      await slider.fill("25");
      await settled(0.25);
      const quarter = await read();
      await button(action).click();
      await settled(1);
      expect(await read()).not.toBe(quarter);
      await slider.fill("25");
      await settled(0.25);
    } else {
      await button(action).click();
      await settled(1);
    }
    poses.add(await read());
  }
  expect(poses.size).toBe(4);
  await page.getByLabel("3D model").screenshot({ path: info.outputPath("wheel-side.jpg") });
  await page.getByLabel("Camera angle").selectOption("perspective");
  await read();
  await page.getByLabel("3D model").screenshot({ path: info.outputPath("wheel-perspective.jpg") });
  await noRebuild();
});

test("Invisible Hand moves both telescoping hangar doors from Interact without rebuilding", async ({
  page,
}, info) => {
  const { button, settled, frame, noRebuild } = await workbench(page, "star-wars%2Finvisible-hand");
  await page.getByLabel("Camera angle").selectOption("left");
  await button("Interact").click();
  const control = page.getByLabel("Control", { exact: true });
  await control.selectOption({ label: "Hangar doors" });
  await settled(1);
  const open = await frame();
  await page.screenshot({ path: info.outputPath("hangar-open.png") });
  await button("Close").click();
  await settled(0);
  expect(await frame()).not.toBe(open);
  await page.screenshot({ path: info.outputPath("hangar-closed.png") });
  await page.getByLabel("Target position").fill("50");
  await settled(0.5);
  await button("Open").click();
  await settled(1);
  await control.selectOption({ label: "Running lights" });
  await settled(1);
  const lit = await frame();
  await page.getByLabel("Target position").fill("0");
  await settled(0);
  await expect.poll(frame).not.toBe(lit);
  const dark = await frame();
  await page.screenshot({ path: info.outputPath("running-lights-off.png") });
  await page.getByLabel("Target position").fill("100");
  await settled(1);
  await expect.poll(frame).not.toBe(dark);
  await page.screenshot({ path: info.outputPath("running-lights-restored.png") });
  await control.selectOption({ label: "engines / Engine power" });
  await noRebuild();
});
