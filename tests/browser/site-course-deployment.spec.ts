import { expect, test, type Page, type BrowserContext, type TestInfo } from "@playwright/test";
import { canonicalJson } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import {
  districtSitePack,
  installSiteProviders,
  reachSitePack,
  strataSitePack,
  siteAuthority,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists/input";
import { promenadeSitePack } from "@scenurgy/settlement-pack/specialists/course";
import { grove, sample, seed, suffix } from "../integration/player/course-fields-input";

/** Generate a portable intent with independent public combinators. Neither
 * the test nor the file passes a capability, callback or plan to the game.
 * @param layered - Include the independent regional field authority.
 * @returns Ordinary bytes requiring a fresh host address and exact reader. */
async function walkFile(layered: boolean) {
  const kit = await installSiteProviders([
    reachSitePack,
    promenadeSitePack,
    districtSitePack,
    ...(layered ? [strataSitePack] : []),
  ]);
  const root = playerGenesis(allocatePlayerDraft(seed, suffix), kit.metadata.lock);
  return Buffer.from(
    await exportGenerationPreset(
      canonicalJson(siteDraft(root, layered ? grove : sample)),
      kit.metadata,
      siteAuthority(root, kit),
    ),
  );
}

/** @param page - A new regular player session.
 * @param context - Shared origin for the subsequent fresh tabs.
 * @param info - Local test artifact sink. @param layered - The explicit grant used only in this case. */
async function checkWalk(page: Page, context: BrowserContext, info: TestInfo, layered: boolean) {
  const label = layered ? "Layered regions" : "Measured walks";
  test.setTimeout(180000);
  const file = await walkFile(layered);
  await page.goto("/world.html?type=site");
  const status = page.getByRole("status", { name: "World status" });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  await page
    .locator("#preset-file")
    .setInputFiles({ name: "footpath.json", mimeType: "application/json", buffer: file });
  await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
    timeout: 30000,
  });
  await action("Edit spatial sketch").click();
  await expect(page.getByLabel("World composer tool")).toHaveValue(label);
  await expect(page.locator(".trip-road")).toHaveAttribute("points", /11\.5,6\.5.*5\.5,6\.5/u);
  if (layered) {
    // One incompatible regional obligation must not be dropped or
    // reclassified as point paint to rescue the earlier route.
    await expect(page.locator("#site-cell-4-3")).toHaveAccessibleName(/Forest 0.618 \(paint\)/u);
    await expect(page.locator("#site-cell-5-3")).toHaveAccessibleName(/Forest 0 ← shelf/u);
    await page.getByLabel("Selected shape").selectOption("zone.gap");
    await page.locator(".site-zone-fields summary").click();
    await page.getByLabel("Default layer").selectOption("road");
    const value = page.getByLabel("Default value");
    await expect(value).toHaveValue("1");
    await value.fill("0");
    await action("Set region default").click();
    const warnings = page.getByRole("status", { name: "Map conflicts" });
    await expect(warnings).toContainText("Course requires road 1 but gap supplies 0");
    await action("Generate world").click();
    await expect(status).toContainText("World generation stopped (RejectedAssignment)", {
      timeout: 45000,
    });
    await expect(status).not.toHaveAttribute("data-world-revision", /./u);
    await expect(action("Save checkpoint")).toBeHidden();
    await expect.poll(() => page.workers().length).toBe(0);
    await value.fill("1");
    await action("Set region default").click();
    await expect(warnings).toBeHidden();
    await expect(page.locator(".trip-road")).toHaveAttribute("points", /11\.5,6\.5.*5\.5,6\.5/u);
    await page.locator(".site-drawing").screenshot({ path: info.outputPath("layered-walk.png") });
  }
  await action("Generate world").click();
  await expect(status).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  const root = await status.getAttribute("data-world-id");
  const timeline = await status.getAttribute("data-timeline");
  if (!root || !timeline) throw Error("Missing fresh identity");
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await action("Close world").click();
  await expect.poll(() => page.workers().length).toBe(0);
  await page.close();

  // Previously saved meshes, topology and a receipt cannot stand in for
  // actual contact. Block only a fresh scene's WASM load, not the worker.
  const absent = await context.newPage();
  let denied = 0;
  await absent.route(/HavokPhysics[^/]*\.wasm/u, async (route) => {
    denied++;
    await route.abort();
  });
  await absent.goto("/");
  await absent.getByRole("link", { name: "Continue" }).click();
  const issue = absent.getByRole("status", { name: "World status" });
  await expect(issue).toContainText("Could not open the saved world.", { timeout: 45000 });
  expect(denied).toBeGreaterThan(0);
  await expect(issue).not.toHaveAttribute("data-world-revision", /./u);
  await expect(issue).toHaveAttribute("data-visual-ready", "false");
  await expect.poll(() => absent.workers().length).toBe(0);
  await absent.close();

  // A separate tab must rebuild the same owner and site but new timeline.
  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const resumed = cold.getByRole("status", { name: "World status" });
  await expect(resumed).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(resumed).toHaveAttribute("data-world-source", "restored");
  await expect(resumed).toHaveAttribute("data-world-id", root);
  await expect(resumed).not.toHaveAttribute("data-timeline", timeline);
  await expect(resumed).toHaveAttribute("data-world-revision", "1");
  await expect(resumed).toHaveAttribute("data-world-seed", seed);
  await expect(resumed).toHaveAttribute("data-visual-ready", "true");
  const photo = await cold
    .locator("canvas:visible")
    .screenshot({ path: info.outputPath(layered ? "layered-cold.png" : "measured-cold.png") });
  expect(photo.byteLength).toBeGreaterThan(4000);
  await cold.close();
}
test("the installed walk survives a cold fork but not loss of native evidence", async ({
  page,
  context,
}, info) => {
  await checkWalk(page, context, info, false);
});
test("the layered walk survives one corrected default, fresh physics and a cold fork", async ({
  page,
  context,
}, info) => {
  await checkWalk(page, context, info, true);
});
