import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { buildRoadway } from "@scenurgy/routes-pack/roadway";
import { offset, routeFrame, shift, type RoutePath } from "@scenurgy/routes-pack/core";
import { WorldJournal } from "@scenurgy/world";
import {
  nativeOverpassDraft,
  type NativeOverpassDemand,
} from "../../../apps/client/composition/transport/native-overpass-contract";
import {
  nativeOverpassGeneration,
  nativeOverpassOwner,
  nativeOverpassSite,
  restoreNativeOverpass,
  reviewNativeOverpass,
} from "../../../apps/client/composition/transport/native-overpass";
import {
  readRetainedNativeRoad,
  readRetainedNativeRoadMesh,
} from "../../../apps/client/composition/transport/retained-native-curve-port";
import {
  observeRetainedNativeCurveBranch,
  type RetainedNativeCurveBranch,
} from "../../../apps/client/composition/transport/native-curve-bed";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (value: string) => parseDurableId("native-curve-incident:" + value, "");
const stop = new AbortController().signal;
const examples = [
  {
    pitch: 4.5,
    size: 20,
    turned: false,
    side: 1,
    deck: 16000,
    width: 2500,
    rise: 4500,
    turn: 46,
    length: 18,
    grade: 0.625,
    seed: 743143,
  },
  {
    pitch: 5.25,
    size: 19,
    turned: true,
    side: -1,
    deck: 12000,
    width: 2250,
    rise: 4750,
    turn: -42,
    length: 19,
    grade: 0.875,
    seed: 364199,
  },
] as const;
type Example = (typeof examples)[number];

