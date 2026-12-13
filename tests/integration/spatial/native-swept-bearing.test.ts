import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { CurvedStripSource } from "@scenurgy/generation/routes/curved-strip";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { routeFrame, offset, shift, type RoutePath } from "@scenurgy/routes-pack/core";
import { buildRoadway, checkRoadJoin } from "@scenurgy/routes-pack/roadway";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { measureSupportedCurve } from "@scenurgy/settlement-pack/transport/swept-bed";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import {
  observeSupportedNativeCurve,
  type NativeCurveBedCandidate,
} from "../../../apps/client/composition/transport/native-curve-bed";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (value: string) => parseDurableId("native-sweep-bed:" + value, "");
const signal = new AbortController().signal;
const layouts = [
  {
    path: { origin: [-12, 2, -8], heading: 0, length: 28, bend: 90, rise: 2, easing: 1 },
    pitch: 4.5,
    width: 3250,
    depth: 500,
    radius: 15500,
    seed: 981739,
  },
  {
    path: { origin: [-29, 2.25, -14], heading: 33, length: 37, bend: -64, rise: 1.75, easing: 1 },
    pitch: 5.25,
    width: 3500,
    depth: 375,
    radius: 29500,
    seed: 363227,
  },
] as const satisfies readonly {
  path: RoutePath;
  pitch: number;
  width: number;
  depth: number;
  radius: number;
  seed: number;
}[];

type Shape = (typeof layouts)[number];
function contact(positions: Float32Array): RouteMesh {
  return { positions, indices: Uint16Array.from({ length: positions.length / 3 }, (_, i) => i) };
}
function source(name: string, native: Awaited<ReturnType<typeof buildRoadway>>): CurvedStripSource {
  return {
    id: id(name),
    frame: siteFrame,
    collision: [contact(native.contact)],
    geometry: native.meshes,
  };
}
async function candidate(profile: Shape, level: 0 | 1 | 2): Promise<NativeCurveBedCandidate> {
  const { path, width, depth, radius } = profile;
  const edits = {
    lanes: 1,
    laneWidth: width / 1000,
    thickness: depth / 1000,
    walkLeft: 0,
    walkRight: 0,
    shoulder: 0,
    stripe: 0,
    edgeLine: 0,
    doubleLine: 0,
    reflectorPitch: 0,
    crackDensity: 0,
  };
  const start = routeFrame(path, 0),
    end = routeFrame(path, 1);
  const [road, before, after] = await Promise.all([
    buildRoadway(path, edits, level),
    buildRoadway(
      { origin: shift(start.center, start.forward, -4), heading: path.heading, length: 4 },
      edits,
      level,
    ),
    buildRoadway(
      { origin: end.center, heading: path.heading + path.bend, length: 4 },
      edits,
      level,
    ),
  ]);
  expect(checkRoadJoin(before.ports.slice(1), road.ports.slice(0, 1)).ok).toBe(true);
  expect(checkRoadJoin(road.ports.slice(1), after.ports.slice(0, 1)).ok).toBe(true);
  return {
    path,
    fullWidthMm: width,
    depthMm: depth,
    bed: id("retainer"),
    road: source("swept-road", road),
    peers: [source("approach", before), source("exit", after)],
    minWidthMm: width - 50,
    minInsideRadiusMm: radius,
    gradePermille: 150,
    headroomMm: 2500,
  };
}
async function original(profile: Shape, blocked = false) {
  const kit = await bundledSite();
  const genesis = {
    world: id("region-" + String(profile.seed)),
    timeline: id("origin"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const sketch: SiteSketch = {
    size: 20,
    cellSize: profile.pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.6, richness: 0.52, hue: 95 },
    items: [],
    links: [],
    samples: [],
    courses: [
      {
        id: "old-perimeter",
        layer: "road",
        vertices: [
          [1, 1],
          [5, 1],
        ],
      },
      ...(blocked
        ? [
            {
              id: "prior-cross-road",
              layer: "road" as const,
              vertices: [
                [5, 11],
                [14, 11],
              ] as const,
            },
          ]
        : []),
    ],
  };
  const host = await siteGeneration(journal, undefined, {
    installation: kit,
    recordConstraints: true,
  });
  const result = await host.handle(siteDraft(genesis, sketch), signal);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  return { journal, kit, genesis };
}

it.each(layouts)(
  "supports every native chord on real soil through near and cold far, bend $path.bend",
  async (profile) => {
    const { journal, kit, genesis } = await original(profile);
    const initial = journal.captureRootCheckpoint();
    const [near, far] = await Promise.all([candidate(profile, 0), candidate(profile, 2)]);
    const n = await observeSupportedNativeCurve(journal, kit, near, 0, signal);
    const cold = WorldJournal.recover(genesis, structuredClone(initial));
    const f = await observeSupportedNativeCurve(cold, kit, far, 2, signal);
    if (!n || !f)
      throw Error("A measured native curve or its signed whole bearing was unavailable");
    expect(n.source).toEqual(f.source);
    expect(n.evidence).toEqual(f.evidence);
    expect(n.witness).not.toBe(f.witness);
    expect(n.bed.geometry[0].indices.length).toBeGreaterThan(f.bed.geometry[0].indices.length);
    expect(n.bed.collision[0].positions).toEqual(f.bed.collision[0].positions);
    expect(n.bed.collision[0].indices).toEqual(f.bed.collision[0].indices);
    expect(journal.captureRootCheckpoint()).toEqual(initial);
    expect(cold.captureRootCheckpoint()).toEqual(initial);
    for (const [result, stock] of [
      [n, near],
      [f, far],
    ] as const) {
      for (const stream of ["geometry", "collision"] as const) {
        await withNativeContacts(
          {
            frame: result.source.frame,
            covered: { min: [-48, -2, -48], max: [48, 12, 48] },
            bodies: [
              { owner: result.source.owner, contact: result.land[stream] },
              ...stock.road[stream].map((contact) => ({ owner: stock.road.id, contact })),
              ...result.bed[stream].map((contact) => ({ owner: result.bed.id, contact })),
            ],
            profile: { radius: 0.21, height: 2, maxDistance: 10, endpointError: 1e-5 },
          },
          ({ ray }) => {
            for (const t of [0.2, 0.5, 0.8]) {
              for (const side of [-0.36, 0, 0.36]) {
                const p = offset(routeFrame(profile.path, t), (profile.width / 1000) * side);
                expect(ray([p[0], p[1] + 2, p[2]], [p[0], p[1] - 0.1, p[2]])).toMatchObject({
                  kind: "Hit",
                  owner: stock.road.id,
                });
                // The retained supporting body really extends to the land; a
                // horizontal probe through its near-foot wall must not see only a deck.
                const out = offset(routeFrame(profile.path, t), profile.width / 1000 + 0.6);
                expect(ray([out[0], 0.12, out[2]], [p[0], 0.12, p[2]])).toMatchObject({
                  kind: "Hit",
                  owner: result.bed.id,
                });
              }
            }
          },
        );
      }
    }
  },
  25_000,
);

/** @param mesh - Original indexed native soil; only the adversarial test cuts it.
 * @param bound - X coordinate of a slit. @returns The unchanged ground aside from
 * a 3.125 cm absent strip; no other heights or visual data are substituted. */
function slit(mesh: RouteMesh, bound: number): RouteMesh {
  const positions: number[] = [];
  const v = (index: number): Vec3 => [
    Number(mesh.positions[3 * index]),
    Number(mesh.positions[3 * index + 1]),
    Number(mesh.positions[3 * index + 2]),
  ];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const tri = [
      v(Number(mesh.indices[i])),
      v(Number(mesh.indices[i + 1])),
      v(Number(mesh.indices[i + 2])),
    ];
    for (const [xm, sign] of [
      [bound, -1],
      [bound + 0.03125, 1],
    ] as const) {
      const poly: Vec3[] = [];
      let a = tri[2];
      if (!a) throw Error("Missing original ground");
      for (const b of tri) {
        const inside = (p: Vec3) => (p[0] - xm) * sign >= 0;
        if (inside(a) !== inside(b)) {
          const q = (xm - a[0]) / (b[0] - a[0]);
          poly.push([xm, a[1] + q * (b[1] - a[1]), a[2] + q * (b[2] - a[2])]);
        }
        if (inside(b)) poly.push(b);
        a = b;
      }
      for (let j = 2; j < poly.length; j++) {
        const o = poly[0],
          p = poly[j - 1],
          q = poly[j];
        if (o && p && q) positions.push(...o, ...p, ...q);
      }
    }
  }
  return contact(Float32Array.from(positions));
}

