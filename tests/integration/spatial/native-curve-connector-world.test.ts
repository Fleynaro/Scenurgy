import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { offset, routeFrame, shift } from "@scenurgy/routes-pack/core";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  loadNativeCurveSite,
  nativeCurveCatalog,
} from "../../../apps/client/composition/site/native-curve.edition";
import { nativePortalCatalog } from "../../../apps/client/composition/site/native-portals.edition";
import {
  nativeCurveGeneration,
  nativeCurveSite,
  restoreNativeCurve,
  reviewNativeCurve,
} from "../../../apps/client/composition/transport/curve-connector";
import {
  connectNativeCurveDraft,
  nativeCurve,
  nativeCurveOwner,
  type NativeCurveDemand,
} from "../../../apps/client/composition/transport/curve-connector/contract";
import {
  nativePortalOwner,
  stageNativePortalDraft,
} from "../../../apps/client/composition/transport/retained-portals/contract";
import type { NativeOverpassDemand } from "../../../apps/client/composition/transport/native-overpass-contract";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (v: string) => parseDurableId("native-curve-world:" + v, "");
const stop = new AbortController().signal;

it("pins the reviewed connected edition without replacing staged-only stock", async () => {
  const kit = await loadNativeCurveSite();
  expect(kit.metadata.lock).toBe(nativeCurveCatalog);
  expect(kit.metadata.lock).not.toBe(nativePortalCatalog);
});

const profiles = [
  { pitch: 4.5, size: 20, reflected: false, seed: 98751, width: 2500 },
  { pitch: 5.25, size: 19, reflected: true, seed: 59152, width: 2250 },
] as const;
type Profile = (typeof profiles)[number];

