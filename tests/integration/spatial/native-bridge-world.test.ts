import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { nativeBridgeCatalog } from "../../../apps/client/composition/site/native-bridge.edition";
import { nativeConnectCatalog } from "../../../apps/client/composition/site/native-connect.edition";
import {
  nativeBridgeDraft,
  routeBridge,
  type NativeBridgeDemand,
} from "../../../apps/client/composition/transport/native-bridge-contract";
import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import { measureNativeWetBridge } from "../../../apps/client/composition/transport/native-bridge-geometry";
import { siteRoot } from "@scenurgy/settlement-pack";
import {
  nativeBridgeGeneration,
  nativeBridgeOwner,
  nativeBridgeSite,
  restoreNativeBridge,
  reviewNativeBridge,
} from "../../../apps/client/composition/transport/native-bridge";

const id = (label: string) => parseDurableId("wet-route-test:" + label, "");
const signal = new AbortController().signal;
const cases = [
  { seed: 55861, pitch: 4.5, rotate: false, size: 20, widthMm: 2000, height: 1.25, slabMm: 250 },
  { seed: 89343, pitch: 5.25, rotate: true, size: 19, widthMm: 2500, height: 1.5, slabMm: 375 },
] as const;
type Profile = (typeof cases)[number];

async function fixture(profile: Profile, material: "wet" | "dry" = "wet") {
  const { seed, pitch, rotate, size, widthMm, height, slabMm } = profile;
  const xy = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const samples: SiteSample[] = [];
  const row = rotate ? 6 : 7;
  for (let z = row - 1; z <= row + 1; z++)
    for (let x = 1; x <= 17; x++) {
      const at = xy(x, z);
      if ((x === 8 || x === 9) && material !== "dry") continue;
      samples.push({ at, layer: "height", value: 0.5 });
      samples.push({ at, layer: "clear", value: 1 });
    }
  if (material !== "dry")
    for (let z = 0; z < size; z++)
      for (const x of [8, 9]) samples.push({ at: xy(x, z), layer: "water", value: 1 });
  const site: SiteSketch = {
    size,
    cellSize: pitch,
    relief: height * 2,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.73, richness: 0.48, hue: 203 },
    samples,
    links: [],
    items: [],
    courses: [
      { id: "west", layer: "road", vertices: [xy(2, row), xy(5, row)] },
      { id: "east", layer: "road", vertices: [xy(12, row), xy(16, row)] },
    ],
  };
  const demand: NativeBridgeDemand = {
    stations: rotate ? [xy(12, row), xy(5, row)] : [xy(5, row), xy(12, row)],
    widthMm,
    headroomMm: 2750,
    gradePermille: 150,
    clearanceMm: 1000,
    bearingMm: 500,
    slabMm,
    piers: 0,
  };
  const [kit, host] = await Promise.all([nativeBridgeSite(), nativeBridgeGeneration()]);
  const genesis = {
    world: id("estuary"),
    timeline: id("original"),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const painted = await host.handle(journal, siteDraft(genesis, site), signal);
  if (painted.kind !== "Committed") throw Error(canonicalJson(painted));
  return { kit, host, genesis, journal, demand };
}

