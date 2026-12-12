import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

async function centre(status: Locator) {
  const [x, y, z] = (await status.getAttribute("data-walk-centre"))?.split(",").map(Number) ?? [];
  if (x === undefined || y === undefined || z === undefined || ![x, y, z].every(Number.isFinite))
    throw Error("Missing ground position");
  return [x, y, z] as const;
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
  // Watch every paint rather than waiting a fixed time. Even on a slow
  // renderer all motion must come from the same bounded native controller.
  async function until(key: "w" | "a", axis: 0 | 2, target: number) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ axis, target, sign }) => {
          const coordinate = document
            .querySelector<HTMLElement>("#status")
            ?.dataset.walkCentre?.split(",")[axis];
          return Number(coordinate) * sign >= target * sign;
        },
        { axis, target, sign: key === "w" ? 1 : -1 },
        { polling: "raf", timeout: 23000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
  }
  await until("w", 0, start[0] + 5.3);
  await until("a", 2, start[2] - 3.35);
  await until("w", 0, start[0] + 13.6);
  expect((await centre(status))[1]).toBeCloseTo(start[1] + 3, 4);
  await canvas.screenshot({ path: info.outputPath("walking-landing.png") });
  await until("a", 2, start[2] - 4.35);
  await until("w", 0, start[0] + 22.9);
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
    const resumed = await centre(reopened);
    for (const i of [0, 1, 2] as const) expect(resumed[i]).toBeCloseTo(inside[i], 4);
    await cold.getByRole("button", { name: "Inspect from outside", exact: true }).click();
    await cold.getByRole("button", { name: "View Entrance", exact: true }).click();
    await expect(reopened).toHaveAttribute("data-angle", "Entrance");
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
  await expect(page.getByRole("button", { name: "Walk on ground" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save checkpoint" })).toBeEnabled();
  await page.getByRole("button", { name: "Close world" }).click();
});
