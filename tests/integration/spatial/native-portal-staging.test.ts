import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  nativePortalCatalog,
  loadNativePortalSite,
} from "../../../apps/client/composition/site/native-portals.edition";
import { nativeOverpassCatalog } from "../../../apps/client/composition/site/native-overpass.edition";
import {
  nativePortalGeneration,
  nativePortalSite,
  readNativePortalPair,
  reviewStageNativePortal,
} from "../../../apps/client/composition/transport/retained-portals";
import {
  nativePortalOwner,
  stageNativePortalDraft,
} from "../../../apps/client/composition/transport/retained-portals/contract";
import type { NativeOverpassDemand } from "../../../apps/client/composition/transport/native-overpass-contract";
import {
  readRetainedNativeRoadMesh,
  retainedNativeRoadCurrent,
} from "../../../apps/client/composition/transport/retained-native-curve-port";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (key: string) => parseDurableId("native-portals-test:" + key, "");
const signal = new AbortController().signal;

it("retains these opt-in providers under their own exact catalog", async () => {
  const kit = await loadNativePortalSite();
  expect(kit.metadata.lock).toBe(nativePortalCatalog);
  expect(kit.metadata.lock).not.toBe(nativeOverpassCatalog);
});

const examples = [
  { seed: 98751, pitch: 4.5, size: 20, rotated: false, span: 12000, width: 2500 },
  { seed: 452105, pitch: 5.25, size: 19, rotated: true, span: 12000, width: 2250 },
] as const;
type Example = (typeof examples)[number];

async function makeWorld(profile: Example) {
  const host = await nativePortalGeneration();
  const genesis = {
    world: id("world-" + profile.seed),
    timeline: id("root"),
    catalog: nativePortalCatalog,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(genesis);
  const { pitch, size, rotated, span, width } = profile;
  const xy = (x: number, z: number): Cell => (rotated ? [z, size - 1 - x] : [x, z]);
  const d = (key: number): NativeOverpassDemand => ({
    station: key === 0 ? xy(5, 5) : xy(10, 10),
    lowerAxis: (key === 0 ? 0 : 1) ^ Number(rotated) ? 1 : 0,
    lowerWidthMm: 2000,
    lowerReachMm: 3750,
    lowerHeadroomMm: 3500,
    upperWidthMm: width,
    upperHeadroomMm: 2500,
    spanMm: span,
    riseMm: key === 0 ? 4000 : 4750,
    slabMm: 375,
  });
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
    style: { period: 0.54, richness: 0.35, hue: 27 },
    courses: [
      { id: "western-ground", layer: "road", vertices: [xy(2, 5), xy(8, 5)] },
      { id: "eastern-ground", layer: "road", vertices: [xy(10, 7), xy(10, 13)] },
    ],
  };
  const first = await host.handle(world, siteDraft(genesis, sketch), signal);
  expect(first, canonicalJson(first)).toMatchObject({ kind: "Committed" });
  return { world, host, genesis, d };
}

type Fixture = Awaited<ReturnType<typeof makeWorld>>;

function command({ world }: Fixture, name: string, demand: NativeOverpassDemand) {
  return canonicalJson(stageNativePortalDraft(world.head(), id(name), demand));
}

async function add(fixture: Fixture, suffix: string, demand: NativeOverpassDemand) {
  const raw = command(fixture, suffix, demand);
  const review = await reviewStageNativePortal(fixture.world, raw, signal);
  if (!review)
    throw Error("No independently measured stage " + suffix + " on " + fixture.genesis.seed);
  const result = await fixture.host.handle(fixture.world, raw, signal, review);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const owner = nativePortalOwner(result.outcome.hash);
  const asset = fixture.world.read().asset(owner);
  if (!asset) throw Error("Missing real native owner");
  return { owner, recipe: asset.recipe.digest, end: "positive" as const };
}