it.each(cases)(
  "publishes and cold rebuilds a real wet native clear span at pitch $pitch",
  async (profile) => {
    const { kit, host, genesis, journal, demand } = await fixture(profile);
    const original = journal.captureRootCheckpoint();
    expect(kit.metadata.lock).toBe(nativeBridgeCatalog);
    expect(kit.metadata.lock).not.toBe(nativeConnectCatalog);
    expect((await bundledSite()).metadata.packPin(routeBridge.namespace)).toBeUndefined();
    const request = canonicalJson(nativeBridgeDraft(journal.head(), id("connect"), demand));
    const review = await reviewNativeBridge(journal, request, signal);
    if (!review) throw Error("No measured wet road review");
    expect(journal.captureRootCheckpoint()).toEqual(original);
    const answer = await host.handle(journal, request, signal, review);
    if (answer.kind !== "Committed") throw Error(canonicalJson(answer));
    const owner = nativeBridgeOwner(answer.outcome.hash);
    const stored = journal.captureRootCheckpoint();
    expect(stored.batches[0]).toEqual(original.batches[0]);
    expect(stored.batches[1]?.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    expect(journal.read().asset(owner)?.recipe.provider).toBe(routeBridge.provider);
    const cold = WorldJournal.recover(genesis, structuredClone(stored));
    const fork = cold.fork(id("view"));
    expect((await siteForLock(fork.head().catalog)).metadata.lock).toBe(nativeBridgeCatalog);
    const found = await restoreNativeBridge(fork, owner, signal);
    if (!found) throw Error("Wet crossing failed cold recovery");
    expect(found.asset).toEqual(journal.read().asset(owner));
    expect(found.geometry.map(({ id: part }) => part)).toEqual(["entrance", "bridge", "exit"]);
    const deck = found.geometry[1],
      collision = found.contacts[1];
    if (!deck || !collision) throw Error("Missing indexed bridge surfaces");
    const ys = (values: Float32Array) => [...new Set(values.filter((_v, i) => i % 3 === 1))].sort();
    const top = profile.height + profile.slabMm / 1000;
    expect(ys(deck.positions)).toEqual([profile.height, top]);
    expect(ys(collision.positions)).toEqual([profile.height, top]);
    const water = found.original.batches.filter((b) => b.material === "water");
    expect(water.some((b) => b.parts.some((p) => p.part === "water"))).toBe(true);
    expect(cold.captureRootCheckpoint()).toEqual(stored);
  },
  25_000,
);

it("rejects both submerged feet and more clearance than the original water allows, without mutating the World", async () => {
  const { kit, host, journal, demand } = await fixture(cases[0]);
  const before = journal.captureRootCheckpoint();
  for (const [label, edit] of [
    ["foot", { piers: 1 }],
    ["under", { clearanceMm: 1375 }],
  ] as const) {
    const request = canonicalJson(
      nativeBridgeDraft(journal.head(), id(label), { ...demand, ...edit }),
    );
    expect(await reviewNativeBridge(journal, request, signal)).toBeUndefined();
    await expect(host.handle(journal, request, signal)).rejects.toMatchObject({
      code: "Unauthorized",
    });
    // Even a structurally matching host review cannot replace actual physical
    // evidence. F11 rejects the intent and retires that single-use claim.
    const baseline = journal.snapshot();
    const admitted = await new GenerationGateway(
      kit.metadata,
      siteAuthority(baseline.head, kit),
    ).admit(request);
    if (admitted.kind !== "Admitted") throw Error("Expected one valid explicit bridge demand");
    const denied = await host.handle(journal, request, signal, {
      ...baseline,
      hash: admitted.hash,
    });
    expect(denied).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.receipt(id(label))?.kind).toBe("Cancelled");
    expect(journal.captureRootCheckpoint().batches).toEqual(before.batches);
    expect(journal.read().byType(routeBridge.type, undefined, 4)).toEqual([]);
  }
}, 20_000);

it("cannot substitute a dry gap for an actual measured wet band", async () => {
  const { journal, demand } = await fixture(cases[0], "dry");
  const request = canonicalJson(nativeBridgeDraft(journal.head(), id("dry"), demand));
  expect(await reviewNativeBridge(journal, request, signal)).toBeUndefined();
}, 15_000);

it("checks physical banks and water even when the known-positive wet flags are unchanged", async () => {
  const { kit, journal, demand } = await fixture(cases[0]);
  const { head, view } = journal.snapshot();
  const site = await readIndexedRoadSite(
    journal,
    kit,
    () => journal.head() === head && journal.read() === view,
    signal,
    true,
    true,
  );
  const [root] = view.byType(siteRoot, undefined, 2);
  const terrain = root && view.asset(root.id);
  if (!site?.wet || !terrain) throw Error("Missing real wet and native soil streams");
  const wet = site.wet;
  const owner = id("candidate");
  expect(await measureNativeWetBridge(site, terrain, owner, demand, signal)).toBeDefined();
  const moveY = (positions: Float32Array, dy: number) =>
    positions.map((v, i) => (i % 3 === 1 ? v + dy : v));
  const raiseWater = {
    ...site,
    wet: { ...wet, fluid: { ...wet.fluid, positions: moveY(wet.fluid.positions, 0.375) } },
  };
  const lowerNativeBank = {
    ...site,
    wet: {
      ...wet,
      ground: {
        ...wet.ground,
        collision: {
          ...wet.ground.collision,
          positions: moveY(wet.ground.collision.positions, -0.125),
        },
      },
    },
  };
  // Neither alteration moved a tile or either dry road in the existing plan.
  // The raised sheet remains below the structure, but encroaches into the
  // measured hydraulic requirement; the lowered native seat leaves a gap.
  expect(await measureNativeWetBridge(raiseWater, terrain, owner, demand, signal)).toBeUndefined();
  expect(
    await measureNativeWetBridge(lowerNativeBank, terrain, owner, demand, signal),
  ).toBeUndefined();
}, 20_000);
