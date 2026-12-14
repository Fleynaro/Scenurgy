import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// Exercise the real installed builder, worker picker and painted framebuffer.
// No script injection into the scene and no hardcoded surface identifiers.
async function inspect(page: Page, info: TestInfo, key = "star-wars/venator") {
  test.setTimeout(150_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const failures: string[] = [];
  page.on("pageerror", (err) => failures.push(err.message));
  await page.goto("/models.html?model=" + encodeURIComponent(key));
  const canvas = page.getByLabel("3D model");
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 40000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const range = page.getByRole("group", { name: "Flight mode" });
  const capture = async (file: string) => {
    await ready();
    const pending = page.waitForEvent("download");
    await button("Save PNG").click();
    const path = info.outputPath(file + ".png");
    await (await pending).saveAs(path);
    await info.attach(file, { path, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  };

  await ready();
  await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
  await ready();
  const original = await canvas.elementHandle();
  const amount = await page.locator(".stage-info").getAttribute("data-triangles");
  const enter = button("Flight mode");
  await enter.click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 30000 });
  await expect(page.getByRole("complementary", { name: "Model inspector" })).toBeHidden();
  await expect(canvas).toHaveAttribute("data-quality", "hd");
  await expect(range).toHaveAttribute("data-damage", "safe");
  await expect(page.getByLabel("Impact tool")).toHaveCount(0);
  const toggle = page.getByRole("checkbox", { name: "Enable damage" });
  const arm = async () => {
    await toggle.check();
    await expect(range).toHaveAttribute("data-damage", "armed", { timeout: 30000 });
  };
  return { button, canvas, range, capture, ready, original, amount, enter, failures, arm, toggle };
}

async function openFlight(page: Page, info: TestInfo) {
  const view = await inspect(page, info);
  await view.arm();
  return view;
}

test("flies, damages separate points, resets and exits without replacing the ordinary model", async ({
  page,
}, info) => {
  const { button, canvas, range, capture, ready, original, amount, enter, failures } =
    await openFlight(page, info);
  const clean = await capture("intact");

  // A paused flight can be examined before contact. A hit may not be
  // reported at launch, and oblique motion must not trigger Inspect.
  await page.getByLabel("Freeze on hit").check();
  await button("Pause effects").click();
  await canvas.click();
  await expect(range).toHaveAttribute("data-phase", "In flight");
  await expect(range).toHaveAttribute("data-hits", "0");
  await button("Advance one frame").click();
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-hits", "1", { timeout: 18000 });
  await expect(button("Resume effects")).toBeVisible({ timeout: 12000 });
  await expect(range).toHaveAttribute("data-pieces", /^[1-9]/);
  const first = Number(await range.getAttribute("data-removed"));
  expect(first).toBeGreaterThan(0);
  await capture("contact");
  await page.screenshot({ path: info.outputPath("flight.png") });

  await canvas.hover();
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -210);
  await capture("close");
  await button("Fit flight view").click();
  await page.getByLabel("Impact tool").selectOption("pulse");
  await page.getByLabel("Impact power").press("End");
  await page.getByLabel("Impact radius").press("End");
  await page.getByLabel("Gravity").check();
  await button("Resume effects").click();
  const size = await canvas.boundingBox();
  if (!size) throw Error("Missing flight canvas");
  await canvas.click({
    position: { x: size.width * 0.5 - size.height * 0.146, y: size.height * 0.642 },
  });
  await expect(range).toHaveAttribute("data-hits", "2", { timeout: 18000 });
  expect(Number(await range.getAttribute("data-removed"))).toBeGreaterThan(first);
  await expect(button("Resume effects")).toBeVisible({ timeout: 12000 });
  await capture("pulse");
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-pieces", "0", { timeout: 30000 });
  const scarred = await capture("persistent");
  expect(scarred).not.toBe(clean);
  await button("Move closer").click();
  await expect(range).toHaveAttribute("data-hits", "2");
  await button("Reset damage").click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 16000 });
  await expect(range).toHaveAttribute("data-damage", "armed", { timeout: 30000 });
  await expect(range).toHaveAttribute("data-pieces", "0");
  expect(await capture("reset")).toBe(clean);

  // No deferred arrival can mark the source after release.
  await button("Pause effects").click();
  await canvas.click();
  await expect(range).toHaveAttribute("data-phase", "In flight");
  await page.keyboard.press("Escape");
  await expect(enter).toBeVisible();
  await ready();
  await expect(page.locator(".stage-info")).toHaveAttribute("data-triangles", amount ?? "");
  expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(button("Wireframe")).toHaveAttribute("aria-pressed", "false");
  await enter.click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 15000 });
  await expect(range).toHaveAttribute("data-damage", "safe");
  await expect(page.getByLabel("Enable damage")).not.toBeChecked();
  await button("Exit flight").click();
  await expect(enter).toBeVisible();
  expect(failures).toEqual([]);
});

