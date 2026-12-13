import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import {
  auditVenatorLayout,
  buildVenatorLayout,
  verifyVenatorJoints,
  venatorLayoutCard,
  venatorLayoutBudget,
} from "@scenurgy/star-wars-pack/levels/venator/layout";
type Deck = Awaited<ReturnType<typeof buildVenatorLayout>>;

/** Independent geometric witness. Project each horizontal contact triangle
 * onto XZ and use barycentric weights to check a three-track path, not
 * inferred support from metadata or merely two matching attachment names. */
function supports(decks: Float32Array, y: number) {
  const faces: Record<"x" | "z" | "u" | "v" | "j" | "w" | "det", number>[] = [];
  for (let i = 0; i < decks.length; i += 9) {
    if ([1, 4, 7].some((k) => Math.abs((decks[i + k] ?? NaN) - y) > 0.0001)) continue;
    const x = decks[i] ?? NaN,
      z = decks[i + 2] ?? NaN;
    const u = (decks[i + 3] ?? NaN) - x,
      v = (decks[i + 5] ?? NaN) - z;
    const j = (decks[i + 6] ?? NaN) - x,
      w = (decks[i + 8] ?? NaN) - z;
    const det = u * w - v * j;
    if (Math.abs(det) > 1e-10) faces.push({ x, z, u, v, j, w, det });
  }
  return (X: number, Z: number) =>
    faces.some(({ x, z, u, v, j, w, det }) => {
      const a = ((X - x) * w - (Z - z) * j) / det,
        b = (u * (Z - z) - v * (X - x)) / det;
      return a >= -0.0001 && b >= -0.0001 && a + b <= 1.0001;
    });
}

/** Test complete clearance prisms, not line-of-sight rays. Conservatively
 * reject any triangle AABB within the passenger strip. Y excludes only the
 * first 25 mm of deck trim, permitting real complete floor slabs underneath. */
