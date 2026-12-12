import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
});

test("a named Cosmos preview opens in Asset Browser without replacing the world draft", async ({
  page,
}, info) => {
  await page.goto("/world.html");
  const seed = page.getByLabel("World seed");
  await seed.fill("70145");
  await page.getByText("Ready-made examples", { exact: true }).click();
  const cosmos = page.getByRole("region", { name: "Cosmos" });
  await expect(cosmos.getByRole("link", { name: "Solar System", exact: true })).toHaveAttribute(
    "href",
    "/models.html?model=cosmos%2Fspace-system&preset=Solar+System",
  );
  await page.locator("#ready-examples").screenshot({ path: info.outputPath("examples.png") });

  // A non-default selection distinguishes real named support from a link
  // that ignores its query and happens to display the first system.
  const opened = page.context().waitForEvent("page");
  await cosmos.getByRole("link", { name: "Binary dawn", exact: true }).click();
  const gallery = await opened;
  await expect(gallery.locator('[data-model="cosmos/space-system"]')).toBeVisible({
    timeout: 30000,
  });
  await expect(gallery.locator("#model-preset option:checked")).toHaveText("Binary dawn");
  await expect(gallery.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 30000,
  });
  await expect(gallery.getByRole("alert")).toHaveCount(0);
  await gallery.getByLabel("3D model").screenshot({ path: info.outputPath("binary-dawn.png") });
  await gallery.close();
  await expect(seed).toHaveValue("70145");
  await expect(page.getByRole("button", { name: "Two roofs", exact: true })).toBeVisible();
  expect(page.workers()).toHaveLength(0);
});

test("Solar System and an exact custom arrangement both render without a terrain draft", async ({
  page,
}, info) => {
  await page.goto("/models.html?model=cosmos%2Fspace-system&preset=Solar+System");
  const canvas = page.getByLabel("3D model");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(page.locator("#model-preset option:checked")).toHaveText("Solar System");
  const triangles = Number(await page.locator(".stage-info").getAttribute("data-triangles"));
  expect(triangles).toBeGreaterThan(10_000);
  expect(triangles).toBeLessThan(350_000);
  await canvas.screenshot({ path: info.outputPath("solar-system.png") });
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const filter = page.getByLabel("Filter parts and materials");
  const parts = page.locator(".part-list");
  for (const body of ["Earth.", "Saturn."]) {
    await filter.fill(body);
    await expect(parts.getByRole("button").first()).toContainText(body);
  }
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Space layout · JSON").fill(
    JSON.stringify(
      {
        metresPerUnit: 1_000_000,
        bodies: [
          { id: "Amber", builder: "star", atM: [0, 0, 0], radiusM: 8_000_000 },
          {
            id: "Sable",
            builder: "planet",
            atM: [-18_000_000, 2_000_000, 14_000_000],
            radiusM: 1_200_000,
          },
          {
            id: "Cinder",
            builder: "small-body",
            atM: [14_000_000, -4_000_000, -16_000_000],
            radiusM: 300_000,
          },
        ],
      },
      null,
      2,
    ),
  );
  await page.getByRole("button", { name: "Apply JSON" }).click();
  await page.getByRole("button", { name: "Regenerate" }).click();
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await filter.fill("Cinder.");
  await expect(parts.getByRole("button").first()).toContainText("Cinder.", { timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  await canvas.screenshot({ path: info.outputPath("custom-space-layout.png") });
});

test("a standalone planet uses the same terrain-free Babylon environment", async ({
  page,
}, info) => {
  await page.goto("/models.html?model=cosmos%2Fplanet&preset=Saturn");
  const canvas = page.getByLabel("3D model");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(page.locator("#model-preset option:checked")).toHaveText("Saturn");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await canvas.screenshot({ path: info.outputPath("saturn-closeup.png") });
});
