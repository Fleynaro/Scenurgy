import { assert, expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import { nativeGroundFixture, type SiteSketch } from "@scenurgy/settlement-pack";
import { buildFrontierBlock, frontierSide } from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { fixtures } from "@scenurgy/streetscape-pack";
import {
  fencePassage,
  gatedFenceSiteStock,
  inspectFenceOpening,
} from "@scenurgy/streetscape-pack/site-gate";
import { WorldJournal } from "@scenurgy/world";
import {
  sidewalkFenceCatalog,
  sidewalkVergeGroupCatalog,
} from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedSidewalkVerge,
  reviewSelectedSidewalkVerge,
  reviewSidewalkFixtures,
  restoreSidewalkFixtures,
  sidewalkFixtureGeneration,
} from "../../../apps/client/composition/transport/sidewalk-fixtures";
import { placeSidewalkFixtureDraft } from "../../../apps/client/composition/transport/sidewalk-fixtures/contract";
import { selectSidewalkVerge } from "../../../apps/client/composition/transport/sidewalk-fixtures/selection";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { continueSaved } from "./signed-companion-continue";

const signal = new AbortController().signal;
const box = { min: [-70, -31] as const, end: [-4, 45] as const };
const site: SiteSketch = {
  size: 23,
  cellSize: 7.5,
  relief: 1.2,
  vegetation: 0.22,
  lakes: 0,
  rivers: 0,
  samples: [],
  items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
  links: [],
  style: { period: 0.8, hue: 192, richness: 0.4 },
  courses: [
    {
      id: "old-road",
      layer: "road",
      vertices: [
        [0, 11],
        [22, 11],
      ],
    },
  ],
  frontages: [
    {
      ...box,
      id: "cottages",
      type: "built:Dwelling",
      floors: [1, 1],
      count: [2, 2],
      promenade: [
        [-65, -18],
        [-13, -12],
      ],
    },
    {
      ...box,
      id: "residents",
      type: "built:MultiFamily",
      floors: [4, 4],
      count: [3, 3],
      walkWidth: 1.18,
      subdivide: true,
    },
    {
      ...box,
      id: "market",
      type: "built:Retail",
      floors: [2, 2],
      count: [1, 1],
      style: { period: 0.22, hue: 32, richness: 0.72 },
    },
  ],
};

const up = ([x, y, z]: Vec3, height: number): Vec3 => [x, y + height, z];

