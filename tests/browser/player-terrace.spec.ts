import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

async function centre(status: Locator) {
  const [x, y, z] = (await status.getAttribute("data-walk-centre"))?.split(",").map(Number) ?? [];
  if (x === undefined || y === undefined || z === undefined || ![x, y, z].every(Number.isFinite))
    throw Error("Missing ground position");
  return [x, y, z] as const;
}

function holdKey(page: Page) {
  // Watch every paint rather than waiting a fixed time. Even on a slow
  // renderer all motion must come from the same bounded native controller.
  return async function until(key: "w" | "a" | "s" | "d", axis: 0 | 2, target: number) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ axis, target, sign }) => {
          const coordinate = document
            .querySelector<HTMLElement>("#status")
            ?.dataset.walkCentre?.split(",")[axis];
          return Number(coordinate) * sign >= target * sign;
        },
        { axis, target, sign: key === "w" || key === "d" ? 1 : -1 },
        { polling: "raf", timeout: 23000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
  };
}

/** Exercise the shipped form and exact catalog dispatch. No test pack, generated mesh,
 * camera coordinates or application globals are injected into either page. */
test("walk the registered stairs into rock and recover at the same eye after a cold save", async ({
  page,
  context,
}, info) => {
  test.setTimeout(135000);
  await page.goto("/world.html");
  const kind = page.getByRole("combobox", { name: "World type" });
  await expect(kind).toHaveValue("terrain");
  await kind.selectOption({ label: "Terraced passages" });
  await page.getByLabel("World seed").fill("70032");
  await page.getByLabel("Passage access").selectOption("Upper floor (−4.50 m)");
  await page.getByLabel("Path length (m)").selectOption("8");
  await page.getByLabel("Clear width (m)").selectOption("3");
  const status = page.getByRole("status", { name: "World status" });
  await page.getByRole("button", { name: "Generate world" }).click();
  await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-source", "fresh");
  await expect(status).toHaveAttribute("data-owners", "4");
  await expect(status).toHaveAttribute("data-transfers", "1");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-contact-bodies", "5");
  await expect(status).toHaveAttribute("data-witness", /^[0-9a-f]{64}$/u);
  const witness = await status.getAttribute("data-witness");
  if (!witness) throw Error("Missing grounded witness");
  const world = await status.getAttribute("data-world-id"),
    timeline = await status.getAttribute("data-timeline"),
    triangles = await status.getAttribute("data-triangles");
  if (!world || !timeline || !triangles) throw Error("Missing terrace evidence");
  expect(Number(triangles)).toBeGreaterThan(0);
  // Source availability and the attached, post-render draw count have
  // different meanings. Only a real reduction on this installed owner counts.
  await expect(status).toHaveAttribute("data-terrace-detail", "patches", { timeout: 15000 });
  const compact = await status.getAttribute("data-resident-triangles"),
    contact = await status.getAttribute("data-contact-revision"),
    solids = await status.getAttribute("data-contact-triangles");
  if (!compact || !contact || !solids) throw Error("No live detail evidence");
  expect(Number(compact)).toBeGreaterThan(0);
  expect(Number(compact)).toBeLessThan(Number(triangles));
  const held = async (tier: "cells" | "patches") => {
    await expect(status).toHaveAttribute("data-terrace-detail", tier);
    await expect(status).toHaveAttribute(
      "data-resident-triangles",
      tier === "cells" ? triangles : compact,
    );
    await expect(status).toHaveAttribute("data-triangles", triangles);
    await expect(status).toHaveAttribute("data-contact-revision", contact);
    await expect(status).toHaveAttribute("data-contact-triangles", solids);
    await expect(status).toHaveAttribute("data-contact-bodies", "5");
    await expect(status).toHaveAttribute("data-witness", witness);
    await expect(status).toHaveAttribute("data-walk-mode", "walking");
    await expect(status).toHaveAttribute("data-collision-ready", "true");
  };
  const canvas = page.getByLabel("Generated terraced passages");
  await canvas.screenshot({ path: info.outputPath("overview.png") });
  for (const angle of ["Entrance", "Stairs", "Upper landing", "Rock entrance", "Inside passage"]) {
    await page.getByRole("button", { name: "View " + angle, exact: true }).click();
    await expect(status).toHaveAttribute("data-angle", angle);
    await canvas.screenshot({ path: info.outputPath(angle + ".png") });
  }
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-walk-mode", "walking");
  const start = await centre(status);
  await held("patches");
  const until = holdKey(page);
  await until("w", 0, start[0] + 5.3);
  await until("a", 2, start[2] - 3.35);
  await until("w", 0, start[0] + 13.6);
  expect((await centre(status))[1]).toBeCloseTo(start[1] + 3, 4);
  await canvas.screenshot({ path: info.outputPath("walking-landing.png") });
  await until("a", 2, start[2] - 4.35);
  await until("w", 0, start[0] + 22.9);
  await held("cells");
  // Back through the real upper aperture, then forwards again without
  // leaving the grounded observer, resetting it or changing the contact set.
  await until("s", 0, start[0] + 15);
  await held("patches");
  expect((await centre(status))[1]).toBeCloseTo(start[1] + 3, 4);
  await canvas.screenshot({ path: info.outputPath("walking-reverse.png") });
  await until("w", 0, start[0] + 22.9);
  await held("cells");
  const inside = await centre(status);
  expect(inside[1]).toBeCloseTo(start[1] + 3, 4);
  await canvas.screenshot({ path: info.outputPath("walking-under-rock.png") });
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect(canvas).toBeHidden();
  await expect(
    page.getByRole("group", { name: "Walking controls", includeHidden: true }),
  ).toHaveCount(0);
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(status).not.toHaveAttribute("data-contact-revision", /.+/u);
  await expect(status).not.toHaveAttribute("data-resident-triangles", /.+/u);
  await page.close();
  const cold = await context.newPage();
  try {
    await cold.goto("/");
    await cold.getByRole("link", { name: "Continue" }).click();
    const reopened = cold.getByRole("status", { name: "World status" });
    await expect(reopened).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
    await expect(reopened).toHaveAttribute("data-world-source", "restored");
    await expect(reopened).toHaveAttribute("data-world-id", world);
    await expect(reopened).not.toHaveAttribute("data-timeline", timeline);
    await expect(reopened).toHaveAttribute("data-triangles", triangles);
    await expect(reopened).toHaveAttribute("data-transfers", "1");
    await expect(reopened).toHaveAttribute("data-world-revision", "1");
    await expect(reopened).toHaveAttribute("data-witness", witness);
    await expect(reopened).toHaveAttribute("data-contact-bodies", "5");
    await expect(reopened).toHaveAttribute("data-walk-mode", "walking");
    await expect(reopened).toHaveAttribute("data-terrace-detail", "cells", { timeout: 15000 });
    await expect(reopened).toHaveAttribute("data-resident-triangles", triangles);
    const resumed = await centre(reopened);
    for (const i of [0, 1, 2] as const) expect(resumed[i]).toBeCloseTo(inside[i], 4);
    await cold.getByRole("button", { name: "Inspect from outside", exact: true }).click();
    await cold.getByRole("button", { name: "View Entrance", exact: true }).click();
    await expect(reopened).toHaveAttribute("data-angle", "Entrance");
    await expect(reopened).toHaveAttribute("data-terrace-detail", "patches");
    await expect(reopened).toHaveAttribute("data-resident-triangles", compact);
    await cold.getByRole("button", { name: "Close world" }).click();
  } finally {
    await cold.close();
  }
});