test("bends the current hull, revisits it with a wider contact, cuts the dent and restores the same HD frame", async ({
  page,
}, info) => {
  const { button, canvas, range, capture, failures } = await openFlight(page, info);
  const mode = page.getByLabel("Impact tool");
  const area = page.getByLabel("Contact area");
  const strength = page.getByLabel("Ram strength");
  const paused = () => expect(button("Resume effects")).toBeVisible({ timeout: 18000 });
  const checkDent = async (count: number) => {
    await expect(range).toHaveAttribute("data-dents", String(count), { timeout: 20000 });
    await paused();
    await expect(range).toHaveAttribute("data-pieces", "0");
    await expect(range).toHaveAttribute("data-removed", "0");
  };
  const close = async () => {
    await canvas.hover();
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, -210);
  };
  const intact = await capture("ram-intact");
  await close();
  // Aim on an oblique, patterned deck rather than an unmarked strip. Its
  // painted seams make the persistent deformation legible in the captures.
  const size = await canvas.boundingBox();
  if (!size) throw Error("Missing flight canvas");
  const position = { x: size.width * 0.5 - size.height * 0.293, y: size.height * 0.729 };
  const before = await capture("ram-before");
  await mode.selectOption("ram");
  await expect(page.getByLabel("Impact radius")).toBeHidden();
  await expect(area).toHaveValue("100");
  await strength.press("End");
  await expect(strength).toHaveValue("100");
  await page.getByLabel("Freeze on hit").check();
  await button("Pause effects").click();
  await canvas.click({ position });
  await expect(range).toHaveAttribute("data-phase", "In flight");
  for (let step = 0; step < 12; step++) await button("Advance one frame").click();
  await expect(range).toHaveAttribute("data-hits", "0");
  await capture("ram-approach");
  // In-flight edits must not turn a queued contact into an explosion.
  await mode.selectOption("pulse");
  await button("Resume effects").click();
  await checkDent(1);
  const first = await capture("ram-dent");
  expect(first).not.toBe(before);

  await mode.selectOption("ram");
  await expect(strength).toHaveValue("100");
  await strength.press("PageDown");
  await area.press("End");
  await expect(area).toHaveValue("400");
  await expect(strength).not.toHaveValue("100");
  await canvas.click({ position });
  await button("Resume effects").click();
  await checkDent(2);
  expect(await capture("ram-wide")).not.toBe(first);
  await page.screenshot({ path: info.outputPath("ram-ui.png") });

  await mode.selectOption("burst");
  await expect(page.getByLabel("Impact radius")).toHaveValue("125");
  await canvas.click({ position });
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-hits", "3", { timeout: 20000 });
  await paused();
  await expect(range).toHaveAttribute("data-pieces", /^[1-9]/);
  await expect(range).toHaveAttribute("data-removed", /^[1-9]/);
  await expect(range).toHaveAttribute("data-dents", "2");
  await capture("ram-mixed");
  await button("Fit flight view").click();
  expect(await capture("ram-whole")).not.toBe(intact);
  await button("Reset damage").click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 16000 });
  await expect(range).toHaveAttribute("data-damage", "armed", { timeout: 30000 });
  await expect(range).toHaveAttribute("data-dents", "0");
  expect(await capture("ram-reset")).toBe(intact);
  expect(failures).toEqual([]);
});