it("publishes a genuine open fence with shared piers beside both preserved signed walks", async () => {
  const [kit, oldKit, host] = await Promise.all([
    siteForLock(sidewalkFenceCatalog),
    siteForLock(sidewalkVergeGroupCatalog),
    sidewalkFixtureGeneration(),
  ]);
  expect(oldKit.metadata.packPin("fence-access")).toBeUndefined();
  expect(kit.metadata.packPin("fence-access")).toBeDefined();
  const identity = allocatePlayerDraft(
    parseWorldSeed(11902),
    "83b376ad-140e-4bf9-9af0-ff4a7c0c7171",
  );
  const root = {
    catalog: kit.metadata.lock,
    ...identity.identity,
    seed: identity.seed,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const world = new WorldJournal(root);
  const first = await host.handle(world, siteDraft(root, site), signal);
  assert(first.kind === "Committed", canonicalJson(first));
  const { plan } = await restoreSite(world, undefined, kit);
  const street = plan.blockStreets?.[0],
    market = plan.districts?.find(({ zone }) => zone === "market");
  assert(street && market);
  expect(plan.districts).toHaveLength(6);
  expect(street.walkWidth).toBe(1.18);
  const coordinate = (cell: number) => (cell + 0.5 - plan.size / 2) * plan.cellSize;
  const x = coordinate(market.front[0]),
    z = coordinate(market.front[1]);
  const bounds = { min: [x - 50, -5, z - 20] as const, max: [x + 100, 13, z + 24] as const };
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "fence:open-approach",
    world: root.world,
    timeline: root.timeline,
    catalog: root.catalog,
    seed: root.seed,
    expectedRevision: 1,
    context: siteContext,
    scope: { frame: siteFrame, unit: "m", ...bounds },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "entry", type: fencePassage, reuse: "new" },
      { id: "marker", type: "civic-fixtures:PublicClock", reuse: "new" },
    ],
    constraints: [author.require("count-entrances", "site:count", author.ref("entry"), 1, 1)],
  };
  const window = {
    zone: street.zone,
    sides: ["positive"] as const,
    clearWidthMm: 1180,
    headroomMm: 2200,
    edgeInsetMm: 20,
    verge: { widthMm: 1300, gapMm: 20 },
  };
  const intent = canonicalJson(draft);
  const selected = await selectSidewalkVerge(world, intent, window, signal);
  assert(selected.kind === "Witness", canonicalJson(selected));
  const entry = selected.value.placements.find(({ capability }) => capability === fencePassage);
  // The selector projects each chosen candidate to its exact type at review;
  // the original request knew only the shared passable-fence interface.
  const reservation = entry ?? selected.value.placements.find(({ role }) => role === "entry");
  assert(reservation);
  expect(selected.value.placements).toHaveLength(2);
  const before = world.captureRootCheckpoint();
  const refused = canonicalJson(
    placeSidewalkFixtureDraft(world.head(), parseDurableId("fence:short-verge", ""), {
      bounds,
      placements: [{ ...reservation, verge: { widthMm: 850, gapMm: 20 } }],
    }),
  );
  expect(await reviewSidewalkFixtures(world, refused, signal)).toBeUndefined();
  const tooWide = canonicalJson(
    placeSidewalkFixtureDraft(world.head(), parseDurableId("fence:impossible-width", ""), {
      bounds,
      placements: [{ ...reservation, clearWidthMm: 1181 }],
    }),
  );
  expect(await reviewSidewalkFixtures(world, tooWide, signal)).toBeUndefined();
  const review = await reviewSelectedSidewalkVerge(world, intent, window, selected.value, signal);
  assert(review.kind === "Reviewed", canonicalJson(review));
  expect(world.captureRootCheckpoint()).toStrictEqual(before);
  const applied = await applyReviewedSidewalkVerge(world, review, signal);
  assert(applied.kind === "Committed", canonicalJson(applied));
  const saved = world.captureRootCheckpoint();
  expect(saved.batches[0]).toEqual(before.batches[0]);
  expect(saved.batches[1]?.events.map(({ kind }) => kind)).toEqual([
    "Entity.Genesis",
    "Asset.Bind",
    "Entity.Genesis",
    "Asset.Bind",
  ]);
  const cold = await continueSaved(saved);
  const view = await readPlayerSiteCompanions(cold.capability, cold.journal, signal);
  const reopened = await restoreSidewalkFixtures(cold.journal, signal);
  assert(view && reopened);
  expect(reopened).toHaveLength(2);
  const opened = reopened.find(
    ({ asset }) => asset.recipe.outputType === "fence-access:GatedFence",
  );
  assert(opened);
  expect(reopened.some(({ asset }) => asset.recipe.outputType === "civic-fixtures:Clock")).toBe(
    true,
  );
  const { asset, measured } = opened,
    page = measured.source.page,
    witness = planCompanionField(view, kit);
  assert(witness.kind === "Planned");
  expect(measured.widthM).toBe(1.18);
  expect(measured.feet.map(({ id }) => id)).toEqual([
    "contact.pier.0",
    "contact.pier.1",
    "contact.pier.2",
    "contact.pier.3",
  ]);
  expect(witness.plan.blockStreets).toStrictEqual(plan.blockStreets);
  expect(witness.plan.districts).toStrictEqual(plan.districts);
  const coldBefore = cold.journal.snapshot();
  const near = buildFrontierBlock(witness, page).geometry;
  assert(near);
  const ground = await readSiteSurfaces(
    near,
    { placed: [], cellSize: plan.cellSize, size: frontierSide },
    signal,
  );
  assert(ground);
  const radius = (frontierSide * plan.cellSize) / 2;
  const p = (value: Vec3) => applyPose(value, measured.pose);
  for (const tier of ["near", "far"] as const) {
    const mesh = buildFrontierBlock(witness, page, tier).geometry;
    assert(mesh);
    const physical = await prepareCompanionPage(witness, page, mesh, 1024 * 1024, signal);
    assert(physical && (await physical.verify()));
    const visible = new Set(
      physical.display.flatMap(({ parts }) =>
        parts.filter(({ owner }) => owner === asset.owner).map(({ part }) => part),
      ),
    );
    for (const member of [
      "pier.1.post.shaft",
      "pier.2.post.shaft",
      "panel.0.rail.0",
      "gate.1.rail.0",
      "panel.2.rail.0",
    ])
      expect(visible.has(member)).toBe(true);
    const native = measured.native[tier],
      opening = inspectFenceOpening(native);
    assert(opening);
    expect(opening.widthM).toBe(0.84);
    const gateX = (opening.min[0] + opening.max[0]) / 2;
    await withNativeContacts(
      {
        frame: asset.frame,
        covered: { min: [-radius, -64, -radius], max: [radius, 256, radius] },
        bodies: [
          ...ground.contacts.map((contact) => ({ owner: view.source, contact })),
          ...physical.contacts,
        ],
        profile: { radius: 0.24, height: 2, maxDistance: 30, endpointError: 1e-5 },
      },
      ({ ray, sweep }) => {
        const before = p([gateX, 0, opening.min[2]]),
          after = p([gateX, 0, opening.max[2]]);
        expect(sweep(up(before, 1.24), up(after, 1.24))).toMatchObject({ kind: "Clear" });
        expect(sweep(up(after, 1.24), up(before, 1.24))).toMatchObject({ kind: "Clear" });
        for (const end of [before, after])
          expect(ray(up(end, 0.075), up(end, -0.05))).toMatchObject({
            kind: "Hit",
            owner: view.source,
          });

        // The same crossing through either adjacent fixed rail must meet
        // this exact fence owner. An empty proxy body would pass all paths.
        for (const panel of [0, 2]) {
          const rail = native.construction.parts.find(
            ({ id }) => id === "panel." + String(panel) + ".rail.0",
          );
          assert(rail);
          const [x, y, z] = rail.pose.position;
          expect(ray(p([x, y, z - 0.15]), p([x, y, z + 0.15]))).toMatchObject({
            kind: "Hit",
            owner: asset.owner,
          });
        }
        for (const walk of [measured.passage, measured.oppositePassage]) {
          assert(walk);
          const a = up(walk[0], 1.24),
            b = up(walk[1], 1.24);
          expect(sweep(a, b)).toMatchObject({ kind: "Clear" });
          expect(sweep(b, a)).toMatchObject({ kind: "Clear" });
        }
      },
    );
  }
  expect(cold.journal.snapshot()).toStrictEqual(coldBefore);
}, 35_000);

