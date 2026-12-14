import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { verifyPlanarRoadRamp } from "@scenurgy/generation/routes/ramp";
import {
  verifyDirectedRoadNetwork,
  type RoadNetworkDemand,
} from "@scenurgy/generation/routes/road-network";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { expect, it } from "vitest";

// Two independent survey briefs, not seeds selected from a generator run. Units are
// millimetres, signed X east/Z south, Y up. These are actual hard limits for the
// trial, NOT defaults or claims about available World rights. No transport grants
// are fabricated: the v1 reader authenticates just one page at a dry street mouth.
const plain = {
  seed: 71938061,
  pitch: 7500,
  widthMm: 3500,
  thicknessMm: 500,
  headroomMm: 4000,
  gradePermille: 50,
  // Mixed-use district -> clinic needs a split, a bend and a merge. Both
  // through-trips remain; the stacked crossing itself has no turn.
  terminals: {
    W: [-116000, 2500, 20000],
    E: [52000, 2500, 20000],
    N: [15000, 7500, -56000],
    S: [15000, 7500, 48000],
  },
  oldCollar: 6000,
  padSide: 10000,
  split: [-95000, 2500, 20000],
  bend: [-95000, 2500, -30000],
  merge: [15000, 7500, -30000],
  dryGround: 0,
  river: [-37000, -27000],
  keepFree: [-39500, -24000],
  // Six affected pages, NOT a grant. The western and northern existing
  // collars additionally require two read-only neighbours.
  touched: ["-2:-1", "-1:-1", "0:-1", "-2:0", "-1:0", "0:0"],
  readOnly: ["-3:0", "0:-2"],
  seatLength: 2500,
  seatWidth: 1500,
  maxGap: 32000,
  // First coordinate of each shoe in increasing X (or Z) order. Includes
  // proposed supports of all approaches, excluding one centre seat per pad.
  seats: [
    [-116000, -100000, [-110000]],
    [-90000, 52000, [-75000, -42500, -10000, 22500]],
    [-90000, 10000, [-75000, -42500, -10000, 2500]],
    [-25000, 15000, [-15000, 7500]],
    [-56000, -35000, [-47500]],
    [-25000, 48000, [-7500, 25000]],
  ],
} as const;
const hill = {
  seed: 90401723,
  pitch: 8000,
  widthMm: 3500,
  thicknessMm: 500,
  headroomMm: 3000,
  low: 3000,
  high: 7000,
  gradePermille: 50,
  origin: [-30000, -20000],
  direction: [3, 4, 5],
  halfStrip: 4000,
  minimumForwardPercent: 95,
  lowLanding: [0, 8000],
  highLanding: [80000, 88000],
} as const;

// Bounded geometry oracle, independent of the deck provider. Page addresses
// alone do not prove that any land, neighbouring easement or body is present.
const page = 8 * plain.pitch;
const address = (x: number, z: number) => [Math.floor(x / page), Math.floor(z / page)].join(":");
const station = (x: number): Vec3 => [
  x,
  2500 + Math.max(0, Math.min(100000, x + 90000)) / 20,
  -30000,
];
const rampCuts = [-90000, -60000, 0, 10000] as const;
const frameX = -40000;
const frameZ = -30000;