async function stage(profile: Profile, blockedStrip = false) {
  const host = await nativeCurveGeneration();
  const genesis = {
    world: id("world-" + String(profile.seed)),
    timeline: id("root"),
    seed: parseWorldSeed(profile.seed),
    catalog: nativeCurveCatalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const { size, pitch, reflected, width } = profile;
  const xy = (x: number, z: number): Cell => (reflected ? [z, x] : [x, z]);
  const sketch: SiteSketch = {
    size,
    cellSize: pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    items: [],
    links: [],
    samples: [],
    style: { period: 0.5, richness: 0.39, hue: 90 },
    courses: [
      { id: "lower-diagonal-start", layer: "road", vertices: [xy(2, 5), xy(8, 5)] },
      { id: "lower-diagonal-end", layer: "road", vertices: [xy(10, 7), xy(10, 13)] },
      ...(blockedStrip
        ? [{ id: "protected-cross-lane", layer: "road" as const, vertices: [xy(6, 8), xy(8, 8)] }]
        : []),
    ],
  };
  const world = new WorldJournal(genesis);
  const original = await host.handle(world, siteDraft(genesis, sketch), stop);
  if (original.kind !== "Committed") throw Error(canonicalJson(original));
  const deck = async (i: number) => {
    const demand = {
      station: i === 0 ? xy(5, 5) : xy(10, 10),
      lowerAxis: (i === 0 ? 0 : 1) ^ Number(reflected) ? 1 : 0,
      lowerWidthMm: 2000,
      lowerReachMm: 3750,
      lowerHeadroomMm: 3500,
      upperWidthMm: width,
      upperHeadroomMm: 2500,
      spanMm: 12000,
      slabMm: 375,
      riseMm: i === 0 ? 4000 : 4750,
    } satisfies NativeOverpassDemand;
    const command = canonicalJson(
      stageNativePortalDraft(world.head(), id("stage-" + String(i)), demand),
    );
    const review = await reviewNativeCurve(world, command, stop);
    if (!review) throw Error("Unavailable physically supported staged native deck " + String(i));
    const published = await host.handle(world, command, stop, review);
    if (published.kind !== "Committed") throw Error(canonicalJson(published));
    const owner = nativePortalOwner(published.outcome.hash);
    const binding = world.read().asset(owner);
    if (!binding) throw Error("No stage owner");
    const end = i === 0 ? ("positive" as const) : ("negative" as const);
    return { owner, end, recipe: binding.recipe.digest };
  };
  let first, second;
  if (reflected) {
    second = await deck(1);
    first = await deck(0);
  } else {
    first = await deck(0);
    second = await deck(1);
  }
  const demand = {
    ends: [first, second],
    gradePermille: 100,
    minInsideRadiusMm: 10000,
    headroomMm: 2500,
    depthMm: 375,
    bounds: { min: [-26, -1, -26], max: [8, 9, 8] },
  } satisfies NativeCurveDemand;
  const lower = [xy(5, 5), xy(10, 10)].map(([x, z], i) => ({
    p: [(x + 0.5 - size / 2) * pitch, 0, (z + 0.5 - size / 2) * pitch] as const,
    axis: (i === 0 ? 0 : 1) ^ Number(reflected) ? ([0, 0, 1] as const) : ([1, 0, 0] as const),
  }));
  return { world, genesis, host, demand, lower };
}

const up = ([x, y, z]: Vec3, amount: number): Vec3 => [x, y + amount, z];

it.each(profiles)(
  "publishes and cold reopens a true connector at $pitch m Site pitch",
  async (profile) => {
    const { world, genesis, host, demand, lower } = await stage(profile);
    const baseline = world.snapshot();
    const old = world.read().occupancy(siteFrame, 10).assets;
    expect(old).toHaveLength(3);
    const command = canonicalJson(connectNativeCurveDraft(baseline.head, id("connector"), demand));
    const review = await reviewNativeCurve(world, command, stop);
    if (!review) throw Error("No fully supported Routes arc for these existing physical cuts");
    const committed = await host.handle(world, command, stop, review);
    if (committed.kind !== "Committed") throw Error(canonicalJson(committed));
    const owner = nativeCurveOwner(committed.outcome.hash);
    expect(committed.outcome.bindings).toMatchObject({
      [nativeCurve.role]: owner,
      [nativeCurve.first]: demand.ends[0].owner,
      [nativeCurve.second]: demand.ends[1].owner,
    });
    expect(world.head().revision).toBe(4);
    expect(world.birthBatch(owner)?.events.map((e) => e.kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    expect(world.birthBatch(owner)?.priorRevision).toBe(3);
    for (const binding of old) expect(world.read().asset(binding.owner)).toBe(binding);
    const saved = world.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const fork = cold.fork(id("continue"));
    const [near, far] = await Promise.all([
      restoreNativeCurve(cold, owner, stop, 0),
      restoreNativeCurve(fork, owner, stop, 2),
    ]);
    if (!near || !far) throw Error("Cold two-owner render/native readback failed");
    expect(near.asset).toEqual(world.read().asset(owner));
    expect(far.asset).toEqual(near.asset);
    expect(near.result.gradePermille).toBeGreaterThan(30);
    expect(far.result.gradePermille).toBeLessThan(demand.gradePermille);
    expect(near.path.bend).toBe(profile.reflected ? -90 : 90);
    expect(far.bed.geometry[0].indices.length).toBeLessThan(near.bed.geometry[0].indices.length);
    expect(far.bed.collision[0].indices).toEqual(near.bed.collision[0].indices);
    expect(far.original.sheets.path.collision).toEqual(near.original.sheets.path.collision);
    for (const proof of [near, far])
      for (const stream of ["geometry", "collision"] as const) {
        await withNativeContacts(
          {
            frame: proof.asset.frame,
            covered: { min: [-48, -2, -48], max: [48, 15, 48] },
            bodies: [
              ...[...proof.old, proof.road, proof.bed].flatMap((body) =>
                body[stream].map((contact) => ({ owner: body.id, contact })),
              ),
              { owner: proof.terrain.owner, contact: proof.original.sheets.path[stream] },
            ],
            profile: { radius: 0.2, height: 2, maxDistance: 10, endpointError: 1e-5 },
          },
          ({ ray, sweep }) => {
            const tilt = (t: number, lateral: number) => offset(routeFrame(proof.path, t), lateral);
            for (const t of [0.023, 0.25, 0.5, 0.75, 0.977])
              for (const u of [-0.39, 0, 0.39]) {
                const p = tilt(t, (u * profile.width) / 1000);
                expect(ray(up(p, 1), up(p, -0.2))).toMatchObject({ kind: "Hit", owner });
              }
            for (const s of [0, 1] as const) {
              const edge = routeFrame(proof.path, s);
              const outside = shift(edge.center, edge.forward, s === 0 ? -0.3 : 0.3);
              const inside = tilt(s === 0 ? 0.023 : 0.977, 0);
              expect(ray(up(outside, 1), up(outside, -0.1))).toMatchObject({
                kind: "Hit",
                owner: demand.ends[s].owner,
              });
              expect(sweep(up(outside, 1.55), up(inside, 1.55))).toMatchObject({ kind: "Clear" });
            }
            for (const { p, axis } of lower) {
              expect(ray(up(p, 0.75), up(p, -0.3))).toMatchObject({
                kind: "Hit",
                owner: proof.terrain.owner,
              });
              expect(ray(up(p, 0.2), up(p, 3.5))).toMatchObject({ kind: "Miss" });
              const a = shift(p, axis, -1.3),
                b = shift(p, axis, 1.3);
              expect(sweep(up(a, 1.55), up(b, 1.55))).toMatchObject({ kind: "Clear" });
            }
          },
        );
      }
    expect(world.captureRootCheckpoint()).toStrictEqual(saved);
    expect(cold.captureRootCheckpoint()).toStrictEqual(saved);
  },
  40_000,
);

it("atomically refuses wrong retained cuts, excessive grade, unprovable radius and too-small scope", async () => {
  const { world, host, demand } = await stage(profiles[0]);
  const baseline = world.snapshot();
  const started = world.captureRootCheckpoint();
  const kit = await nativeCurveSite();
  const varied = [
    {
      name: "wrong-outgoing-cut",
      patch: {
        ends: [{ ...demand.ends[0], end: "negative" }, demand.ends[1]],
      },
    },
    { name: "steep-for-contract", patch: { gradePermille: 20 } },
    { name: "missing-scoped-bearing", patch: { bounds: { ...demand.bounds, min: [-26, 1, -26] } } },
    { name: "too-large-radius", patch: { minInsideRadiusMm: 25000 } },
  ] as const satisfies readonly { name: string; patch: Partial<NativeCurveDemand> }[];
  for (const { name, patch } of varied) {
    const command = canonicalJson(
      connectNativeCurveDraft(world.head(), id(name), { ...demand, ...patch }),
    );
    expect(await reviewNativeCurve(world, command, stop)).toBeUndefined();
    const admitted = await new GenerationGateway(
      kit.metadata,
      siteAuthority(world.head(), kit),
    ).admit(command);
    if (admitted.kind !== "Admitted")
      throw Error("Expected a valid but physically not proved command");
    const result = await host.handle(world, command, stop, {
      ...world.snapshot(),
      hash: admitted.hash,
    });
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(world.captureRootCheckpoint().batches).toStrictEqual(started.batches);
    expect(world.read()).toBe(baseline.view);
  }
  for (const e of demand.ends) expect(world.read().asset(e.owner)?.recipe.digest).toBe(e.recipe);
  expect(world.read().byType(nativeCurve.type, undefined, 2)).toHaveLength(0);
}, 30_000);

it("cannot cover an actual protected native crossing below the proposed curve", async () => {
  const { world, host, demand } = await stage(profiles[0], true);
  const saved = world.captureRootCheckpoint();
  const head = world.head();
  const kit = await nativeCurveSite();
  const command = canonicalJson(connectNativeCurveDraft(head, id("blocked-arc"), demand));
  const old = world.snapshot();
  expect(await reviewNativeCurve(world, command, stop)).toBeUndefined();
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
    command,
  );
  if (admitted.kind !== "Admitted") throw Error("Expected original exact logical goal");
  expect(await host.handle(world, command, stop, { ...old, hash: admitted.hash })).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(world.captureRootCheckpoint().batches).toStrictEqual(saved.batches);
  expect(world.read()).toBe(old.view);
  expect(world.read().byType(nativeCurve.type, undefined, 2)).toHaveLength(0);
}, 30_000);