function route(s: Deck, from: Vec3, to: Vec3) {
  const [x, y, z] = from,
    [u, v, w] = to;
  if (y !== v || (x !== u && z !== w)) throw Error("Expected a level cardinal course");
  const floor = supports(s.contact, y),
    steps = Math.ceil(Math.hypot(u - x, w - z) * 2);
  for (let i = 0; i <= steps; i++)
    for (const d of [-0.41, 0, 0.41]) {
      const X = x + ((u - x) * i) / steps + (x === u ? d : 0),
        Z = z + ((w - z) * i) / steps + (z === w ? d : 0);
      if (!floor(X, Z)) throw Error("Unsupported deck at " + [X, y, Z].join(","));
    }
  const lo = [
      Math.min(x, u) - (x === u ? 0.42 : 0),
      y + 0.025,
      Math.min(z, w) - (z === w ? 0.42 : 0),
    ],
    hi = [Math.max(x, u) + (x === u ? 0.42 : 0), y + 2.02, Math.max(z, w) + (z === w ? 0.42 : 0)];
  for (const { positions: p, indices } of [
    ...s.complete,
    { positions: s.contact, indices: undefined },
  ]) {
    const n = indices?.length ?? p.length / 3;
    for (let t = 0; t < n; t += 3) {
      const a = 3 * (indices?.[t] ?? t),
        b = 3 * (indices?.[t + 1] ?? t + 1),
        c = 3 * (indices?.[t + 2] ?? t + 2);
      let hit = true;
      for (let k = 0; k < 3; k++) {
        const l = p[a + k] ?? NaN,
          m = p[b + k] ?? NaN,
          r = p[c + k] ?? NaN;
        if (Math.min(l, m, r) > (hi[k] ?? NaN) || Math.max(l, m, r) < (lo[k] ?? NaN)) {
          hit = false;
          break;
        }
      }
      if (hit)
        throw Error(
          (indices ? "Visual" : "Physical") +
            " blockage " +
            from.join(",") +
            " to " +
            to.join(",") +
            " at " +
            p.slice(a, a + 3).join(","),
        );
    }
  }
}
it("audits complete SDK geometry, unique seams and static contact across 3 LODs", async () => {
  let previous = Infinity;
  const contacts = new Set<string>();
  for (const lod of [0, 1, 2] as const) {
    const s = await buildVenatorLayout(lod);
    expect(s.occurrences).toHaveLength(25);
    expect(s.joins).toHaveLength(24);
    expect(s.construction.attachments.filter((p) => p.contract === "levels:Passage")).toHaveLength(
      48,
    );
    expect(s.triangles).toBeLessThan(previous);
    previous = s.triangles;
    expect(s.bytes).toBeLessThanOrEqual(venatorLayoutBudget.maxBytes);
    expect(s.complete.length).toBeLessThanOrEqual(venatorLayoutBudget.maxDraws);
    contacts.add(createHash("sha256").update(s.contact).digest("hex"));
    expect((await auditVenatorLayout(s)).triangles).toEqual(s.triangles);
    expect(s.transfer.mode).toBe("static");
    expect(s.transfer.parkedAt).toBe("lower");
    expect(s.landings).toEqual({ lower: [24, -9, -223], upper: [24, 160.4, -217] });
    // Physical seam check from *both* directions; cutaway has no say in it.
    for (const {
      a: { socket: p },
    } of s.joins) {
      const [x, y, z] = p.at;
      const dx = Math.abs(Math.cos(p.yaw)) > 0.5 ? 0.15 : 0,
        dz = dx === 0 ? 0.15 : 0;
      route(s, [x - dx, y, z - dz], [x + dx, y, z + dz]);
    }
  }
  expect(contacts.size).toBe(1);
}, 60000);
it("proves a non-preset 84cm pedestrian course to both hangars, the lift, rooms and bridge; no fake vertical walk", async () => {
  const z = -239.7;
  const edits = {
    throat: 8.2,
    offset: 14.4,
    forward: -13.5,
    midship: -68,
    afterRun: 19.7,
    glazing: false,
    pitch: 4.7,
    width: 5.7,
    opening: 0.49,
    cutaway: true,
  };
  const s = await buildVenatorLayout(1, edits);
  route(s, [0, -9, 20], [0, -9, z]);
  route(s, [0, -9, -119], [43, -9, -119]);
  route(s, [0, -9, z], [24, -9, z]);
  route(s, [24, -9, z], [24, -9, -220]);
  for (const station of [edits.forward, edits.midship])
    route(s, [-15, -9, station], [15, -9, station]);
  // Rebuild with the other static dock. Only the occupied chamber offers
  // access past the lips, not a navigable gap across an unoccupied shaft.
  expect(() => {
    route(s, [24, 160.4, -220], [24, 160.4, -168]);
  }).toThrow();
  const upper = await buildVenatorLayout(1, { ...edits, upperCar: true });
  route(upper, [24, 160.4, -220], [24, 160.4, -167.75]);
  expect(() => {
    route(upper, [24, -9, z], [24, -9, -220]);
  }).toThrow();
  expect(upper.transfer.stops.filter((p) => p.occupied).map((p) => p.id)).toEqual(["upper"]);
  expect(upper.meshes.length).toBeLessThan(upper.complete.length);
}, 30000);
it("rejects misleading plans even when the requested room names match", async () => {
  const s = await buildVenatorLayout(2);
  const [first, ...rest] = s.joins;
  if (!first) throw Error("No deck joints");
  expect(() => {
    verifyVenatorJoints(s, rest);
  }).toThrow(/Unconnected/u);
  expect(() => {
    verifyVenatorJoints(s, [first, ...s.joins]);
  }).toThrow(/repeated/u);
  expect(() => {
    verifyVenatorJoints(s, [
      { a: first.a, b: { ...first.b, socket: { ...first.b.socket, width: 2 } } },
      ...rest,
    ]);
  }).toThrow(/Broken/u);
  const empty = s.contact.slice();
  empty.fill(0);
  expect(() => {
    verifyVenatorJoints({ ...s, contact: empty }, s.joins);
  }).toThrow(/Missing deck/u);
});
it("the actual Models entry admits all deck examples and both extremes", async () => {
  for (const p of venatorLayoutCard.presets) {
    const model = await venatorLayoutCard.build({ ...p.values, lod: 2 });
    expect(model.facts?.Modules).toBe(25);
  }
  await buildVenatorLayout(2, { throat: 10, offset: 8, afterRun: 11, midship: -78, forward: 1 });
  await buildVenatorLayout(2, {
    throat: 6.5,
    offset: 17,
    afterRun: 24,
    midship: -46,
    forward: -19,
  });
}, 30000);
