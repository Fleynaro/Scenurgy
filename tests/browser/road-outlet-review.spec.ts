import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as RoadOutletFixture from "./road-outlet-review.fixture";

const fixture =
  "/@fs/" + fileURLToPath(new URL("./road-outlet-review.fixture.ts", import.meta.url));

test("reviews actual pavement from Continue without enabling a crossing writer", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The isolated checkpoint fixture uses the development module server.",
  );
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/");
  const saved = await page.evaluate(async (source) => {
    const fixture = (await import(source)) as typeof RoadOutletFixture;
    return fixture.saveOutletFixture(true);
  }, fixture);
  await page.reload();
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  const world = page.locator("#status"),
    title = page.getByText("Review a signed road outlet", { exact: true });
  await expect(world).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
  await expect(world).toHaveAttribute("data-world-id", saved.world);
  await expect(world).not.toHaveAttribute("data-timeline", saved.timeline);
  await title.click();
  await expect(page.getByLabel("Road outlet", { exact: true })).toContainText(
    "North · station 11, 0",
  );
  await page.getByLabel("Maximum grade (‰)", { exact: true }).fill("35");
  await page.getByRole("button", { name: "Measure and review crossing", exact: true }).click();
  const result = page.getByRole("status", { name: "Road outlet result" });
  await expect(result).toContainText(/Verified paved outlet: [0-9]+\.[0-9]{2} m wide/);
  await expect(result).toContainText("Measured local 3 m traffic envelopes");
  await expect(result).toContainText("Request reviewed, not built.");
  await expect(page.locator(".signed-road-review pre")).toContainText(
    /Reviewed request [a-f0-9]{64}/,
  );
  await expect(page.locator(".signed-road-review pre")).toContainText(
    '"args":["road:11:0:0:-1",35]',
  );
  await expect(page.locator(".signed-road-review pre")).toContainText('"roads:crossing"');
  await page.screenshot({ path: info.outputPath("signed-road-outlet-review.png") });
  await page.getByLabel("Maximum grade (‰)", { exact: true }).fill("31");
  await expect(page.locator(".signed-road-review pre")).toBeHidden();
  await expect(page.getByRole("button", { name: /Apply reviewed|Save checkpoint/ })).toHaveCount(0);
  await expect(world).toHaveAttribute("data-world-revision", "1");
  expect(
    await page.evaluate(async (source) => {
      const fixture = (await import(source)) as typeof RoadOutletFixture;
      return fixture.readPlayerSlot();
    }, fixture),
  ).toEqual(saved.stamp);

  // The same exact catalog alone must never create an empty review panel.
  await page.getByRole("button", { name: "Close world", exact: true }).click();
  await expect(title).toHaveCount(0);
  await page.goto("/");
  await page.evaluate(async (source) => {
    const fixture = (await import(source)) as typeof RoadOutletFixture;
    return fixture.saveOutletFixture(false);
  }, fixture);
  await page.reload();
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(world).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
  await expect(page.getByRole("button", { name: "Close world", exact: true })).toBeVisible();
  await expect(title).toHaveCount(0);
});

test("Continue mounts only a complete committed crossing for optical inspection", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The isolated checkpoint fixture uses the development module server.",
  );
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const open = async (missingFooting: boolean) => {
    await page.goto("/");
    const saved = await page.evaluate(
      async ({ fixture, missingFooting }) => {
        const data = (await import(fixture)) as typeof RoadOutletFixture;
        return data.saveCrossingFixture(missingFooting);
      },
      { fixture, missingFooting },
    );
    await page.reload();
    await page.getByRole("link", { name: "Continue", exact: true }).click();
    return saved;
  };
  const slot = () =>
    page.evaluate(async (fixture) => {
      const data = (await import(fixture)) as typeof RoadOutletFixture;
      return data.readPlayerSlot();
    }, fixture);
  const status = page.locator("#status");
  const saved = await open(false);
  expect(saved.cursor).toBeGreaterThan(saved.roadCursor);
  expect(saved.revision).toBe(saved.roadRevision);
  await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
  await expect(status).toContainText("Published crossing · Visual inspection only.");
  await expect(status).toHaveAttribute("data-world-id", saved.world);
  await expect(status).not.toHaveAttribute("data-timeline", saved.timeline);
  await expect(status).toHaveAttribute("data-world-revision", String(saved.revision));
  await expect(status).toHaveAttribute("data-committed-road", "visible");
  await expect(status).toHaveAttribute("data-committed-road-revision", String(saved.roadRevision));
  await expect(status).toHaveAttribute("data-committed-road-owner", saved.lane);
  await expect(status).toHaveAttribute("data-committed-road-owners", String(saved.members.length));
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(
    page.getByRole("button", {
      name: /Walk on ground|Prepare road|Apply reviewed|Save checkpoint/,
    }),
  ).toHaveCount(0);
  await expect(page.getByText("Review a signed road outlet", { exact: true })).toHaveCount(0);

  // Independent from the publication status: a real Babylon pick in the
  // settled camera must return the original lane ID and a semantic part.
  const canvas = page.getByLabel("Generated site", { exact: true });
  const picked = page.getByLabel("Selected site part");
  await expect(canvas).toBeVisible();
  const frame = await canvas.boundingBox();
  if (!frame) throw Error("Missing crossing viewport");
  let hit = "";
  for (const offset of [0, -14, 14, -34, 34]) {
    await canvas.click({
      position: { x: Math.round(frame.width / 2), y: Math.round(frame.height / 2) + offset },
    });
    hit = (await picked.textContent()) ?? "";
    if (hit.startsWith(saved.lane + " · ")) break;
  }
  expect(hit.startsWith(saved.lane + " · ")).toBe(true);
  await canvas.screenshot({ path: info.outputPath("published-road-crossing.png") });
  expect(await slot()).toEqual(saved.stamp);

  await page.getByRole("button", { name: "Close world", exact: true }).click();
  await expect(status).not.toHaveAttribute("data-committed-road");
  const broken = await open(true);
  await expect(status).toContainText("Could not open the saved world.", { timeout: 45_000 });
  await expect(status).toHaveAttribute("data-visual-ready", "false");
  await expect(status).not.toHaveAttribute("data-committed-road");
  await expect(canvas).toBeHidden();
  expect(await slot()).toEqual(broken.stamp);
});
