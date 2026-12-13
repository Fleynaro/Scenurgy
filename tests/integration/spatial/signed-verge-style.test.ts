import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { siteAuthority, siteContext, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { WorldJournal } from "@scenurgy/world";
import preset from "../../../apps/client/player/examples/roadside-survey.json?raw";
import {
  sidewalkFenceCatalog,
  sidewalkStyledVergeCatalog,
} from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import type { NativeGroundBuild } from "@scenurgy/settlement-pack";
import { buildFrontierBlock } from "@scenurgy/settlement-pack/frontier";
import { inspectFenceOpening } from "@scenurgy/streetscape-pack/site-gate";
import { decodeFixtureCommand } from "../../../apps/client/composition/transport/sidewalk-fixtures/contract";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedSidewalkVerge,
  exportSidewalkVergeProposal,
  reviewSelectedSidewalkVerge,
  restoreSidewalkFixtures,
  sidewalkFixtureGeneration,
} from "../../../apps/client/composition/transport/sidewalk-fixtures";
import { continueSaved } from "./signed-companion-continue";

/** The actual same-route survey, provider stock and commitments as the
 * existing dormant Composer edition. Only the exact V4 link may differ. */
async function survey(catalog: string) {
  const parsed = readGenerationPreset(preset.replace(sidewalkFenceCatalog, catalog));
  const context = allocatePlayerDraft(parsed.seed, "0c9100a0-f820-4613-a1d2-e145c6b4d0f4");
  const kit = await siteForLock(catalog);
  const genesis = playerGenesis(context, catalog);
  const draft = await parsed.rebind(
    kit.metadata,
    siteAuthority(genesis, kit),
    parseDurableId("verge-style:survey", ""),
  );
  const world = new WorldJournal(genesis);
  const host = await sidewalkFixtureGeneration();
  const first = await host.handle(world, draft.command, signal);
  assert(first.kind === "Committed", canonicalJson(first));
  return { world, kit };
}

const signal = new AbortController().signal;
const bounds = { min: [-436.5, -5, -213.75], max: [-354.75, 13, -167.25] } as const;
const profile = {
  sides: ["positive"] as const,
  headroomMm: 2200,
  edgeInsetMm: 20,
  verge: { widthMm: 1740, gapMm: 20 },
};
const style = { period: 0.8, richness: 0.4, hue: 24 };

function request(journal: WorldJournal, styled: boolean): GenerationDraft {
  const head = journal.head();
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "verge-style:addition",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    seed: head.seed,
    expectedRevision: 1,
    context: siteContext,
    scope: { frame: siteFrame, unit: "m", ...bounds },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "entry-gap", type: "fence-access:PedestrianOpening", reuse: "new" },
      { id: "planted-edge", type: "street-fixtures:PlantingBed", reuse: "new" },
    ],
    constraints: [
      author.require("beds", "site:count", author.ref("planted-edge"), 1, 1),
      ...(styled
        ? [author.require("local-colour", "site:palette", style.period, style.richness, style.hue)]
        : []),
    ],
  };
}

async function publish(world: WorldJournal, styled: boolean) {
  const original = world.captureRootCheckpoint();
  const raw = canonicalJson(request(world, styled));
  const selection = await exportSidewalkVergeProposal(world, raw, profile, signal);
  assert(selection.kind === "Proposal", canonicalJson(selection));
  const ready = await reviewSelectedSidewalkVerge(
    world,
    raw,
    selection.selected.window,
    selection.selected,
    signal,
  );
  assert(ready.kind === "Reviewed", canonicalJson(ready));
  expect(world.captureRootCheckpoint()).toStrictEqual(original);
  const applied = await applyReviewedSidewalkVerge(world, ready, signal);
  assert(applied.kind === "Committed", canonicalJson(applied));
  expect(applied.outcome.hash).toBe(selection.explicit.hash);
  const saved = world.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(2);
  expect(saved.batches[0]).toStrictEqual(original.batches[0]);
  const opened = await continueSaved(saved);
  const assets = await restoreSidewalkFixtures(opened.journal, signal);
  assert(assets);
  expect(assets).toHaveLength(2);
  return { saved, opened, assets, selection, applied };
}

/** The colour must belong to an actual emitted slot, not an unused swatch. */
function emittedColour(stock: NativeGroundBuild, test: (part: string) => boolean) {
  const visible = stock.geometry
    .flatMap(({ surfaces }) => surfaces.map(({ slot }) => slot))
    .find(test);
  assert(visible);
  const row = stock.construction.slots.find(({ id }) => id === visible);
  assert(row);
  const paint = stock.palette[row.appearance];
  assert(paint);
  return paint.rgb;
}

