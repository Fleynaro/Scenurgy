import { expect, it } from "vitest";
import {
  fortificationAccess,
  fortificationStock,
  type EnclosureSpec,
} from "@scenurgy/buildings-pack/fortification";
import type { Vec3 } from "@scenurgy/contracts";
const near = [0, 1, 2] as const;
const points = (mesh: ReturnType<typeof fortificationStock>["meshes"][number]) => {
  const { positions: p } = mesh;
  return Array.from(
    { length: p.length / 3 },
    (_, i) => [Number(p[i * 3]), Number(p[i * 3 + 1]), Number(p[i * 3 + 2])] as const,
  );
};
const testCases = [
  { kind: "gatehouse", height: 8.15, span: 18, rise: 0.55, seed: 21 },
  { kind: "tower", corner: 116, round: false, radius: 4.7, width: 3.2, seed: 221 },
  {
    kind: "wall",
    outer: true,
    length: 26,
    height: 5.6,
    rise: 2.6,
    groundRise: 3.8,
    miterA: 17,
    miterB: -8,
    seed: 33,
  },
  { kind: "wall", outer: false, length: 26, height: 9, rise: 0, seed: 88 },
  { kind: "stair", length: 15, rise: 7.6, outer: true, seed: 822 },
] as const satisfies readonly EnclosureSpec[];
for (const spec of testCases)
  it("preserves native enclosure contacts and dimensions for " + JSON.stringify(spec), () => {
    const data = near.map((l) => fortificationStock(spec, l));
    const a = data[0];
    if (!a) throw Error("Missing reference model");
    const counts = [];
    for (const m of data) {
      expect(m.contact).toEqual(a.contact);
      expect(m.layout).toEqual(a.layout);
      expect(m.layout).toEqual(fortificationAccess(spec));
      const { min, max } = m.layout.bounds;
      for (const group of m.meshes) {
        expect(group.positions.length % 3).toBe(0);
        expect(group.indices.length % 3).toBe(0);
        expect(group.emission ?? 0).toBe(0);
        expect(group.indices.every((i) => i < group.positions.length / 3)).toBe(true);
        expect(group.surfaces?.reduce((a, s) => a + s.indexCount, 0)).toBe(group.indices.length);
        for (const v of points(group))
          for (const i of [0, 1, 2] as const) {
            expect(v[i]).toBeLessThanOrEqual(max[i] + 1e-4);
            expect(v[i]).toBeGreaterThanOrEqual(min[i] - 1e-4);
          }
      }
      counts.push(m.meshes.reduce((sum, v) => sum + v.indices.length / 3, 0));
    }
    expect(counts[0]).toBeGreaterThan(counts[2] ?? Infinity);
    expect(counts[1]).toBeLessThanOrEqual(counts[0] ?? 0);
    expect(counts[0]).toBeLessThan(13000);
  });
/** Count triangles crossed by a line travelling along +Z between portals.
 * This checks actual surface occupancy, not a string or a requested width. */