async function authored(profile: Example) {
  const [kit, host] = await Promise.all([nativeOverpassSite(), nativeOverpassGeneration()]);
  const { pitch, size, turned, rise, deck, width } = profile;
  const xy = (x: number, z: number): Cell => (turned ? [z, x] : [x, z]);
  const genesis = {
    world: id("world-" + String(profile.seed)),
    timeline: id("original"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(genesis);
  const site: SiteSketch = {
    size,
    cellSize: pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    items: [],
    links: [],
    samples: [],
    style: { period: 0.6, richness: 0.4, hue: 94 },
    courses: [{ id: "original-lower-road", layer: "road", vertices: [xy(3, 8), xy(15, 8)] }],
  };
  const first = await host.handle(world, siteDraft(genesis, site), stop);
  expect(first, canonicalJson(first)).toMatchObject({ kind: "Committed" });
  const demand = {
    station: xy(9, 8),
    lowerAxis: turned ? 1 : 0,
    lowerWidthMm: 2000,
    lowerHeadroomMm: 3875,
    lowerReachMm: 3750,
    upperWidthMm: width,
    upperHeadroomMm: 2500,
    spanMm: deck,
    riseMm: rise,
    slabMm: 500,
  } as const satisfies NativeOverpassDemand;
  const raw = canonicalJson(nativeOverpassDraft(world.head(), id("old-native-deck"), demand));
  const approved = await reviewNativeOverpass(world, raw, stop);
  if (!approved) throw Error("No real old deck to recover");
  const finished = await host.handle(world, raw, stop, approved);
  if (finished.kind !== "Committed") throw Error(canonicalJson(finished));
  const owner = nativeOverpassOwner(finished.outcome.hash);
  const centre = (a: number) => (a + 0.5 - size / 2) * pitch;
  const [x, z] = demand.station.map(centre) as [number, number];
  const outward = (profile.side * deck) / 2000;
  const origin: Vec3 = turned ? [x + outward, rise / 1000, z] : [x, rise / 1000, z + outward];
  const heading = turned ? (profile.side > 0 ? 90 : 270) : profile.side > 0 ? 0 : 180;
  const path = {
    origin,
    heading,
    length: profile.length,
    bend: profile.turn,
    rise: profile.grade,
    easing: 1,
  } satisfies RoutePath;
  return { kit, world, genesis, path, owner };
}

async function candidate(
  profile: Example,
  path: RoutePath,
  port: RetainedNativeCurveBranch["port"],
  level: 0 | 2,
) {
  const road = await buildRoadway(
    path,
    {
      lanes: 1,
      laneWidth: profile.width / 1000,
      thickness: 0.5,
      walkLeft: 0,
      walkRight: 0,
      shoulder: 0,
      stripe: 0,
      edgeLine: 0,
      doubleLine: 0,
      reflectorPitch: 0,
      crackDensity: 0,
    },
    level,
  );
  return {
    path,
    connectedEnd: "start",
    port,
    fullWidthMm: profile.width,
    depthMm: 500,
    minWidthMm: profile.width - 50,
    minInsideRadiusMm: 15000,
    gradePermille: 125,
    headroomMm: 2500,
    bed: id("proposed-retainer"),
    road: {
      id: id("proposed-curve"),
      frame: siteFrame,
      geometry: road.meshes,
      collision: [
        {
          positions: road.contact,
          indices: Uint16Array.from({ length: road.contact.length / 3 }, (_, i) => i),
        },
      ],
    },
  } as const satisfies RetainedNativeCurveBranch;
}

it.each(examples)(
  "measures the full native branch from one real retained deck at $pitch",
  async (profile) => {
    const { world, kit, genesis, owner, path } = await authored(profile);
    const retained = world.captureRootCheckpoint();
    const port = await readRetainedNativeRoad(world, owner, restoreNativeOverpass, stop);
    if (!port) throw Error("No authenticated retained deck body");
    expect(port.birth).toBe(2);
    expect(port.recipe).toBe(world.read().asset(owner)?.recipe.digest);
    expect(readRetainedNativeRoadMesh(world, { ...port })).toBeUndefined();
    const cold = WorldJournal.recover(genesis, structuredClone(retained));
    const fork = cold.fork(id("inspection-child"));
    expect(readRetainedNativeRoadMesh(fork, port)).toBeUndefined();
    const inherited = await readRetainedNativeRoad(fork, owner, restoreNativeOverpass, stop);
    if (!inherited) throw Error("Cold fork did not issue a fresh retained owner read");
    expect(inherited.owner).toBe(port.owner);
    expect(inherited.receipt).not.toBe(port.receipt);

    for (const [journal, token, level] of [
      [world, port, 0],
      [fork, inherited, 2],
    ] as const) {
      const input = await candidate(profile, path, token, level);
      const attached = await observeRetainedNativeCurveBranch(journal, kit, input, level, stop);
      if (!attached)
        throw Error("A matched true retained mouth or full dry bearing did not verify");
      expect(attached.connection).toEqual({
        end: "start",
        owner,
        recipe: token.recipe,
        receipt: token.receipt,
      });
      expect(attached.evidence.gradePermille).toBeGreaterThan(30);
      const old = readRetainedNativeRoadMesh(journal, token);
      if (!old) throw Error("Retained read expired");
      for (const stream of ["geometry", "collision"] as const)
        await withNativeContacts(
          {
            frame: token.frame,
            covered: { min: [-48, -2, -48], max: [48, 14, 48] },
            bodies: [old, input.road, attached.bed].flatMap((stock) =>
              stock[stream].map((contact) => ({ owner: stock.id, contact })),
            ),
            profile: { radius: 0.21, height: 2, maxDistance: 12, endpointError: 1e-5 },
          },
          ({ ray, sweep }) => {
            const start = routeFrame(path, 0);
            for (const side of [-0.33, 0, 0.33]) {
              const oldSide = shift(
                offset(start, (profile.width / 1000) * side),
                start.forward,
                -0.15,
              );
              const newSide = offset(routeFrame(path, 0.025), (profile.width / 1000) * side);
              for (const [p, source] of [
                [oldSide, old.id],
                [newSide, input.road.id],
              ] as const) {
                expect(ray([p[0], p[1] + 1, p[2]], [p[0], p[1] - 0.1, p[2]])).toMatchObject({
                  kind: "Hit",
                  owner: source,
                });
              }
              expect(
                sweep(
                  [oldSide[0], oldSide[1] + 1.55, oldSide[2]],
                  [newSide[0], newSide[1] + 1.55, newSide[2]],
                ),
              ).toMatchObject({ kind: "Clear" });
            }
          },
        );
    }
    expect(world.captureRootCheckpoint()).toEqual(retained);
    expect(cold.captureRootCheckpoint()).toEqual(retained);
  },
  30_000,
);

it("rejects a shifted retained native mouth and does not use a same-geometry copied read as permission", async () => {
  const { world, kit, owner, path } = await authored(examples[0]);
  const before = world.captureRootCheckpoint();
  const projection = await readRetainedNativeRoad(world, owner, restoreNativeOverpass, stop);
  if (!projection) throw Error("No approved source");
  // Preserve the exact old binding and visible deck. Only the actual native
  // stock contents at an indexed cap are altered after independent replay.
  const corrupt: typeof restoreNativeOverpass = async (...args) => {
    const stock = await restoreNativeOverpass(...args);
    if (!stock) return;
    const top = stock.contacts[0];
    if (!top) throw Error("Missing deck mesh");
    const positions = top.positions.map((v, i, xyz) =>
      i % 3 === 1 && xyz[i + 1] === path.origin[2] ? v + 0.125 : v,
    );
    expect(positions).not.toEqual(top.positions);
    return { ...stock, contacts: [{ ...top, positions }, ...stock.contacts.slice(1)] };
  };
  expect(await readRetainedNativeRoad(world, owner, corrupt, stop)).toBeUndefined();
  const wish = await candidate(examples[0], path, projection, 0);
  expect(
    await observeRetainedNativeCurveBranch(
      world,
      kit,
      { ...wish, port: { ...projection } },
      0,
      stop,
    ),
  ).toBeUndefined();
  const reverse = await candidate(
    examples[0],
    { ...path, heading: path.heading + 180 },
    projection,
    0,
  );
  expect(await observeRetainedNativeCurveBranch(world, kit, reverse, 0, stop)).toBeUndefined();
  expect(world.captureRootCheckpoint()).toEqual(before);
}, 25_000);