it("declines a 3 cm native-only gap missed by centre probes and an actual retained road across the proposed bed", async () => {
  const assembled = await original(layouts[0]),
    state = assembled.journal.captureRootCheckpoint();
  const road = await candidate(layouts[0], 0);
  const accepted = await observeSupportedNativeCurve(
    assembled.journal,
    assembled.kit,
    road,
    0,
    signal,
  );
  if (!accepted) throw Error("Missing healthy signed baseline");
  const gapped = { ...accepted.land, collision: slit(accepted.land.collision, -11.375) };
  await withNativeContacts(
    {
      frame: accepted.source.frame,
      covered: { min: [-48, -2, -48], max: [48, 8, 48] },
      bodies: [{ owner: accepted.land.id, contact: gapped.collision }],
      profile: { radius: 0.21, height: 2, maxDistance: 10, endpointError: 1e-5 },
    },
    ({ ray }) => {
      for (const t of [0, 0.5, 1]) {
        const [x, , z] = routeFrame(layouts[0].path, t).center;
        expect(ray([x, 1, z], [x, -0.1, z])).toMatchObject({
          kind: "Hit",
          owner: accepted.land.id,
        });
      }
      // Inside the initial chord's full support, deliberately not at a sample
      // centre. The original terrain is planar; only its native slit is absent.
      expect(ray([-11.359375, 1, -7], [-11.359375, -0.1, -7])).toMatchObject({ kind: "Miss" });
    },
  );
  expect(
    measureSupportedCurve(
      {
        curve: accepted.curve,
        shape: accepted.shape,
        land: gapped,
        road: road.road,
        bed: accepted.bed,
        peers: road.peers,
        obstacles: [],
      },
      signal,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "SoilGap", stream: "collision" });
  const nativeBed = accepted.bed.collision[0];
  const cutBed = {
    ...accepted.bed,
    collision: [
      { positions: nativeBed.positions.slice(0, -9), indices: nativeBed.indices.slice(0, -3) },
    ] as const,
  };
  expect(
    measureSupportedCurve(
      {
        curve: accepted.curve,
        shape: accepted.shape,
        land: accepted.land,
        road: road.road,
        bed: cutBed,
        peers: road.peers,
        obstacles: [],
      },
      signal,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "BedContact", stream: "collision" });
  expect(assembled.journal.captureRootCheckpoint()).toEqual(state);
  const blocked = await original(layouts[0], true);
  const preserved = blocked.journal.captureRootCheckpoint();
  expect(
    await observeSupportedNativeCurve(blocked.journal, blocked.kit, road, 0, signal),
  ).toBeUndefined();
  expect(blocked.journal.captureRootCheckpoint()).toEqual(preserved);
}, 25_000);