function ray(buffer: Float32Array, x: number, y: number, start = -Infinity, end = Infinity) {
  let n = 0;
  for (let i = 0; i < buffer.length; i += 9) {
    const v = (k: number) => Number(buffer[i + k]);
    const ax = v(0),
      ay = v(1),
      bx = v(3) - ax,
      by = v(4) - ay,
      cx = v(6) - ax,
      cy = v(7) - ay,
      det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-9) continue;
    const u = ((x - ax) * cy - (y - ay) * cx) / det,
      t = (bx * (y - ay) - by * (x - ax)) / det;
    if (u < 0 || t < 0 || u + t > 1) continue;
    const z = v(2) + u * (v(5) - v(2)) + t * (v(8) - v(2));
    if (z > start && z < end) n++;
  }
  return n;
}
it("leaves two open portals, a traversable vault and an independent transverse walk", () => {
  for (const rise of [0.44, -0.44]) {
    const e = fortificationStock(
      {
        kind: "gatehouse",
        span: 16,
        length: 9,
        passWidth: 4.4,
        passHeight: 4.8,
        height: 7.1,
        rise,
      },
      0,
    );
    for (const x of [-2, -0.8, 0, 0.8, 2])
      for (const y of [1, 1.8, 2.1]) expect(ray(e.contact, x, y)).toBe(0);
    expect(ray(e.contact, 0, 5.34)).toBeGreaterThan(0);
    expect(ray(e.contact, 2.41, 1.42)).toBeGreaterThan(0);
    const ports = e.layout.ports.filter((s) => s.kind === "gate-street");
    expect(ports.map((p) => p.center)).toEqual([
      [0, 0, -4.5],
      [0, rise, 4.5],
    ]);
    const high = e.layout.ports.filter((p) => p.kind === "wall-walk");
    expect(high.map((p) => p.center)).toEqual([
      [-8, 7.1, 0],
      [8, 7.1, 0],
    ]);
    // Cross the wall-walk above the arch, below its parapets.
    const rotate = Float32Array.from(e.contact, (_, i) =>
      Number(e.contact[i % 3 === 0 ? i + 2 : i % 3 === 2 ? i - 2 : i]),
    );
    for (const s of [-1.1, -0.57, 0.19, 0.73, 1.1])
      expect(ray(rotate, s, 7.42, -7.99, 7.99)).toBe(0);
  }
});
function turn(p: Vec3, yaw: number): Vec3 {
  return [
    p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw),
    p[1],
    p[2] * Math.cos(yaw) - p[0] * Math.sin(yaw),
  ];
}
it("welds a graded court, oblique tower and stair at identical native socket planes", () => {
  type Spec = Parameters<typeof fortificationAccess>[0];
  type Port = ReturnType<typeof fortificationAccess>["ports"][number];
  type Piece = { spec: Spec; at: Vec3; yaw: number };
  const at = (p: Piece, v: Vec3): Vec3 => {
    const q = turn(v, p.yaw);
    return [p.at[0] + q[0], p.at[1] + q[1], p.at[2] + q[2]];
  };
  const socket = (p: Piece, key: string) => {
    const a = fortificationAccess(p.spec).ports.find((s) => s.id === key);
    if (!a) throw Error("Missing fixture socket");
    return { p: a, center: at(p, a.center), normal: turn(a.outward, p.yaw) };
  };
  const locate = (parent: ReturnType<typeof socket>, spec: Spec, key: string): Piece => {
    const port = fortificationAccess(spec).ports.find((p) => p.id === key);
    if (!port) throw Error("Missing attachment");
    const {
      normal: [nx, , nz],
    } = parent;
    const yaw = Math.atan2(nx, nz) + Math.PI - Math.atan2(port.outward[0], port.outward[2]);
    const a = turn(port.center, yaw),
      [x, y, z] = parent.center;
    return { spec, at: [x - a[0], y - a[1], z - a[2]], yaw };
  };
  const match = (a: ReturnType<typeof socket>, b: ReturnType<typeof socket>) => {
    expect(Math.hypot(...a.center.map((x, i) => x - Number(b.center[i])))).toBeLessThan(1e-8);
    expect(Math.hypot(...a.normal.map((x, i) => x + Number(b.normal[i])))).toBeLessThan(1e-8);
    expect(a.p.width).toBeCloseTo(b.p.width, 8);
    // Both outer kerbs lie at the same points, not only their centre.
    const edge = (p: { p: Port; normal: Vec3; center: Vec3 }, sign: number) => [
      p.center[0] + (sign * p.normal[2] * p.p.width) / 2,
      p.center[1],
      p.center[2] - (sign * p.normal[0] * p.p.width) / 2,
    ];
    expect(Math.hypot(...edge(a, -1).map((x, i) => x - Number(edge(b, 1)[i])))).toBeLessThan(1e-7);
  };
  for (const fall of [0, 2.15]) {
    const gate: Piece = {
      spec: { kind: "gatehouse", span: 16, height: 7.1 },
      at: [-6, -0.41, 14],
      yaw: 0.37,
    };
    const left = socket(gate, "walk.east");
    const slope = locate(
      left,
      { kind: "wall", length: 23, height: 7.1, rise: fall, groundRise: fall * 1.1 },
      "walk.a",
    );
    const top = locate(
      socket(slope, "walk.b"),
      { kind: "tower", height: 7.1 + fall, corner: 116 },
      "walk.a",
    );
    const stair = locate(
      socket(top, "walk.b"),
      { kind: "stair", rise: 7.1 + fall, length: 19 },
      "walk.b",
    );
    match(left, socket(slope, "walk.a"));
    match(socket(slope, "walk.b"), socket(top, "walk.a"));
    match(socket(top, "walk.b"), socket(stair, "walk.b"));
    expect(socket(stair, "street.foot").center[1]).toBeCloseTo(-0.41, 8);
    const walk = (p: Piece, q: Piece, frame: ReturnType<typeof socket>) => {
      // Survey a short cross-seam prism in metres. The clear corridor
      // must be physically empty above the footway even if both
      // modules happen to advertise matching socket metadata.
      const [nx, , nz] = frame.normal;
      for (const piece of [p, q]) {
        const raw = fortificationStock(piece.spec, 0).contact;
        const v = new Float32Array(raw.length);
        const plan = new Float32Array(raw.length);
        for (let i = 0; i < raw.length; i += 3) {
          const world = at(piece, [Number(raw[i]), Number(raw[i + 1]), Number(raw[i + 2])]);
          const dx = world[0] - frame.center[0],
            dz = world[2] - frame.center[2];
          const x = dx * nz - dz * nx,
            z = dx * nx + dz * nz,
            y = world[1] - frame.center[1];
          v.set([x, y, z], i);
          plan.set([x, z, y], i);
        }
        for (const x of [-0.955, -0.27, 0.416, 0.951]) expect(ray(v, x, 0.43, -0.37, 0.37)).toBe(0);
        for (const x of [-0.91, -0.21, 0.42, 0.94])
          expect(ray(plan, x, piece === p ? -0.07 : 0.07, -0.245, 0.245)).toBeGreaterThan(0);
      }
    };
    walk(gate, slope, left);
    walk(slope, top, socket(slope, "walk.b"));
    walk(top, stair, socket(top, "walk.b"));
    const chain = [gate, slope, top, stair];
    for (const p of chain) {
      const late = fortificationStock(p.spec, 2);
      expect(late.layout.ports.length).toBeGreaterThanOrEqual(2);
      const early = fortificationStock(p.spec, 0);
      expect(early.layout).toEqual(late.layout);
      expect(early.contact).toEqual(late.contact);
    }
  }
});
it("rejects missing clearance, bad grade and invalid dimensions", () => {
  expect(() => fortificationAccess({ kind: "gatehouse", height: 5.8, passHeight: 6.4 })).toThrow();
  expect(() => fortificationAccess({ kind: "wall", length: 8, rise: 3 })).toThrow();
  expect(() => fortificationAccess({ kind: "stair", length: 3, rise: 5 })).toThrow();
  expect(() => fortificationAccess({ kind: "tower", height: 8, rise: 0.1 })).toThrow();
});