it("separates an attainable floodplain grade from Unknown: page or local graph budget", () => {
  const { W, E, N, S } = plain.terminals;
  expect(plain.river[0]).toBeGreaterThan(plain.keepFree[0]);
  expect(plain.river[1]).toBeLessThan(plain.keepFree[1]);
  const half = plain.padSide / 2;
  const rise = plain.merge[1] - plain.bend[1];
  const run = plain.merge[0] - plain.bend[0] - 2 * half;
  expect(run).toBe(100000);
  expect(run * plain.gradePermille).toBe(1000 * rise);
  expect(rampCuts.map((x) => station(x)[1])).toEqual([2500, 4000, 7000, 7500]);
  expect(N[1] - plain.thicknessMm - W[1]).toBeGreaterThanOrEqual(plain.headroomMm);
  expect([address(W[0] - plain.oldCollar, W[2]), address(N[0], N[2] - plain.oldCollar)]).toEqual(
    plain.readOnly,
  );
  expect(plain.touched).toContain(address(E[0] + plain.oldCollar, E[2]));
  expect(plain.touched).toContain(address(S[0], S[2] + plain.oldCollar));

  // With a five-write-page limit the complete proposed allocation cannot be
  // evidenced. Loss of a read-only neighbour is missing context, not a waiver.
  const retainedReads = new Set<string>([...plain.touched, plain.readOnly[0]]);
  expect(plain.readOnly.filter((k) => !retainedReads.has(k))).toEqual(["0:-2"]);
  const cells = new Set<string>();
  const lengths = plain.seats.map(([a, b, starts], i) => {
    const alongX = i < 3;
    const across = [W[2], E[2], plain.bend[2], plain.split[0], N[0], S[0]][i];
    if (across === undefined) throw Error("Missing survey axis");
    const at = (v: number) => (alongX ? address(v, across) : address(across, v));
    let end: number = a;
    const occupied = new Set<string>();
    for (const v of starts) {
      expect(v - end).toBeGreaterThanOrEqual(0);
      expect(v - end).toBeLessThanOrEqual(plain.maxGap);
      end = v + plain.seatLength;
      expect(at(v)).toBe(at(end));
      const left = alongX ? v : across - plain.seatWidth / 2,
        right = alongX ? end : across + plain.seatWidth / 2;
      expect(right <= plain.keepFree[0] || left >= plain.keepFree[1]).toBe(true);
      occupied.add(at(v));
    }
    expect(b - end).toBeLessThanOrEqual(plain.maxGap);
    expect(end).toBeLessThanOrEqual(b);
    // Open interiors of every piece, not a count of samples or seat owners.
    const count = Math.ceil(b / page) - Math.floor(a / page);
    for (let k = Math.floor(a / page); k < Math.ceil(b / page); k++) {
      const key = at(k * page + page / 2);
      cells.add(key);
      expect(occupied.has(key)).toBe(true);
    }
    return count;
  });
  expect(cells).toEqual(new Set(plain.touched));
  expect(cells.size).toBeGreaterThan(5);
  const lanes = lengths.reduce((a, b) => a + b, 0);
  const supports = 3 + plain.seats.reduce((n, [, , v]) => n + v.length, 0);
  expect([lanes, supports, lanes + 3 + supports]).toEqual([12, 17, 32]);
  // Four old stubs consume measured links but are never newly allocated owners.
  expect(lanes + Object.keys(plain.terminals).length).toBeGreaterThan(12);
});

it("proves a hillside contradiction even allowing curved alignments and unlimited pages", () => {
  // An existing wall and reservoir leave only the signed strip along the
  // unit vector (3/5,4/5). Truck sight lines require d·u >= .95 on EVERY
  // horizontal unit tangent d. No loop, reverse, extra grading or lift.
  const [x, z, d] = hill.direction;
  expect(x * x + z * z).toBe(d * d);
  const available = hill.highLanding[0] - hill.lowLanding[1];
  expect(hill.highLanding[1] - hill.highLanding[0]).toBe(8000);
  expect(hill.lowLanding[1] - hill.lowLanding[0]).toBe(8000);
  expect(available).toBe(72000);
  const rise = hill.high - hill.low;
  expect(rise - hill.thicknessMm).toBeGreaterThanOrEqual(hill.headroomMm);
  // Integral of d·u gives run ≤ 72/.95 m. Compare against 4/.05 m
  // without rounding, without consulting the cardinal constructor.
  expect(rise * 1000 * hill.minimumForwardPercent).toBeGreaterThan(
    available * hill.gradePermille * 100,
  );
});

// Direct independent read of the final indexed XYZs. Recover the top rim from
// winding in each stream, not the nominal grade, draw labels or constructor order.
function observe(mesh: RouteMesh, originX: number) {
  const { positions: p, indices } = mesh;
  const point = (i: number): Vec3 => {
    const k = 3 * Number(indices[i]);
    const v: Vec3 = [Number(p[k]) * 1000, Number(p[k + 1]) * 1000, Number(p[k + 2]) * 1000];
    if (!v.every(Number.isSafeInteger)) throw Error("Inexact stock vertex");
    return v;
  };
  const top = new Map<string, Vec3>();
  let first = -1,
    inPage = true;
  for (let i = 0; i < indices.length; i += 3) {
    const a = point(i),
      b = point(i + 1),
      c = point(i + 2);
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    for (const [x, y, z] of [a, b, c]) {
      if (Math.abs(x) > page / 2 || Math.abs(z) > page / 2 || y < -64000 || y > 256000)
        inPage = false;
      if (up <= 0) continue;
      if (first < 0) first = i;
      const world: Vec3 = [originX + x, y, frameZ + z];
      top.set(world.join(":"), world);
    }
  }
  return {
    first,
    inPage,
    rim: (x: number) => [...top.values()].filter((p) => p[0] === x).sort((a, b) => a[2] - b[2]),
  };
}
const id = (token: string) => parseDurableId("harbour:" + token, "");
const frame = id("evidence");
const section = {
  widthMm: plain.widthMm,
  headroomMm: plain.headroomMm,
  gradePermille: plain.gradePermille,
};
const local = (x: number, centre = frameX): Vec3 => [x - centre, station(x)[1], 0];
const stock = (start: number, end: number, centre: number) =>
  buildPlanarRoadDeck({
    frame,
    fromMm: local(start, centre),
    toMm: local(end, centre),
    widthMm: plain.widthMm,
    thicknessMm: plain.thicknessMm,
  });

