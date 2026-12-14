import { expect, test } from "@playwright/test";
import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft } from "@scenurgy/settlement-pack/specialists/input";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { buildWalkNetworkSite } from "../../apps/client/composition/site/walk-network.edition";

test("the normal player builds a sparse network for three unpinned districts and reopens it", async ({
  page,
  context,
}, info) => {
  test.setTimeout(120_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const seed = parseWorldSeed(117019);
  const kit = await buildWalkNetworkSite();
  const head = playerGenesis(
    allocatePlayerDraft(seed, "b69fd953-221c-4c0a-a89c-38cfa5ca61b0"),
    kit.metadata.lock,
  );
  const sketch: SiteSketch = {
    size: 22,
    cellSize: 8,
    relief: 0,
    vegetation: 0.1,
    rivers: 0,
    lakes: 0,
    style: { period: 0.91, richness: 0.66, hue: 204 },
    samples: Array.from({ length: 22 }, (_, z) => ({
      at: [10, z],
      layer: "road",
      value: z === 13 ? 1 : 0,
    })),
    // Director gives uses, quantities and bounds, never individual poses or a road network.
    items: [
      { id: "housing", form: "built:Housing", region: [1, 1, 8, 11], amount: [2, 2] },
      { id: "offices", form: "built:Office", region: [12, 1, 20, 10], amount: [2, 2] },
      { id: "shops", form: "built:Retail", region: [12, 12, 20, 20], amount: [2, 2] },
    ],
    links: [],
  };
  const draft = siteDraft(head, sketch);
  const preset = canonicalJson({
    ...draft,
    shapes: {
      ...draft.shapes,
      districts: {
        kind: "graph",
        directed: false,
        nodes: ["shops", "housing", "offices"],
        edges: [],
      },
    },
    constraints: [
      ...draft.constraints,
      author.require("join", "walknet:connect", author.shape("districts")),
    ],
  });
  const file = Buffer.from(
    await exportGenerationPreset(preset, kit.metadata, siteAuthority(head, kit)),
  );
  await page.goto("/world.html?type=site");
  await page.locator("#preset-file").setInputFiles({
    name: "connected-districts.json",
    mimeType: "application/json",
    buffer: file,
  });
  await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Edit spatial sketch", exact: true }).click();
  await expect(page.getByLabel("World composer tool")).toHaveValue("Connected districts");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("6 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  const original = await status.getAttribute("data-world-id");
  if (!original) throw Error("No authored world");
  await page.locator("canvas").screenshot({ path: info.outputPath("connected-districts.png") });
  await page.getByRole("button", { name: "Save checkpoint", exact: true }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto("/");
  await reopened.getByRole("link", { name: "Continue", exact: true }).click();
  const recovered = reopened.getByRole("status", { name: "World status" });
  await expect(recovered).toHaveText("6 objects ready", { timeout: 45000 });
  await expect(recovered).toHaveAttribute("data-world-source", "restored");
  await expect(recovered).toHaveAttribute("data-world-id", original);
  await expect(recovered).toHaveAttribute("data-world-revision", "1");
  await expect(recovered).toHaveAttribute("data-visual-ready", "true");
});
