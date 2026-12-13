import { assert, expect, it, vi } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import * as installedStock from "@scenurgy/settlement-pack";
import { buildFrontierBlock, promenadeFrame } from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { sidewalkVergeGroupCatalog } from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedSidewalkVerge,
  reviewSelectedSidewalkVerge,
  sidewalkFixtureGeneration,
} from "../../../apps/client/composition/transport/sidewalk-fixtures";
import { openSidewalkRead } from "../../../apps/client/composition/transport/sidewalk-receiver";
import {
  selectSidewalkVerge,
  verifySidewalkVergeSelection,
  type VergeSelection,
} from "../../../apps/client/composition/transport/sidewalk-fixtures/selection";
import type { VergeSelectionWindow } from "../../../apps/client/composition/transport/sidewalk-fixtures/selection-demand";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { continueSaved } from "./signed-companion-continue";

const signal = new AbortController().signal;
const id = (s: string) => parseDurableId("verge-selection:" + s, "");

/** An independent north-running surveyed district, with both commissioned
 * footways and no explicitly placed furniture. The director supplies a
 * metric parcel/census and does not identify a known working station. */
async function source() {
  const genesis = {
    catalog: sidewalkVergeGroupCatalog,
    world: parseDurableId("player:world-d073cb55-0c00-4350-a441-c012b3f082aa", ""),
    timeline: parseDurableId("player:root-d073cb55-0c00-4350-a441-c012b3f082aa", ""),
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

/** Exercise the public installed path, not direct fixture construction. The
 * only mock takes away one real renderer during the independent F11 check. */
async function approveAndReplay(
  base: Awaited<ReturnType<typeof source>>,
  draft: GenerationDraft,
  window: VergeSelectionWindow,
  chosen: VergeSelection,
) {
  const { world, original, genesis } = base;
  const command = canonicalJson(draft);
  const review = (journal: WorldJournal) =>
    reviewSelectedSidewalkVerge(journal, command, window, chosen, signal);

  const stale = WorldJournal.recover(genesis, structuredClone(original));
  const staleReview = await review(stale);
  assert(staleReview.kind === "Reviewed", canonicalJson(staleReview));
  stale.acquireWriter();
  const replacement = stale.captureRootCheckpoint();
  expect(await applyReviewedSidewalkVerge(stale, staleReview, signal)).toEqual({
    kind: "Unresolved",
    reason: "Stale",
  });
  expect(stale.captureRootCheckpoint()).toStrictEqual(replacement);

  const lost = WorldJournal.recover(genesis, structuredClone(original));
  const lostReview = await review(lost);
  assert(lostReview.kind === "Reviewed", canonicalJson(lostReview));
  const kit = await siteForLock(genesis.catalog);
  const clocks = kit.stock.rows.filter(
    (row) => row.type === "civic-fixtures:Clock" && installedStock.nativeGroundFixture(row),
  );
  expect(clocks).toHaveLength(1);
  const renderer = installedStock.nativeGroundFixture;
  const prepare = lost.prepare.bind(lost);
  // The solver submits a genuine proposal with all roles. Withdraw the only
  // clock after preparation reaches its independent verification callback.
  // This distinguishes actual physical rechecking from reusing the review.
  const cut = vi.spyOn(lost, "prepare").mockImplementation((attempt, proposal, verify) =>
    prepare(attempt, proposal, async (candidate) => {
      const omission = vi
        .spyOn(installedStock, "nativeGroundFixture")
        .mockImplementation((r) => (r.type === "civic-fixtures:Clock" ? undefined : renderer(r)));
      try {
        const verdict = await verify(candidate);
        expect(omission).toHaveBeenCalled();
        return verdict;
      } finally {
        omission.mockRestore();
      }
    }),
  );
  try {
    expect(await applyReviewedSidewalkVerge(lost, lostReview, signal)).toEqual({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(cut).toHaveBeenCalledOnce();
  } finally {
    cut.mockRestore();
  }
  const refused = lost.captureRootCheckpoint();
  expect(refused.batches).toStrictEqual(original.batches);
  expect(refused.head.revision).toBe(1);
  expect(lost.receipt(parseDurableId(draft.commandId, ""))?.kind).toBe("Cancelled");

  const changedScope = canonicalJson({
    ...draft,
    scope: {
      ...draft.scope,
      max: [draft.scope.max[0] - 0.5, draft.scope.max[1], draft.scope.max[2]],
    },
  });
  expect(await reviewSelectedSidewalkVerge(world, changedScope, window, chosen, signal)).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  const approved = await review(world);
  assert(approved.kind === "Reviewed", canonicalJson(approved));
  expect(approved.intent).toBe(chosen.intent);
  expect(approved.hash).not.toBe(approved.intent);
  expect(world.captureRootCheckpoint()).toStrictEqual(original);
  expect(await applyReviewedSidewalkVerge(world, structuredClone(approved), signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(await applyReviewedSidewalkVerge(lost, approved, signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(world.captureRootCheckpoint()).toStrictEqual(original);
  const result = await applyReviewedSidewalkVerge(world, approved, signal);
  assert(result.kind === "Committed", canonicalJson(result));
  expect(result.outcome.hash).toBe(approved.hash);
  const saved = world.captureRootCheckpoint();
  expect(saved.head.revision).toBe(2);
  expect(saved.batches[0]).toStrictEqual(original.batches[0]);
  expect(saved.batches[1]?.events.map(({ kind }) => kind)).toEqual(
    chosen.bodies.flatMap(() => ["Entity.Genesis", "Asset.Bind"]),
  );
  expect(await applyReviewedSidewalkVerge(world, approved, signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(world.captureRootCheckpoint()).toStrictEqual(saved);

  const opened = await continueSaved(saved);
  const cold = opened.journal.snapshot();
  const view = await readPlayerSiteCompanions(opened.capability, opened.journal, signal);
  assert(view);
  expect(view.members).toHaveLength(chosen.bodies.length);
  const expected = new Map<string, (typeof view.members)[number]["cell"]>();
  for (const body of chosen.bodies) {
    const owner = result.outcome.bindings[body.role];
    const member = view.members.find(({ asset }) => asset.owner === owner);
    assert(member?.native && owner);
    expect(member.asset.pose).toEqual(body.pose);
    expect(member.asset.recipe.provider).toBe(body.provider);
    expect(member.asset.recipe.outputType).toBe(body.type);
    expect(member.native.near.geometry.length).toBeGreaterThan(0);
    expect(member.native.far.geometry.length).toBeGreaterThan(0);
    expect(member.cell).toEqual(body.source.page);
    expected.set(owner, member.cell);
  }
  const field = planCompanionField(view, kit);
  assert(field.kind === "Planned");
  const pages = new Map([...expected.values()].map((cell) => [cell.join(":"), cell]));
  for (const [key, cell] of pages) {
    const owners = new Set([...expected].filter(([, c]) => c.join(":") === key).map(([id]) => id));
    for (const tier of ["near", "far"] as const) {
      const ground = buildFrontierBlock(field, cell, tier).geometry;
      const projected = await prepareCompanionPage(field, cell, ground, 1.5 * 1024 * 1024, signal);
      assert(projected && (await projected.verify()));
      expect(
        new Set(projected.display.flatMap(({ parts }) => parts.map(({ owner }) => owner))),
      ).toEqual(owners);
      expect(
        new Set(
          projected.contacts
            .filter(({ contact }) => contact.indices.length)
            .map(({ owner }) => owner),
        ),
      ).toEqual(owners);
    }
  }
  expect(opened.journal.snapshot()).toStrictEqual(cold);
}

it("chooses a mixed population without positions, publishes only the approved native offer, and opens both cold tiers", async () => {
  const base = await source();
  const { genesis, world, street, original } = base;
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
  await approveAndReplay(base, draft, window, value);
}, 100_000);