test("the terrace orbit still opens without a native backend, but walking does not", async ({
  page,
}) => {
  await page.route(/\.wasm(?:\?|$)/u, (route) => route.abort("failed"));
  await page.goto("/world.html");
  await page
    .getByRole("combobox", { name: "World type" })
    .selectOption({ label: "Terraced passages" });
  await page.getByLabel("World seed").fill("31632");
  await page.getByLabel("Passage access").selectOption("Street level");
  await page.getByRole("button", { name: "Generate world" }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(status).toHaveAttribute("data-walk-mode", "unavailable");
  await expect(status).toHaveAttribute("data-terrace-detail", "patches", { timeout: 15000 });
  await expect(status).not.toHaveAttribute("data-contact-revision", /.+/u);
  await expect(page.getByRole("button", { name: "Walk on ground" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save checkpoint" })).toBeEnabled();
  await page.getByRole("button", { name: "Close world" }).click();
});

/** A different seed, handedness, width and camera aspect. Read only the centre
 * of actual composited frames, not camera IDs or a procedural material label. */
test("a portrait walker sees sky before the roof, textured cover inside and the exit behind", async ({
  page,
}, info) => {
  test.setTimeout(135000);
  await page.setViewportSize({ width: 412, height: 890 });
  await page.goto("/world.html");
  await page
    .getByRole("combobox", { name: "World type" })
    .selectOption({ label: "Terraced passages" });
  await page.getByLabel("World seed").fill("42769");
  await page.getByLabel("Passage access").selectOption("Upper floor (+1.75 m)");
  await page.getByLabel("Path length (m)").selectOption("6.5");
  await page.getByLabel("Clear width (m)").selectOption("2.5");
  await page.getByRole("button", { name: "Generate world" }).click();
  const status = page.getByRole("status", { name: "World status" });
  const canvas = page.getByLabel("Generated terraced passages");
  await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
  for (const angle of ["Entrance", "Stairs"])
    await page.getByRole("button", { name: "View " + angle, exact: true }).click();
  expect((await sample("Stairs", 0.47)).span).toBeGreaterThan(8);
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-walk-mode", "walking");
  const [x, y, z] = await centre(status),
    until = holdKey(page);
  await until("w", 0, x + 5.3);
  await until("a", 2, z - 3.35);
  await until("w", 0, x + 13.6);
  await until("d", 2, z + 1.6);
  await until("w", 0, x + 22.2);
  expect((await centre(status))[1]).toBeCloseTo(y + 3, 4);
  await until("s", 0, x + 20.65);
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw Error("No visible viewport");
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2;
  async function drag(dx: number, dy: number) {
    await page.mouse.move(cx - dx / 2, cy - dy / 2);
    await page.mouse.down();
    await page.mouse.move(cx + dx / 2, cy + dy / 2, { steps: 5 });
    await page.mouse.up();
  }
  async function sample(name: string, upper = 0.38) {
    const png = await canvas.screenshot({ path: info.outputPath(name + ".png") });
    return page.evaluate(
      async ({ data, upper }) => {
        const image = new Image();
        image.src = "data:image/png;base64," + data;
        await image.decode();
        const patch = document.createElement("canvas");
        patch.width = patch.height = 64;
        const context = patch.getContext("2d");
        if (!context) throw Error("Missing sample context");
        context.drawImage(
          image,
          image.width * 0.42,
          image.height * upper,
          image.width * 0.16,
          image.height * 0.16,
          0,
          0,
          64,
          64,
        );
        const rgba = context.getImageData(0, 0, 64, 64).data;
        const levels = [];
        let sky = 0;
        for (let i = 0; i < rgba.length; i += 4) {
          const r = Number(rgba[i]),
            g = Number(rgba[i + 1]),
            b = Number(rgba[i + 2]);
          levels.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
          if (b - r > 38 && b > 130) sky++;
        }
        levels.sort((a, b) => a - b);
        return { blue: sky / levels.length, span: Number(levels[3891]) - Number(levels[204]) };
      },
      { data: png.toString("base64"), upper },
    );
  }
  async function upward(name: string) {
    // The grounded observer receives .004 radians per CSS pixel.
    await drag(0, -310);
    await page.waitForFunction(
      () => Number(document.querySelector<HTMLElement>("#status")?.dataset.walkPitch) > 1.2,
    );
    const result = await sample(name);
    await drag(0, 310);
    await page.waitForFunction(
      () =>
        Math.abs(Number(document.querySelector<HTMLElement>("#status")?.dataset.walkPitch)) < 0.02,
    );
    return result;
  }
  expect((await upward("open-roof")).blue).toBeGreaterThan(0.9);
  await until("w", 0, x + 26.5);
  const inside = await centre(status),
    cover = await upward("closed-roof");
  expect(cover.blue).toBeLessThan(0.02);
  // Plain swatches on the same roof gave a 5th–95th percentile span of 1.2.
  expect(cover.span).toBeGreaterThan(5);
  for (let i = 0; i < 4; i++) await drag(Math.PI / 0.016, 0);
  await page.waitForFunction(
    () => Math.abs(Number(document.querySelector<HTMLElement>("#status")?.dataset.walkYaw)) > 3.1,
  );
  expect((await sample("look-out")).span).toBeGreaterThan(45);
  expect(await centre(status)).toEqual(inside);
  await page.getByRole("button", { name: "Close world" }).click();
});

// Gate only the optional import. Never substitute app code, mesh or contact
// replies. Match Vite source URLs and content-hashed Rollup chunks.
const optimisation = /\/terrace-camera(?:\.ts|-[\w-]+\.js)(?:[?#]|$)/u;
for (const delivery of ["denied", "late"] as const) {
  test(
    "an optional sheet module is " +
      delivery +
      " without blocking the original view or its controls",
    async ({ page }) => {
      test.setTimeout(120000);
      let release = () => {};
      const waiting = new Promise<void>((resolve) => {
        release = resolve;
      });
      let held = 0;
      await page.route(optimisation, async (route) => {
        held++;
        if (delivery === "denied") await route.abort("failed");
        else {
          await waiting;
          await route.continue();
        }
      });
      const status = page.getByRole("status", { name: "World status" });
      const generate = async (seed: string, access: string) => {
        await page
          .getByRole("combobox", { name: "World type" })
          .selectOption({ label: "Terraced passages" });
        await page.getByLabel("World seed").fill(seed);
        await page.getByLabel("Passage access").selectOption(access);
        await page.getByRole("button", { name: "Generate world" }).click();
        await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
        await expect(status).toHaveAttribute("data-collision-ready", "true");
      };
      try {
        await page.goto("/world.html");
        await generate("31632", "Street level");
        await expect.poll(() => held).toBeGreaterThan(0);
        await expect(status).toHaveAttribute("data-terrace-detail", "static");
        const original = await status.getAttribute("data-triangles"),
          activation = await status.getAttribute("data-contact-revision");
        if (!activation || !original || Number(original) <= 0) throw Error("No live source");
        await page.getByRole("button", { name: "Walk on ground" }).click();
        await expect(status).toHaveAttribute("data-walk-mode", "walking");
        const here = await centre(status);
        await holdKey(page)("w", 0, here[0] + 1);
        await expect(status).toHaveAttribute("data-resident-triangles", original);
        await expect(status).toHaveAttribute("data-contact-revision", activation);
        await expect(status).toHaveAttribute("data-terrace-detail", "static");
        await expect(page.getByRole("button", { name: "Save checkpoint" })).toBeEnabled();
        await page.getByRole("button", { name: "Close world" }).click();
        if (delivery === "late") {
          const served = page.waitForResponse(optimisation);
          release();
          const response = await served;
          expect(response.ok()).toBe(true);
          expect(await response.finished()).toBeNull();
          // Delivery occurred after release; no retired status or pose may
          // return. The very same page can still bind an unrelated owner.
          await page.evaluate(
            () =>
              new Promise<void>((done) => {
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    done();
                  });
                });
              }),
          );
          await expect(status).toHaveAttribute("data-visual-ready", "false");
          await expect(status).not.toHaveAttribute("data-contact-revision", /.+/u);
          await expect(status).not.toHaveAttribute("data-resident-triangles", /.+/u);
          await generate("42769", "Upper floor (+1.75 m)");
          await expect(status).toHaveAttribute("data-terrace-detail", "patches", {
            timeout: 15000,
          });
          expect(Number(await status.getAttribute("data-contact-revision"))).toBeGreaterThan(
            Number(activation),
          );
          expect(Number(await status.getAttribute("data-resident-triangles"))).toBeLessThan(
            Number(await status.getAttribute("data-triangles")),
          );
          await page.getByRole("button", { name: "Close world" }).click();
        }
      } finally {
        release();
      }
    },
  );
}