it("publishes the exact local V4 hue on real independent stock without changing V3 or either walk", async () => {
  const reference = await survey(sidewalkFenceCatalog);
  const explicit = await survey(sidewalkStyledVergeCatalog);
  const before = explicit.world.captureRootCheckpoint();

  const blank = request(explicit.world, false);
  expect(
    await exportSidewalkVergeProposal(explicit.world, canonicalJson(blank), profile, signal),
  ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  const written = request(explicit.world, true);
  const duplicate = {
    ...written,
    constraints: [
      ...written.constraints,
      author.require("competing-colour", "site:palette", 0.8, 0.4, 190),
    ],
  };
  expect(
    await exportSidewalkVergeProposal(explicit.world, canonicalJson(duplicate), profile, signal),
  ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  const nowhere = {
    ...written,
    scope: { frame: siteFrame, unit: "m", min: [-436.5, -5, 77], max: [-354.75, 13, 89] },
  } satisfies GenerationDraft;
  expect(
    await exportSidewalkVergeProposal(explicit.world, canonicalJson(nowhere), profile, signal),
  ).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(explicit.world.captureRootCheckpoint()).toEqual(before);
  expect(
    await exportSidewalkVergeProposal(
      reference.world,
      canonicalJson(request(reference.world, true)),
      profile,
      signal,
    ),
  ).toEqual({ kind: "Unresolved", reason: "Unsupported" });

  const a = await publish(reference.world, false);
  const b = await publish(explicit.world, true);
  // Bytes produced by the unmodified V3 World writer on the same exact
  // pinned first survey, measured request, station identities and seeds.
  expect(await canonicalHash(a.saved)).toBe(
    "fa9518e9708b4c09da64adc966a17f4862859a5853d6a7d56ba77354e8b2818b",
  );
  expect(a.selection.selected.style).toBeUndefined();
  expect(b.selection.selected.style).toEqual(style);
  expect(b.selection.selected.placements).toStrictEqual(a.selection.selected.placements);
  expect(b.saved.head.catalog).toBe(sidewalkStyledVergeCatalog);
  const visible = await readPlayerSiteCompanions(b.opened.capability, b.opened.journal, signal);
  assert(visible);
  const cold = b.opened.journal.snapshot();
  const field = planCompanionField(visible, explicit.kit);
  assert(field.kind === "Planned");
  for (const { asset, measured } of b.assets) {
    const type = asset.recipe.outputType;
    const original = a.assets.find((candidate) => candidate.asset.recipe.outputType === type);
    assert(original);
    const { measured: old } = original;
    expect(asset.pose).toStrictEqual(original.asset.pose);
    expect(asset.recipe.packageDigest).toBe(original.asset.recipe.packageDigest);
    expect(measured.occupied).toStrictEqual(old.occupied);
    expect(measured.vergeEvidence).toStrictEqual(old.vergeEvidence);
    expect(measured.passage).toStrictEqual(old.passage);
    expect(measured.oppositePassage).toStrictEqual(old.oppositePassage);
    expect(measured.widthM).toBe(1.18);

    for (const tier of ["near", "far"] as const) {
      const native = measured.native[tier],
        baseline = old.native[tier];
      expect(native.geometry).toStrictEqual(baseline.geometry);
      expect(native.construction).toStrictEqual(baseline.construction);
      const light =
        type === "fence-access:GatedFence"
          ? (part: string) => part === "gate.1.hinge.0"
          : (part: string) => part.endsWith(".blossom.corolla");
      expect(emittedColour(native, light)).not.toBe(emittedColour(baseline, light));
      if (type === "fence-access:GatedFence")
        expect(inspectFenceOpening(native)?.widthM).toBe(0.84);
      const block = buildFrontierBlock(field, measured.source.page, tier).geometry;
      assert(block);
      const page = await prepareCompanionPage(
        field,
        measured.source.page,
        block,
        1024 * 1024,
        signal,
      );
      assert(page && (await page.verify()));
      expect(page.contacts.some(({ owner }) => owner === asset.owner)).toBe(true);
      expect(
        page.display.some(({ parts }) => parts.some(({ owner }) => owner === asset.owner)),
      ).toBe(true);
    }
  }
  expect(b.opened.journal.snapshot()).toStrictEqual(cold);

  // A different local hue and a newly computed SDK digest are not the
  // original second command's admission, proof or cold write permission.
  const [surveyBatch, fixtures] = b.saved.batches;
  assert(surveyBatch && fixtures);
  const events = await Promise.all(
    fixtures.events.map(async (e) => {
      if (e.kind !== "Asset.Bind") return e;
      const { digest, ...payload } = e.binding.recipe;
      assert("sidewalkFixture" in payload);
      const recorded = payload.sidewalkFixture;
      assert(recorded && typeof recorded === "object" && "demand" in recorded);
      const demand = decodeFixtureCommand(recorded.demand, 4);
      assert(demand?.style);
      const altered = {
        ...payload,
        sidewalkFixture: {
          ...recorded,
          demand: { ...demand, style: { ...demand.style, hue: 195 } },
        },
      };
      const replacement = await hashAssetRecipe(altered);
      expect(replacement).not.toBe(digest);
      return { ...e, binding: { ...e.binding, recipe: { ...altered, digest: replacement } } };
    }),
  );
  const wrong = await continueSaved({
    ...b.saved,
    batches: [surveyBatch, { ...fixtures, events }],
  });
  const failed = wrong.journal.snapshot();
  await expect(
    readPlayerSiteCompanions(wrong.capability, wrong.journal, signal),
  ).resolves.toBeUndefined();
  expect(wrong.journal.snapshot()).toStrictEqual(failed);
}, 100_000);