it("leases only the public course: contact on both margins and no second bearer across the lane", () => {
  const base = { kind: "gatehouse", passWidth: 4.5, height: 7.4, passHeight: 4.9 } as const;
  for (const lod of near) {
    const standalone = fortificationStock(base, lod);
    const leased = fortificationStock({ ...base, throughWidth: 4.15 }, lod);
    expect(leased.layout).toEqual(standalone.layout);
    // Cross-section just below the walking surface. A ray down the street
    // must hit the standalone stone sill, but not the through-road opening.
    for (const x of [-2.07, -1, 0, 1, 2.07]) {
      expect(ray(standalone.contact, x, -0.12)).toBeGreaterThan(0);
      expect(ray(leased.contact, x, -0.12)).toBe(0);
    }
    for (const x of [-2.24, -2.08, 2.08, 2.24])
      expect(ray(leased.contact, x, -0.12)).toBeGreaterThan(0);
    expect(fortificationStock({ ...base, throughWidth: 4.15 }, 0).contact).toEqual(leased.contact);
  }
  for (const throughWidth of [0, NaN, 4.49, 4.6]) {
    expect(() => fortificationStock({ ...base, throughWidth }, 0)).toThrow(RangeError);
  }
  expect(() => fortificationStock({ kind: "wall", throughWidth: 2.5 }, 0)).toThrow(RangeError);
});
