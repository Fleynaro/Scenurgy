import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { promenadeFrame } from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { sidewalkVergeGroupCatalog } from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { sidewalkFixtureGeneration } from "../../../apps/client/composition/transport/sidewalk-fixtures";
import { openSidewalkRead } from "../../../apps/client/composition/transport/sidewalk-receiver";
import {
  selectSidewalkVerge,
  verifySidewalkVergeSelection,
} from "../../../apps/client/composition/transport/sidewalk-fixtures/selection";
import type { VergeSelectionWindow } from "../../../apps/client/composition/transport/sidewalk-fixtures/selection-demand";

const signal = new AbortController().signal;
const id = (s: string) => parseDurableId("verge-selection:" + s, "");

/** An independent north-running surveyed district, with both commissioned
 * footways and no explicitly placed furniture. The director supplies a
 * metric parcel/census and does not identify a known working station. */
async function source() {
  const genesis = {
    catalog: sidewalkVergeGroupCatalog,
    world: id("survey"),
    timeline: id("original"),
    seed: parseWorldSeed(238),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const world = new WorldJournal(genesis);
  const parcel = { min: [-34, -74] as const, end: [47, -3] as const };
  const survey: SiteSketch = {
    size: 23,
    cellSize: 7.5,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    items: [{ id: "wayfinding", form: "lamp", pin: [6, 2] }],
    links: [],
    samples: [],
    style: { period: 0.79, hue: 152, richness: 0.43 },
    courses: [
      {
        id: "retained-public",
        layer: "road",
        vertices: [
          [11, 0],
          [11, 22],
        ],
      },
    ],
    frontages: [
      {
        ...parcel,
        id: "axis",
        type: "built:Dwelling",
        floors: [1, 2],
        count: [3, 3],
        promenade: [
          [24, -13],
          [32, -65],
        ],
      },
      {
        ...parcel,
        id: "new-homes",
        type: "built:MultiFamily",
        floors: [3, 5],
        count: [3, 4],
        walkWidth: 1.2,
        subdivide: true,
      },
    ],
  };
  const host = await sidewalkFixtureGeneration();
  const result = await host.handle(world, siteDraft(genesis, survey), signal);
  assert(result.kind === "Committed", canonicalJson(result));
  const kit = await siteForLock(genesis.catalog);
  const { plan } = await restoreSite(world, undefined, kit);
  const street = plan.blockStreets?.[0];
  assert(street?.walkWidth === 1.2 && promenadeFrame(street.promenade)?.axis === 1);
  return { genesis, world, street, original: world.captureRootCheckpoint() };
}

it("chooses a mixed contracted population without positions and retains its concrete named member", async () => {
  const { genesis, world, street, original } = await source();
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: id("district-amenities"),
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    seed: genesis.seed,
    expectedRevision: 1,
    context: siteContext,
    scope: { frame: siteFrame, unit: "m", min: [50, -5, -495], max: [205, 12, -245] },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "public-byway", type: "civic-fixtures:PublicClock", reuse: "new" },
      { id: "safeguards", type: "street-fixtures:Barrier", reuse: "new" },
      { id: "privacy-panel", type: "street-fixtures:Fence", reuse: "new" },
    ],
    constraints: [
      author.require("safeguard-range", "site:count", author.ref("safeguards"), 2, 3),
      author.require(
        "preserve-panel",
        "site:include",
        author.ref("safeguards"),
        author.ref("privacy-panel"),
      ),
    ],
  };
  const window: VergeSelectionWindow = {
    zone: street.zone,
    clearWidthMm: 1200,
    headroomMm: 2250,
    edgeInsetMm: 18,
    verge: { widthMm: 730, gapMm: 35 },
  };
  const command = canonicalJson(draft);
  const result = await selectSidewalkVerge(world, command, window, signal);
  assert(result.kind === "Witness", canonicalJson(result));
  const { value } = result;
  const guards = value.groups[0];
  assert(guards);
  expect(guards.role).toBe("safeguards");
  expect(guards.ids).toContain("privacy-panel");
  expect(guards.ids.length).toBeGreaterThanOrEqual(2);
  expect(guards.ids.length).toBeLessThanOrEqual(3);
  expect(value.bodies).toHaveLength(guards.ids.length + 1);
  expect(value.bodies.find(({ role }) => role === "privacy-panel")?.type).toBe(
    "street-fixtures:Fence",
  );
  expect(value.bodies.find(({ role }) => role === "public-byway")?.type).toBe(
    "civic-fixtures:Clock",
  );
  expect(new Set(value.bodies.map(({ source: s }) => s.station.join(",") + s.side)).size).toBe(
    value.bodies.length,
  );

  const cold = WorldJournal.recover(genesis, structuredClone(original));
  const read = await openSidewalkRead(cold, signal);
  assert(read);
  for (const placement of value.placements) {
    const stored = value.bodies.find(({ role }) => role === placement.role);
    assert(stored?.chargedBytes && stored.seal);
    const lease = await read(placement.address);
    const physical = lease?.measure({
      ...placement,
      exactType: stored.type,
      exactProvider: stored.provider,
    });
    assert(physical?.vergeEvidence && physical.oppositePassage);
    expect(physical.widthM).toBe(1.2);
    expect(physical.native.near.geometry.every((b) => b.indices.length > 0)).toBe(true);
    expect(physical.native.far.geometry.every((b) => b.indices.length > 0)).toBe(true);
    expect(physical.feet.length).toBeGreaterThan(0);
  }
  expect(await verifySidewalkVergeSelection(cold, command, window, value, signal)).toBe(true);
  expect(
    await verifySidewalkVergeSelection(
      cold,
      command,
      { ...window, clearWidthMm: 1201 },
      value,
      signal,
    ),
  ).toBe(false);

  // An abstract role can use compact stock on a deliberately short
  // parcel. The same original physical permit must not replace a named
  // long Fence with a compact Bollard. Derive this control from independent
  // native measurement: an arbitrary narrow width can still fit a long fence.
  const small = { ...window, verge: { ...window.verge, widthMm: 310 } };
  const only = (type: string, scope = draft.scope) =>
    canonicalJson({
      ...draft,
      scope,
      constraints: [],
      entities: [{ id: "same-role", type, reuse: "new" }],
    });
  const compact = await selectSidewalkVerge(cold, only("street-fixtures:Bollard"), small, signal);
  assert(compact.kind === "Witness", canonicalJson(compact));
  const p = compact.value.placements[0];
  assert(p);
  const receiver = await read(p.address);
  const narrow = receiver?.measure({ ...p, exactType: "street-fixtures:Bollard" });
  assert(narrow?.vergeBounds && narrow.oppositeClearance);
  const enclosed = [
    narrow.occupied,
    narrow.clearance,
    narrow.oppositeClearance,
    narrow.vergeBounds,
  ];
  const worldZ = narrow.source.pageOrigin[1];
  const min: Vec3 = [
    draft.scope.min[0],
    draft.scope.min[1],
    worldZ + Math.min(...enclosed.map((v) => v.min[2])) - 0.06,
  ];
  const max: Vec3 = [
    draft.scope.max[0],
    draft.scope.max[1],
    worldZ + Math.max(...enclosed.map((v) => v.max[2])) + 0.06,
  ];
  expect(max[2] - min[2]).toBeLessThan(2);
  const short = { ...draft.scope, min, max };
  const inferred = await selectSidewalkVerge(
    cold,
    only("street-fixtures:Barrier", short),
    small,
    signal,
  );
  assert(inferred.kind === "Witness", canonicalJson(inferred));
  expect(inferred.value.bodies.map(({ type }) => type)).toEqual(["street-fixtures:Bollard"]);
  expect(
    (await selectSidewalkVerge(cold, only("street-fixtures:Fence", short), small, signal)).kind,
  ).toBe("Unresolved");

  // An admitted but unimplemented clause remains unresolved, never optional.
  const extra = canonicalJson({
    ...draft,
    constraints: [
      ...draft.constraints,
      author.require(
        "authored-relation",
        "site:near",
        author.ref("privacy-panel"),
        author.ref("public-byway"),
        2,
      ),
    ],
  });
  expect(await selectSidewalkVerge(cold, extra, window, signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  const cancelled = new AbortController();
  cancelled.abort();
  expect(await selectSidewalkVerge(cold, command, window, cancelled.signal)).toEqual({
    kind: "Unresolved",
    reason: "Stale",
  });
  expect(world.captureRootCheckpoint()).toStrictEqual(original);
  expect(cold.captureRootCheckpoint()).toStrictEqual(original);
}, 60_000);
