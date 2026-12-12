import { expect, test } from "@playwright/test";

/** Exercise the shipped form and exact catalog dispatch. No test pack, generated mesh,
 * camera coordinates or application globals are injected into either page. */
test("inspect an upper passage from both sides of the same opening after a cold save", async ({
  page,
  context,
}, info) => {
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
  await expect(status).toHaveAttribute("data-collision-ready", "false");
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
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect(canvas).toBeHidden();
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
    await cold.getByRole("button", { name: "View Entrance", exact: true }).click();
    await expect(reopened).toHaveAttribute("data-angle", "Entrance");
    await cold.getByRole("button", { name: "Close world" }).click();
  } finally {
    await cold.close();
  }
});