test("safe flight is the default; disarm cancels a paused approach without healing an accepted hit", async ({
  page,
}, info) => {
  const { range, canvas, toggle, button, capture, arm, failures } = await inspect(page, info);
  await expect(toggle).not.toBeChecked();
  const safe = await capture("safe");
  await canvas.click();
  await page.keyboard.press("Space");
  await button("Move closer").click();
  expect(await capture("free-flight")).not.toBe(safe);
  await expect(range).toHaveAttribute("data-hits", "0");
  await expect(range).toHaveAttribute("data-phase", "Ready");
  await expect(button("Reset damage")).toHaveCount(0);
  await button("Fit flight view").click();

  await arm();
  const armed = await capture("armed");
  await page.getByLabel("Freeze on hit").check();
  await button("Pause effects").click();
  await canvas.click();
  await expect(range).toHaveAttribute("data-phase", "In flight");
  await toggle.uncheck();
  await expect(range).toHaveAttribute("data-phase", "Ready");
  await expect(page.getByLabel("Impact tool")).toHaveCount(0);
  expect(await capture("cancelled")).toBe(armed);
  await arm();
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-hits", "0");
  await canvas.click();
  await expect(range).toHaveAttribute("data-hits", "1", { timeout: 18000 });
  await expect(button("Resume effects")).toBeVisible({ timeout: 12000 });
  const after = await capture("after");
  expect(after).not.toBe(armed);
  await toggle.uncheck();
  await canvas.click();
  await page.keyboard.press("Space");
  await expect(range).toHaveAttribute("data-phase", "Ready");
  expect(await capture("retained")).toBe(after);
  await arm();
  expect(await capture("retained-rearmed")).toBe(after);
  await toggle.uncheck();
  await button("Reset damage").click();
  await expect(range).toHaveAttribute("data-hits", "0");
  await expect(toggle).not.toBeChecked();
  expect(await capture("safe-reset")).toBe(safe);
  expect(failures).toEqual([]);
});

for (const key of ["levels/corridor", "characters/human"]) {
  test("flight without damage tools: " + key, async ({ page }, info) => {
    const { canvas, toggle, button, capture, range, original, failures } = await inspect(
      page,
      info,
      key,
    );
    await expect(toggle).toHaveCount(0);
    const before = await capture("overview");
    await canvas.click();
    await page.keyboard.press("Space");
    await button("Move closer").click();
    expect(await capture("closer")).not.toBe(before);
    await expect(range).toHaveAttribute("data-damage", "safe");
    await expect(range).toHaveAttribute("data-phase", "Ready");
    await expect(range).toHaveAttribute("data-hits", "0");
    await expect(button("Reset damage")).toHaveCount(0);
    await button("Exit flight").click();
    await expect(button("Flight mode")).toBeVisible();
    expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
    expect(failures).toEqual([]);
  });
}

test("the principal half drifts in zero gravity, later hits still pick it, and reset restores its pose", async ({
  page,
}, info) => {
  const { button, canvas, range, capture, failures, toggle } = await openFlight(page, info);
  const drift = async () => Number(await range.getAttribute("data-body-drift"));
  await expect(page.getByLabel("Gravity")).not.toBeChecked();
  await page.getByLabel("Freeze on hit").check();
  await expect(range).toHaveAttribute("data-body-drift", "0");
  const intact = await capture("recoil-intact");
  await canvas.click();
  await expect(range).toHaveAttribute("data-hits", "1", { timeout: 25000 });
  await expect(button("Resume effects")).toBeVisible({ timeout: 18000 });
  const frozen = await drift();
  const contact = await capture("recoil-contact");
  for (let frame = 0; frame < 12; frame++) await button("Advance one frame").click();
  await expect.poll(drift).toBeGreaterThan(frozen);
  expect(await capture("recoil-after-steps")).not.toBe(contact);
  await page.screenshot({ path: info.outputPath("recoil-flight.png") });

  // The camera uses scene-space rays, while the fracture worker still
  // stores the geometry in the hull's original coordinate frame.
  await button("Fit flight view").click();
  const size = await canvas.boundingBox();
  if (!size) throw Error("Missing flight canvas");
  await canvas.click({
    position: { x: size.width * 0.5 - size.height * 0.146, y: size.height * 0.642 },
  });
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-hits", "2", { timeout: 25000 });
  await expect(button("Resume effects")).toBeVisible({ timeout: 18000 });
  await toggle.uncheck();
  await button("Reset damage").click();
  await expect(range).toHaveAttribute("data-hits", "0");
  await expect(range).toHaveAttribute("data-body-drift", "0");
  await expect(toggle).not.toBeChecked();
  await button("Fit flight view").click();
  expect(await capture("recoil-reset")).toBe(intact);
  expect(failures).toEqual([]);
});