it("can prove the 100 m grade in isolation yet neither layer can fit a single signed page", () => {
  const whole = stock(-90000, 10000, frameX);
  expect(
    verifyPlanarRoadRamp(whole, [], {
      frame,
      ...section,
      fromMm: local(-90000),
      toMm: local(10000),
    }),
  ).toEqual({
    kind: "Verified",
    direction: "from-to",
    runMm: 100000,
    riseMm: 5000,
  });
  for (const layer of [whole.geometry, whole.collision]) {
    const actual = observe(layer, frameX);
    expect(actual.inPage).toBe(false);
    const [a] = actual.rim(-90000),
      [b] = actual.rim(10000);
    if (!a || !b) throw Error("Incomplete top");
    expect(b[0] - a[0]).toBeGreaterThan(page);
  }
});

// Isolate two straight 6 m approaches inside the 10 m turning pads. They
// replace, never overlay, those pads for this slope-only witness. Proving a
// turn radius, joining retained stubs or bedding supports is a different test.
function ascent(): RoadNetworkDemand {
  const xs = [-96000, ...rampCuts, 16000];
  const stops = xs.map((x, i) => ({ id: id("s" + String(i)), atMm: local(x) }));
  const links: RoadNetworkDemand["links"][number][] = [];
  for (const [i, x] of xs.entries()) {
    const y = xs[i + 1];
    if (y === undefined) break;
    const from = stops[i],
      to = stops[i + 1];
    if (!from || !to) throw Error("Missing surveyed station");
    const centre = (Math.floor((x + y) / (2 * page)) + 0.5) * page;
    const deck = stock(x, y, centre);
    const restore = (layer: RouteMesh) => {
      const seen = observe(layer, centre);
      expect(seen.inPage).toBe(true);
      for (const edge of [x, y]) {
        const [a, h, z] = station(edge);
        expect(seen.rim(edge)).toEqual([
          [a, h, z - 1750],
          [a, h, z + 1750],
        ]);
      }
      // Both adjacent owners supplied their own exact full-width edge. Now
      // move each into the same measured strip frame for production proof.
      const positions = layer.positions.map((v, j) =>
        j % 3 === 0 ? v + (centre - frameX) / 1000 : v,
      );
      const moved = { positions, indices: layer.indices };
      const current = observe(moved, frameX);
      expect(current.rim(x)).toEqual(seen.rim(x));
      expect(current.rim(y)).toEqual(seen.rim(y));
      return moved;
    };
    links.push({
      id: id("run" + String(i)),
      from: from.id,
      to: to.id,
      traffic: "forward",
      mode: from.atMm[1] === to.atMm[1] ? "level" : "ramp",
      mesh: { frame, geometry: restore(deck.geometry), collision: restore(deck.collision) },
    });
  }
  return { frame, ...section, stops, links, required: [{ from: id("s0"), to: id("s5") }] };
}
it("measures both cut rims, grade, directed traversal and order independence", () => {
  const road = ascent();
  const travel = { kind: "Verified", paths: [road.links.map((l) => l.id)] };
  expect(verifyDirectedRoadNetwork(road)).toEqual(travel);
  expect(
    verifyDirectedRoadNetwork({
      ...road,
      links: [...road.links].reverse(),
      stops: [...road.stops].reverse(),
    }),
  ).toEqual(travel);
  expect(
    verifyDirectedRoadNetwork({ ...road, required: [{ from: id("s5"), to: id("s0") }] }),
  ).toMatchObject({ kind: "Rejected", reason: "Disconnected" });
});
it.each(["collision", "geometry"] as const)(
  "refuses an isolated %s defect despite intact stop IDs and the other surface",
  (stream) => {
    const road = ascent();
    const middle = road.links[2];
    if (!middle) throw Error("Missing middle span");
    const original = middle.mesh[stream],
      actual = observe(original, frameX);
    if (actual.first < 0) throw Error("Missing physical top");
    const damaged: RouteMesh =
      stream === "collision"
        ? {
            positions: original.positions,
            indices: Uint16Array.from(
              [...original.indices].filter((_, i) => i < actual.first || i >= actual.first + 3),
            ),
          }
        : {
            indices: original.indices,
            positions: original.positions.map((v, i) =>
              i % 3 === 0 && v * 1000 === -frameX ? v - 0.125 : v,
            ),
          };
    if (stream === "geometry") expect(observe(damaged, frameX).rim(0)).toEqual([]);
    const links = road.links.map((l) =>
      l === middle ? { ...l, mesh: { ...l.mesh, [stream]: damaged } } : l,
    );
    expect(verifyDirectedRoadNetwork({ ...road, links })).toMatchObject({
      kind: "Rejected",
      reason: "Geometry",
      link: middle.id,
      physical: { stream },
    });
  },
);
