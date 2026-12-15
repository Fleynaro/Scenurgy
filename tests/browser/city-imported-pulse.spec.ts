import { writeFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function values(canvas: Locator, attr: string) {
  const fields = (await canvas.getAttribute("data-" + attr))?.split(",").map(Number) ?? [];
  if (fields.some((v) => !Number.isFinite(v))) throw Error("Nonfinite native deck diagnostic");
  return fields;
}

async function orbit(page: Page, canvas: Locator, mx: number, my: number) {
  const box = await canvas.boundingBox();
  if (!box) throw Error("City viewport does not exist");
  const before = await canvas.getAttribute("data-view");
  if (await canvas.evaluate((node) => document.pointerLockElement === node)) {
    await canvas.dispatchEvent("mousemove", {
      movementX: mx,
      movementY: my,
      buttons: 0,
    });
  } else {
    const p = [box.x + box.width * (mx >= 0 ? 0.23 : 0.76), box.y + box.height * 0.5] as const;
    await page.mouse.move(...p);
    await page.mouse.down();
    await page.mouse.move(p[0] + mx, p[1] + my, { steps: 3 });
    await page.mouse.up();
  }
  if (mx || my)
    await expect(canvas)
      .not.toHaveAttribute("data-view", before ?? "", { timeout: 2400 })
      .catch(() => undefined);
}
/** Aim only by the real camera input. The known virtual beacon and the
 * live view vector are read-only geometry witnesses: no state injection. */
async function lineUp(page: Page, canvas: Locator) {
  const box = await canvas.boundingBox();
  if (!box) throw Error("City viewport does not exist");
  const samples: object[] = [];
  let signX = -1,
    signY = 1;
  let prev: { actualYaw: number; actualPitch: number; mx: number; my: number } | undefined;
  const wrap = (r: number) => Math.atan2(Math.sin(r), Math.cos(r));
  const hasBeacon = async () =>
    (await canvas.getAttribute("data-city-pulse-focus"))?.startsWith("pulse-beacon-") === true;
  for (let i = 0; i < 12; i++) {
    const target = await values(canvas, "city-pulse-aim"),
      ray = await values(canvas, "city-pulse-sight");
    if (target.length !== 3 || ray.length !== 6) throw Error("Missing live City sight/target");
    const [x = 0, y = 0, z = 0] = target,
      [a = 0, b = 0, c = 0, fx = 0, fy = 0, fz = 0] = ray;
    const dx = x - a,
      dy = y - b,
      dz = z - c;
    const actualYaw = Math.atan2(fx, fz),
      actualPitch = Math.atan2(-fy, Math.hypot(fx, fz));
    const focus = await canvas.getAttribute("data-city-pulse-focus");
    samples.push({ i, target, ray, focus, actualYaw, actualPitch });
    if (await hasBeacon()) {
      if (process.env.SCENURGY_CAPTURE_DIR)
        writeFileSync(
          process.env.SCENURGY_CAPTURE_DIR + "/sight.json",
          JSON.stringify(samples, null, 2),
        );
      return;
    }
    // Determine input sign from the engine's actual response; don't assume
    // the view renderer's yaw/tilt convention belongs to the test driver.
    if (prev && Math.abs(prev.mx) >= 8 && Math.abs(wrap(actualYaw - prev.actualYaw)) > 0.025)
      signX = Math.sign(wrap(actualYaw - prev.actualYaw) / prev.mx);
    if (prev && Math.abs(prev.my) >= 8 && Math.abs(actualPitch - prev.actualPitch) > 0.025)
      signY = Math.sign((actualPitch - prev.actualPitch) / prev.my);
    const yd = wrap(Math.atan2(dx, dz) - actualYaw);
    const pitch = Math.atan2(-dy, Math.hypot(dx, dz)) - actualPitch;
    const mx = Math.max(
      -140,
      Math.min(140, Math.round(((signX * yd) / (2 * Math.PI)) * box.width * 0.85)),
    );
    const my = Math.max(-85, Math.min(85, Math.round(((signY * pitch) / 2.3) * box.height * 1.15)));
    if (!mx && !my) break;
    prev = { actualYaw, actualPitch, mx, my };
    const before = await canvas.getAttribute("data-city-pulse-sight");
    await orbit(page, canvas, mx, my);
    await expect(canvas).not.toHaveAttribute("data-city-pulse-sight", before ?? "", {
      timeout: 3000,
    });
  }
  if (process.env.SCENURGY_CAPTURE_DIR)
    writeFileSync(
      process.env.SCENURGY_CAPTURE_DIR + "/sight.json",
      JSON.stringify(samples, null, 2),
    );
  await expect(canvas).toHaveAttribute("data-city-pulse-focus", /^pulse-beacon-/, {
    timeout: 3000,
  });
}

test("City Sandbox plays real imported motion, uses a fictional pulse, then hands off to a parked car", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({
      path: "tools/provider-fixtures/no-gamepads.js",
    });
  const started = performance.now();
  const marks: Record<string, number> = {};
  const cue = (name: string) => {
    marks[name] = (performance.now() - started) / 1000;
    const dir = process.env.SCENURGY_CAPTURE_DIR;
    if (dir) writeFileSync(dir + "/latest-cues.json", JSON.stringify(marks, null, 2) + "\n");
  };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/games.html");
  await page.getByRole("link", { name: "City sandbox" }).click();
  await page.getByRole("button", { name: "Start city sandbox" }).click();
  const canvas = page.getByLabel("Driving viewport");
  const startup = page.getByRole("alert");
  await Promise.race([
    expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 100_000 }),
    startup.waitFor({ timeout: 105_000 }).then(async () => {
      throw Error("City startup: " + (await startup.innerText()));
    }),
  ]);
  await expect(canvas).toHaveAttribute("data-city-motion", "relaxed-idle");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Paused", exact: true })).toBeVisible({
    timeout: 11000,
  });
  await page.getByLabel("World detail").selectOption("2");
  await page.getByLabel("World materials").selectOption("eco");
  await page.getByLabel("Render scale").selectOption("56");
  await page.getByRole("button", { name: "Apply graphics", exact: true }).click();
  await expect(page.getByText("Graphics applied.", { exact: true })).toBeVisible({
    timeout: 40000,
  });
  await page.getByRole("button", { name: "Continue driving", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-world-lod", "2");
  await expect(canvas).toHaveAttribute("data-material-tier", "eco");
  cue("ready");
  await canvas.focus();
  const smoke = process.env.SCENURGY_CITY_SMOKE === "1";
  if (!smoke) {
    const box = await canvas.boundingBox();
    if (!box) throw Error("Driving viewport unavailable");
    await orbit(page, canvas, Math.round(box.width * 0.45), 0);
    await page.keyboard.down("KeyW");
    try {
      await expect(canvas).toHaveAttribute("data-city-motion", "walk", {
        timeout: 7000,
      });
      cue("walk");
      await page.waitForTimeout(420);
      await page.keyboard.down("ShiftLeft");
      await expect(canvas).toHaveAttribute("data-city-motion", "run", {
        timeout: 7000,
      });
      cue("run");
      await page.waitForTimeout(650);
      await page.keyboard.down("KeyA");
      try {
        await expect(canvas).toHaveAttribute("data-city-motion", "run-left", {
          timeout: 8000,
        });
        cue("turn");
      } finally {
        await page.keyboard.up("KeyA");
      }
      await page.keyboard.press("Space");
      await expect(canvas).toHaveAttribute("data-city-motion", "running-leap", {
        timeout: 7000,
      });
      await expect(canvas).toHaveAttribute("data-city-footing", "air", {
        timeout: 7000,
      });
      cue("jump");
    } finally {
      await page.keyboard.up("KeyW");
      await page.keyboard.up("ShiftLeft");
    }

    await expect(canvas).not.toHaveAttribute("data-city-footing", "air", {
      timeout: 9500,
    });
    cue("land");
    await page.waitForTimeout(450);
    await page.keyboard.press("KeyR");
    await expect(canvas).toHaveAttribute("data-city-motion", "relaxed-idle");
  }
  expect(Number(await canvas.getAttribute("data-city-pulse-targets"))).toBeGreaterThan(0);
  // CDP starts with the physical pointer at (0,0). Prime it *before* doing
  // locked relative orbit so a later button event carries no artificial jump.
  const box = await canvas.boundingBox();
  if (!box) throw Error("City viewport does not exist");
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.keyboard.press("KeyQ");
  await expect(canvas).toHaveAttribute("data-city-pulse", "ready");
  await expect(canvas).toHaveAttribute("data-city-pulse-sight", /^-?\d/);
  cue("equipped");
  await lineUp(page, canvas);
  const locked = await canvas.evaluate((node) => document.pointerLockElement === node);
  const selected = await values(canvas, "city-pulse-sight");
  const trigger = locked && process.env.SCENURGY_CITY_ENTER !== "1" ? "click" : "Enter";
  if (trigger === "click") {
    await page.mouse.down();
    await page.mouse.up();
  } else await page.keyboard.press("Enter");
  await expect(canvas).toHaveAttribute("data-city-pulse-shots", "1", {
    timeout: 7000,
  });
  const contact = await canvas.getAttribute("data-city-pulse-impact");
  const released: unknown = JSON.parse(contact || "{}");
  if (process.env.SCENURGY_CAPTURE_DIR)
    writeFileSync(
      process.env.SCENURGY_CAPTURE_DIR + "/contact.json",
      JSON.stringify({ trigger, selected, released }, null, 2),
    );
  await expect(canvas).toHaveAttribute("data-city-pulse-hits", "1", {
    timeout: 7000,
  });
  await expect(page.getByText("Beacon hit", { exact: true })).toBeVisible();
  cue("hit");
  await page.waitForTimeout(720);
  if (smoke) {
    await expect(canvas).toHaveAttribute("data-city-pulse-cells", "3");
    expect(errors).toEqual([]);
    await info.attach("pulse-only-native", {
      body: JSON.stringify(
        await canvas.evaluate((node) =>
          node instanceof HTMLCanvasElement ? Object.fromEntries(Object.entries(node.dataset)) : {},
        ),
      ),
      contentType: "application/json",
    });
    return;
  }
  await expect(canvas).toHaveAttribute("data-city-pulse", "ready");
  await page.keyboard.press("KeyT");
  await expect(canvas).toHaveAttribute("data-city-pulse", "charge");
  await expect(canvas).toHaveAttribute("data-city-pulse-cells", "4");
  cue("recharged");
  await page.keyboard.press("Home");
  await page.keyboard.press("KeyF");
  await expect(canvas).toHaveAttribute("data-city-mode", "driving", {
    timeout: 15_000,
  });
  await expect(canvas).toHaveAttribute("data-city-pulse", "away");
  cue("seated");
  await expect(canvas).toHaveAttribute("data-occupants", "1");
  await page.keyboard.press("Enter");
  await page.keyboard.down("KeyW");
  try {
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-speed-kmh")), {
        timeout: 15_000,
      })
      .toBeGreaterThan(4);
  } finally {
    await page.keyboard.up("KeyW");
  }
  await expect(canvas).toHaveAttribute("data-city-pulse-shots", "1");
  cue("driving");
  await page.waitForTimeout(550);
  await page.keyboard.down("Space");
  try {
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-speed-kmh")), {
        timeout: 9000,
      })
      .toBeLessThan(1);
  } finally {
    await page.keyboard.up("Space");
  }
  await page.keyboard.press("KeyF");
  await expect(canvas).toHaveAttribute("data-city-mode", "walking", {
    timeout: 15000,
  });
  cue("exited");
  await page.waitForTimeout(580);
  cue("end");
  if (process.env.SCENURGY_CAPTURE_DIR)
    await writeFile(
      process.env.SCENURGY_CAPTURE_DIR + "/inputs.json",
      JSON.stringify(marks, null, 2) + "\n",
    );
  expect(errors).toEqual([]);
  await info.attach("imported-city-native", {
    body: JSON.stringify(
      await canvas.evaluate((node) =>
        node instanceof HTMLCanvasElement ? Object.fromEntries(Object.entries(node.dataset)) : {},
      ),
    ),
    contentType: "application/json",
  });
});
