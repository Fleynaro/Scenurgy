import { expect, it } from "vitest";
import { fortificationStock } from "@scenurgy/buildings-pack/fortification";
import { owner, pageBounds, type XZ } from "@scenurgy/generation-pack";
import {
  fortifiedContact,
  planFortified,
  type FortifiedInput,
  type FortifiedResult,
} from "@scenurgy/generation-pack/urban/fortified-plan";

const points = (p: readonly [number, number][]): XZ[] => p.map(([x, z]) => ({ x, z }));
const courtyard = points([
  [-132, -104],
  [118, -104],
  [155, -49],
  [140, 76],
  [72, 137],
  [-59, 151],
  [-148, 84],
  [-176, -28],
]);
const bridge = points([
  [-146, -121],
  [151, -121],
  [178, -61],
  [155, 51],
  [88, 108],
  [13, 110],
  [-47, 150],
  [-156, 106],
  [-180, -15],
]);
const authored = {
  outer: points([
    [-118, -83],
    [96, -83],
    [127, -46],
    [119, 59],
    [48, 115],
    [-71, 116],
    [-140, 59],
    [-146, -29],
  ]),
  inner: points([
    [-88, -42],
    [65, -42],
    [96, -17],
    [87, 47],
    [38, 77],
    [-55, 80],
    [-104, 39],
    [-108, -13],
  ]),
};
function input(seed = 829, two = false): FortifiedInput {
  return {
    id: "South Ridge",
    seed,
    envelope: two ? bridge : courtyard,
    road: {
      points: points([
        [4, -161],
        [4, -66],
        [4, 22],
      ]),
      width: 3.7,
    },
    groundAt: (p) => 5 + 0.016 * p.x + 0.032 * p.z + 0.67 * Math.sin((p.x - p.z) / 53),
    wetDistance: () => 85,
  };
}
const admit = (o: FortifiedResult) => {
  if (!o.ok) throw Error(JSON.stringify(o.issues));
  return o;
};
const bbox = (x: number, z: number, r = 1) => ({
  min: { x: x - r, z: z - r },
  max: { x: x + r, z: z + r },
});
function through(source: Float32Array, x: number, y: number, start: number, end: number) {
  let n = 0;
  for (let i = 0; i < source.length; i += 9) {
    const p = (k: number) => Number(source[i + k]);
    const a = p(0),
      b = p(1),
      ax = p(3) - a,
      ay = p(4) - b,
      bx = p(6) - a,
      by = p(7) - b,
      det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-10) continue;
    const u = ((x - a) * by - (y - b) * bx) / det,
      v = (ax * (y - b) - ay * (x - a)) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const z = p(2) + u * (p(5) - p(2)) + v * (p(8) - p(2));
    if (z > start && z < end) n++;
  }
  return n;
}
function verify(plan: ReturnType<typeof admit>, source: FortifiedInput) {
  expect(plan.road.source).toEqual(source.road.points);
  const all = new Set(plan.pieces.map((p) => p.id));
  expect(all.size).toBe(plan.pieces.length);
  expect(plan.road.crossings).toHaveLength(2);
  expect(plan.reservations.length).toBeGreaterThan(plan.pieces.length);
  for (const p of source.road.points)
    expect(plan.road.points.some((q) => q.x === p.x && q.z === p.z)).toBe(true);
  for (const belt of ["outer", "inner"] as const) {
    const pieces = plan.pieces.filter((p) => p.belt === belt);
    expect(pieces.filter((p) => p.classId === "town-gatehouse")).toHaveLength(1);
    expect(pieces.filter((p) => p.classId === "wall-tower").length).toBeGreaterThanOrEqual(4);
    const n = pieces.flatMap((p) => p.ports.filter((p) => p.kind === "wall-walk"));
    for (const p of n) {
      const others = n.filter(
        (q) =>
          q !== p &&
          Math.hypot(q.center.x - p.center.x, q.center.z - p.center.z, q.center.y - p.center.y) <
            1e-6 &&
          Math.hypot(q.outward.x + p.outward.x, q.outward.z + p.outward.z) < 1e-6 &&
          Math.abs(q.width - p.width) < 1e-6,
      );
      expect(others).toHaveLength(1);
    }
    const gate = pieces.find((p) => p.classId === "town-gatehouse");
    if (!gate) throw Error("Missing gate");
    const pass = plan.road.crossings.find((p) => p.belt === belt);
    expect(pass?.id).toBe(gate.id);
    const exits = gate.ports.filter((p) => p.kind === "gate-street");
    expect(exits.map((p) => p.center)).toEqual([pass?.a.center, pass?.b.center]);
    for (const exit of exits) {
      expect(plan.road.points).toContainEqual(exit.center);
      expect(exit.width).toBeGreaterThan(source.road.width);
      expect(exit.clearHeight).toBeGreaterThan(2.12);
      expect(exit.center.y).toBeCloseTo(
        source.roadY?.(exit.center) ?? source.groundAt(exit.center) + 0.08,
        7,
      );
    }
    const cold = fortifiedContact(gate).contact;
    for (const lod of [0, 1, 2] as const) {
      const kit = fortificationStock(gate.params, lod),
        throat = kit.layout.ports.filter((p) => p.kind === "gate-street");
      expect(kit.contact).toEqual(cold);
      const half = gate.params.length * 0.5;
      for (const x of [-source.road.width * 0.483, 0, source.road.width * 0.482])
        for (const y of [1.22, 1.85, 2.09])
          expect(through(kit.contact, x, y, -half - 0.1, half + 0.1)).toBe(0);
      expect(
        through(kit.contact, gate.params.passWidth * 0.52, 1.61, -half - 0.1, half + 0.1),
      ).toBeGreaterThan(0);
      expect(throat.map((p) => p.center[2])).toEqual([-half, half]);
    }
  }
  // Append every piece to different observer boxes; selective display must
  // not influence either the source identity or any of its adjacent docks.
  const seen = new Map<string, unknown>();
  const cells = [
    { x: -1, z: -1 },
    { x: 0, z: -1 },
    { x: -1, z: 0 },
    { x: 0, z: 0 },
    { x: 1, z: -1 },
  ];
  for (const p of cells) {
    const box = pageBounds(p);
    const overlaps = plan.pieces.filter(
      (v) =>
        v.claim.max.x >= box.min.x &&
        v.claim.min.x < box.max.x &&
        v.claim.max.z >= box.min.z &&
        v.claim.min.z < box.max.z,
    );
    for (const v of overlaps) seen.set(v.id, v);
  }
  expect(seen.size).toBeGreaterThan(plan.pieces.length * 0.65);
  expect(
    new Set(plan.pieces.map((p) => Object.values(owner(p.at)).join(":"))).size,
  ).toBeGreaterThan(3);
}
it("keeps both irregular authored belts and the public approach in true alignment", () => {
  const source: FortifiedInput = {
    ...input(),
    belts: authored,
    road: {
      points: points([
        [-30, -146],
        [-30, -70],
        [-11, -58],
        [-11, 63],
      ]),
      width: 4.15,
    },
  };
  const plan = admit(planFortified(source));
  expect(new Set(plan.court.outer)).toEqual(new Set(authored.outer));
  expect(new Set(plan.court.inner)).toEqual(new Set(authored.inner));
  expect(plan.court.excludesLot(bbox(45, -64))).toBe(true);
  expect(plan.court.excludesLot(bbox(27, 16))).toBe(false);
  expect(plan.court.excludesLot(bbox(-11, -48))).toBe(true);
  verify(plan, source);
  const reversed = admit(
    planFortified({
      ...source,
      belts: { outer: [...authored.outer].reverse(), inner: [...authored.inner].reverse() },
    }),
  );
  expect(reversed.pieces).toEqual(plan.pieces);
  const knot = { x: -30, z: -83 };
  const split: FortifiedInput = {
    ...source,
    road: {
      ...source.road,
      points: [source.road.points[0] ?? knot, knot, ...source.road.points.slice(1)],
    },
  };
  const same = admit(planFortified(split));
  expect(same.pieces).toEqual(plan.pieces);
  expect(same.road.crossings).toEqual(plan.road.crossings);
  expect(same.road.points.some((p) => p.x === knot.x && p.z === knot.z)).toBe(true);
  expect(reversed.road).toEqual(plan.road);
});
it("uses different bearings and material/dimensions on two inferred outlines, not circles", () => {
  const a = input(691),
    b = input(401, true);
  const x = admit(planFortified(a)),
    y = admit(planFortified(b));
  const shape = (p: readonly XZ[]) =>
    p.map(({ x, z }, i) => {
      const c = p[(i + 1) % p.length];
      return Math.atan2(Number(c?.x) - x, Number(c?.z) - z);
    });
  expect(shape(x.court.outer)).not.toEqual(shape(y.court.outer));
  expect(x.court.inner).not.toEqual(y.court.inner);
  expect(
    Math.max(...x.pieces.filter((p) => p.belt === "outer").map((p) => p.params.roofRise)),
  ).toBeLessThan(
    Math.max(...x.pieces.filter((p) => p.belt === "inner").map((p) => p.params.roofRise)),
  );
  verify(x, a);
  verify(y, b);
  expect(
    admit(planFortified({ ...a, envelope: [...a.envelope.slice(3), ...a.envelope.slice(0, 3)] }))
      .pieces,
  ).toEqual(x.pieces);
});
it("refuses bad grade, wet ground, missing entrances, skewed lanes and blocked courtyards without returning fragments", () => {
  const base = {
    ...input(),
    belts: authored,
    road: {
      points: points([
        [-22, -143],
        [-22, 61],
      ]),
      width: 4,
    },
  } satisfies FortifiedInput;
  for (const [source, code] of [
    [{ ...base, groundAt: (p: XZ) => p.z * 0.14 }, "terrain"],
    [
      {
        ...base,
        groundAt: (p: XZ) =>
          p.x > 30 && p.x < 49 && p.z > -86 && p.z < -80 ? -10 : base.groundAt(p),
      },
      "terrain",
    ],
    [{ ...base, wetDistance: (p: XZ) => (p.x > 80 ? -0.2 : 85) }, "terrain"],
    [
      {
        ...base,
        road: {
          points: points([
            [-22, -143],
            [-22, -60],
          ]),
          width: 4,
        },
      },
      "approach",
    ],
    [
      {
        ...base,
        road: {
          points: points([
            [-22, -143],
            [-8, 63],
          ]),
          width: 4,
        },
      },
      "approach",
    ],
    [{ ...base, obstacles: [{ id: "preserve-tree", bounds: bbox(-22, -66, 4) }] }, "collision"],
    [{ ...base, belts: { ...authored, inner: authored.outer } }, "setback"],
  ] as const) {
    const result = planFortified(source);
    expect(result, JSON.stringify(result)).toMatchObject({
      ok: false,
      issues: [{ code, source: base.id }],
    });
    expect("pieces" in result).toBe(false);
  }
});