it.each(examples)(
  "stages two real separate native deck births, recovers both cuts at pitch $pitch",
  async (profile) => {
    const fixture = await makeWorld(profile);
    const { world, genesis, d, host } = fixture;
    const primary = await add(fixture, "first", d(profile.rotated ? 1 : 0));
    const initial = world.read().asset(primary.owner);
    expect(world.head().revision).toBe(2);
    const secondary = await add(fixture, "second", d(profile.rotated ? 0 : 1));
    const selected = [primary, { ...secondary, end: "negative" }] as const;
    expect(world.head().revision).toBe(3);
    expect(world.read().asset(primary.owner)).toBe(initial);
    expect(world.birthBatch(primary.owner)?.revision).toBe(2);
    expect(world.birthBatch(secondary.owner)?.revision).toBe(3);
    expect(world.receipt(id("first"))?.kind).toBe("Committed");
    expect(world.receipt(id("second"))?.kind).toBe("Committed");

    const historical = world.captureRootCheckpoint();
    const pair = await readNativePortalPair(world, selected, signal);
    if (!pair) throw Error("No fully authenticated ordered pair");
    expect(pair.ends.map(({ token }) => token.owner)).toEqual([primary.owner, secondary.owner]);
    expect(pair.ends[0].cut.center[1]).not.toBe(pair.ends[1].cut.center[1]);
    expect(pair.ends.map(({ cut }) => cut.widthMm)).toEqual([profile.width, profile.width]);
    const cold = WorldJournal.recover(genesis, structuredClone(historical));
    const restored = await readNativePortalPair(cold, selected, signal);
    expect(restored?.witness).toBe(pair.witness);
    expect(readRetainedNativeRoadMesh(cold, pair.ends[0].token)).toBeUndefined();
    const fork = cold.fork(id("inspection"));
    const continued = await readNativePortalPair(fork, selected, signal);
    if (!continued) throw Error("No independent inherited native cuts");
    expect(continued.witness).not.toBe(pair.witness);
    expect(continued.ends.map(({ cut }) => cut)).toEqual(pair.ends.map(({ cut }) => cut));
    expect(continued.ends.map(({ token }) => token.birth)).toEqual([2, 3]);
    expect(await readNativePortalPair(fork, [primary, primary], signal)).toBeUndefined();
    expect(
      await readNativePortalPair(
        fork,
        [{ ...primary, recipe: secondary.recipe }, secondary],
        signal,
      ),
    ).toBeUndefined();
    expect(
      await readNativePortalPair(fork, [primary, { ...secondary, owner: id("unbound") }], signal),
    ).toBeUndefined();
    const noThird = command(fixture, "third", d(0));
    expect(await reviewStageNativePortal(world, noThird, signal)).toBeUndefined();
    await expect(host.handle(world, noThird, signal)).rejects.toThrow(/exact review/i);
    expect(world.captureRootCheckpoint()).toStrictEqual(historical);

    for (const { token, cut } of continued.ends) {
      const mesh = readRetainedNativeRoadMesh(fork, token);
      if (!mesh) throw Error("Retained native body not available");
      for (const stream of ["geometry", "collision"] as const) {
        await withNativeContacts(
          {
            frame: token.frame,
            covered: { min: [-48, -2, -48], max: [48, 16, 48] },
            bodies: mesh[stream].map((contact) => ({ owner: token.owner, contact })),
            profile: { radius: 0.2, height: 2, maxDistance: 8, endpointError: 1e-5 },
          },
          ({ ray }) => {
            for (const edgeFactor of [-0.4, 0, 0.4]) {
              const point: [number, number, number] = [...cut.center];
              point[cut.axis === 0 ? 2 : 0] += (cut.widthMm / 1000) * edgeFactor;
              point[cut.axis] -= 0.25 * cut.outward;
              const cast = ([x, y, z]: Vec3) => ray([x, y + 1, z], [x, y - 0.15, z]);
              expect(cast(point)).toMatchObject({ kind: "Hit", owner: token.owner });
              point[cut.axis] += 0.5 * cut.outward;
              expect(cast(point)).toMatchObject({ kind: "Miss" });
            }
          },
        );
      }
    }
  },
);

it("withholds an overlapping deck, and retires stale review without any third owner or partial event", async () => {
  const fixture = await makeWorld(examples[0]);
  const { world, host, d } = fixture;
  const first = await add(fixture, "first-stale-case", d(0));
  const before = world.captureRootCheckpoint();
  const overlapping = command(fixture, "overlap", { ...d(0), riseMm: 4250 });
  expect(await reviewStageNativePortal(world, overlapping, signal)).toBeUndefined();
  expect(world.captureRootCheckpoint()).toStrictEqual(before);
  // A structurally current host review is not enough: ordinary measured dispatch
  // still refuses the physical overlap and retires only the reviewed command.
  const kit = await nativePortalSite();
  const baseline = world.snapshot();
  const draft = await new GenerationGateway(kit.metadata, siteAuthority(baseline.head, kit)).admit(
    overlapping,
  );
  if (draft.kind !== "Admitted") throw Error("Expected a syntactically valid overlapping deck");
  expect(
    await host.handle(world, overlapping, signal, { ...baseline, hash: draft.hash }),
  ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(world.captureRootCheckpoint().batches).toStrictEqual(before.batches);
  expect(world.receipt(id("overlap"))?.kind).toBe("Cancelled");
  const legitimate = command(fixture, "pending-valid", d(1));
  const stale = await reviewStageNativePortal(world, legitimate, signal);
  if (!stale) throw Error("Could not obtain a genuinely admissible second-stage review");
  await add(fixture, "other-second-stage", d(1));
  const after = world.captureRootCheckpoint();
  await expect(host.handle(world, legitimate, signal, stale)).rejects.toMatchObject({
    code: "StaleRevision",
  });
  expect(world.captureRootCheckpoint()).toStrictEqual(after);
  expect(world.receipt(id("pending-valid"))).toBeUndefined();
  const aborted = new AbortController();
  const second = world.batchAtRevision(3)?.outcome.bindings.deck;
  const asset = second && world.read().asset(second);
  if (!second || !asset) throw Error("No second physical birth");
  const pair = await readNativePortalPair(
    world,
    [first, { owner: second, recipe: asset.recipe.digest, end: "positive" }],
    aborted.signal,
  );
  if (!pair) throw Error("No initially live pair to fence");
  aborted.abort();
  expect(retainedNativeRoadCurrent(world, pair.ends[0].token)).toBe(false);
  expect(readRetainedNativeRoadMesh(world, pair.ends[1].token)).toBeUndefined();
});