it("keeps both panels across parametric profiles and rejects an actual closed native leaf at each tier", () => {
  const native =
    gatedFenceSiteStock.recipes[0] && nativeGroundFixture(gatedFenceSiteStock.recipes[0]);
  const underlying = fixtures.find(({ id }) => id === "fence");
  assert(native && underlying);
  for (const level of [1, 2] as const) {
    const early = native({ period: 0.18, richness: 0.24, hue: 15 }, 9281, level),
      future = native({ period: 0.91, richness: 0.85, hue: 200 }, 733, level);
    expect(early.construction.bounds).not.toEqual(future.construction.bounds);
    expect(
      early.construction.slots.some(
        ({ substance }) => substance === "streetscape:substance.timber",
      ),
    ).toBe(true);
    expect(
      future.construction.slots.some(
        ({ substance }) => substance === "streetscape:substance.steel",
      ),
    ).toBe(true);
    for (const stock of [early, future]) expect(inspectFenceOpening(stock)?.widthM).toBe(0.84);
    const controlled = { bays: 3, pitch: 1.28, post: 0.14, gate: true, gateAt: 0.5, height: 1.34 };
    const open = underlying.native.buildNative({ ...controlled, opening: 90 }, level);
    const closed = underlying.native.buildNative({ ...controlled, opening: 0 }, level);
    expect(inspectFenceOpening(open)).toBeDefined();
    expect(inspectFenceOpening(closed)).toBeUndefined();
    // A copied open descriptor cannot override the real closed visible indices.
    expect(inspectFenceOpening({ ...open, geometry: closed.geometry })).toBeUndefined();
    expect(
      inspectFenceOpening({
        ...open,
        construction: {
          ...open.construction,
          parts: closed.construction.parts,
          colliders: closed.construction.colliders,
        },
      }),
    ).toBeUndefined();
  }
});
