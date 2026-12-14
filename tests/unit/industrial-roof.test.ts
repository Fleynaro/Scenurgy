import { describe, expect, it } from "vitest";
import { Draft, type V, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import { mesh } from "@scenurgy/buildings-pack/houses/mesh";
import { decodeIndustrial, type Industrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { halls, type Hall } from "@scenurgy/buildings-pack/industrial/plan";
import { roof, roofForm, roofTypes } from "@scenurgy/buildings-pack/industrial/roof";

const forms = [
  "flat",
  "shed",
  "gable",
  "monitor",
  "barrel",
  "butterfly",
  "sawtooth",
  "folded",
  "cone",
  "dome",
] as const;
const profiles = ["rect", "oval", "chamfer", "round", "soft"] as const;

/** @param input - Sparse public controls. @param level - Requested level.
 * @param seed - Deterministic feature key. @returns Last hall in the actual
 * site plan, so several cases exercise a translated, scaled secondary wing. */
function build(input: Partial<Industrial>, level = 0, seed = 335) {
  const hall = halls(decodeIndustrial(input)).at(-1);
  if (!hall) throw Error("Missing fitted hall");
  const d = new Draft(level, seed);
  roof(d, hall);
  return { d, hall };
}

/** @param h - Inside wall polygon.
 * @returns Analytical area of its mitred offset including the requested
 * projection. Add one rectangular strip per edge and the wedge t² tan(θ/2)
 * for each exterior turn θ. This oracle never constructs the eave polygon. */
function expanded(h: Hall) {
  const t = h.p.wallThickness + h.p.overhang;
  let area = 0;
  for (const [i, b] of h.ring.entries()) {
    const a = h.ring.at(i - 1),
      c = h.ring[(i + 1) % h.ring.length];
    if (!a || !c) throw Error("Unclosed contour");
    const u = b[0] - a[0],
      v = b[1] - a[1],
      x = c[0] - b[0],
      z = c[1] - b[1];
    const angle = Math.atan2(Math.abs(u * z - x * v), u * x + v * z);
    area += (a[1] * b[0] - a[0] * b[1]) / 2 + t * Math.hypot(u, v) + t * t * Math.tan(angle / 2);
  }
  return area;
}

/** @param points - A convex panel in site metres.
 * @returns Its projected unsigned area in square metres. */
function planArea(points: readonly V[]) {
  let value = 0,
    previous = points.at(-1);
  for (const next of points) {
    if (previous) value += previous[0] * next[2] - previous[2] * next[0];
    previous = next;
  }
  return Math.abs(value) / 2;
}

/** @param patch - A possibly sloping convex panel. @param at - Vertical ray origin.
 * @returns Whether the projected fan contains this point. Boundary is included. */
function covers(patch: Shape, at: V) {
  const p = patch.points;
  if (!p) return false;
  let sign = 0;
  for (const [i, b] of p.entries()) {
    const a = p.at(i - 1);
    if (!a) throw Error("Open panel");
    const test = (b[0] - a[0]) * (at[2] - a[2]) - (b[2] - a[2]) * (at[0] - a[0]);
    if (Math.abs(test) < 1e-8) continue;
    if (sign * test < 0) return false;
    sign = Math.sign(test);
  }
  return true;
}

/** @param d - A single draft.
 * @returns Measured cost after batching. Reject zero-area or reflected triangles
 * after conversion to Float32, where a near-tangent corner can lose precision. */
function buffers(d: Draft) {
  let vertices = 0,
    triangles = 0,
    bytes = 0;
  for (const { positions, normals, indices, surfaces } of mesh(d)) {
    vertices += positions.length / 3;
    triangles += indices.length / 3;
    bytes += positions.byteLength + normals.byteLength + indices.byteLength;
    let cursor = 0;
    for (const range of surfaces) {
      if (range.firstIndex !== cursor) throw Error("Gap in " + range.slot);
      cursor += range.indexCount;
    }
    if (cursor !== indices.length) throw Error("Unbound roof surface");
    for (let j = 0; j < indices.length; j += 3) {
      const a = 3 * Number(indices[j]),
        b = 3 * Number(indices[j + 1]),
        c = 3 * Number(indices[j + 2]);
      const delta = (i: number, k: number) => Number(positions[i + k]) - Number(positions[a + k]);
      const x = delta(b, 0),
        y = delta(b, 1),
        z = delta(b, 2),
        u = delta(c, 0),
        v = delta(c, 1),
        w = delta(c, 2);
      const dot =
        (y * w - z * v) * Number(normals[a]) +
        (z * u - x * w) * Number(normals[a + 1]) +
        (x * v - y * u) * Number(normals[a + 2]);
      if (!(dot > 0)) throw Error("Reflected or collapsed triangle " + String(j / 3));
    }
  }
  return { triangles, vertices, bytes };
}

describe("industrial roofs", () => {
  it("partitions both skins over 150 scaled plans with true vent wells and skylights", () => {
    let i = 0;
    for (const form of forms)
      for (const profile of profiles)
        for (const level of [0, 1, 2]) {
          i++;
          const { d, hall } = build(
            {
              roof: form,
              profile,
              transverseRoof: i % 2 === 0,
              roofBays: (i % 8) + 1,
              depth: 18 + ((17 * i) % 127),
              width: 16 + ((31 * i) % 81),
              corner: (i % 3) / 2,
              facets: 1 + (i % 6),
              overhang: (i % 5) * 0.3125,
              pitch: (i % 9) / 8,
              bodies: 1 + (i % 5),
              layout: "ell",
              wingLength: 1.05 + 0.39 * (i % 6),
              roofVents: (i % 4) / 3,
              skylights: (i % 7) / 6,
              glazing: (i % 3) / 2,
              trusses: 0.7,
            },
            level,
            i,
          );
          const panels = d.shapes.filter((s) => s.type === "RoofDeck" || s.type === "ShedLight");
          const holes = Array.from(d.groups.entries()).filter(([, g]) => g.type === "RoofVent");
          let cut = 0;
          for (const [id, g] of holes) {
            expect(panels.some((s) => covers(s, g.position))).toBe(false);
            const legs = d.shapes.filter((s) => s.type === "VentPost" && s.options.parent === id);
            expect(legs).toHaveLength(4);
            cut += planArea(legs.map((s) => s.center));
          }
          for (const sign of [-1, 1]) {
            const projected = panels.reduce(
              (sum, s) => sum + (s.outward?.[1] === sign && s.points ? planArea(s.points) : 0),
              0,
            );
            expect(projected + cut).toBeCloseTo(expanded(hall), 5);
          }
          const light = panels.find((s) => s.type === "ShedLight");
          expect(Boolean(light)).toBe(hall.p.skylights > 0);
          if (light) {
            const hits = panels.filter((s) => covers(s, light.center));
            expect(hits.map((s) => s.finish)).toEqual(["glass", "glass"]);
          }
          expect(buffers(d).triangles).toBeGreaterThan(0);
        }
  });

  it.each(forms)("preserves %s material ownership and cuts indexed cost twice", (form) => {
    const opts = {
      roof: form,
      width: 16,
      depth: 18,
      roofBays: 8,
      roofVents: 1,
      skylights: 1,
      profile: "soft",
      corner: 0,
      facets: 6,
      abandonment: 0.4,
    } as const;
    const { d: near } = build(opts);
    const levels = [near, build(opts, 1).d, build(opts, 2).d];
    const owners = new Map(
      near.shapes.map((s) => [s.id, [s.type, s.finish, s.options.parent].join("/")]),
    );
    const types = new Set<string>(roofTypes);
    let prior = { vertices: Infinity, triangles: Infinity, bytes: Infinity };
    for (const d of levels) {
      for (const s of d.shapes) {
        if (
          !types.has(s.type) ||
          owners.get(s.id) !== [s.type, s.finish, s.options.parent].join("/")
        )
          throw Error("Lost roof identity " + s.id);
        if (
          !s.options.parent ||
          (!near.groups.has(s.options.parent) && !owners.has(s.options.parent))
        )
          throw Error("Missing parent of " + s.id);
      }
      const cost = buffers(d);
      expect(cost.vertices).toBeLessThan(prior.vertices);
      expect(cost.triangles).toBeLessThan(prior.triangles);
      expect(cost.bytes).toBeLessThan(prior.bytes);
      prior = cost;
    }
    expect(owners.size + near.groups.size).toBeLessThan(320);
    expect(buffers(near).triangles).toBeLessThan(24000);
  });

  it("closes both end walls to each tooth without filling a light with opaque wall stock", () => {
    for (const level of [0, 1, 2]) {
      const { d, hall } = build(
        { roof: "sawtooth", roofBays: 5, overhang: 0, pitch: 0.35, glazing: 1 },
        level,
      );
      const half = hall.p.width / 2 + hall.p.wallThickness,
        z = hall.p.depth / 2 + hall.p.wallThickness;
      const base = hall.p.storeyHeight * hall.p.floors;
      const ends = d.shapes.filter((s) => s.type === "GableWall" || s.type === "GableLight");
      for (const dir of [-1, 1]) {
        // The painted end area equals the rectangle under the eaves plus
        // five triangular sections. Recover the actual peak from its lining.
        const ridge = Math.max(
          ...d.shapes
            .filter((s) => s.type === "RoofDeck" && s.outward?.[1] === -1)
            .flatMap((s) => s.points?.map((p) => p[1]) ?? []),
        );
        const wall = ends.filter((s) => Math.abs(s.center[2] - dir * z) < 1e-7);
        const area = wall.reduce(
          (sum, s) => sum + planArea(s.points?.map(([x, y]) => [x, 0, y]) ?? []),
          0,
        );
        expect(area).toBeCloseTo(half * (ridge - base + 0.24), 6);
        expect(wall.filter((s) => s.type === "GableLight")).toHaveLength(10);
        expect(wall.every((s) => s.outward && s.outward[2] * dir > 0)).toBe(true);
      }
    }
  });

  it("seats the tension rails in curved walls while retaining the last storey's headroom", () => {
    for (const transverseRoof of [false, true]) {
      const { d, hall } = build({
        roof: "barrel",
        profile: "oval",
        facets: 6,
        transverseRoof,
        bodies: 2,
        layout: "ell",
        trusses: 1,
        storeyHeight: 4,
        wallThickness: 0.18,
        lighting: 1,
        technology: 1,
      });
      const ties = d.shapes.filter((s) => s.type === "TieBeam");
      expect(ties.length).toBeGreaterThan(1);
      for (const tie of ties)
        for (const sign of [-1, 1]) {
          const half = (sign * tie.size[0]) / 2;
          const x = tie.center[0] + (transverseRoof ? 0 : half),
            z = tie.center[2] + (transverseRoof ? half : 0);
          // The largest signed distance to the inside support lines must
          // be positive (embedded), but within the thickness of the wall.
          const depth = Math.max(
            ...hall.ring.map(([u, v], i) => {
              const a = hall.ring.at(i - 1);
              if (!a) throw Error("Missing wall edge");
              const dx = u - a[0],
                dz = v - a[1];
              return ((z - v) * dx - (x - u) * dz) / Math.hypot(dx, dz);
            }),
          );
          expect(depth).toBeGreaterThan(0);
          expect(depth).toBeLessThan(hall.p.wallThickness);
        }
      const min = hall.p.floors * hall.p.storeyHeight - 0.42;
      for (const batch of mesh(d)) {
        for (let i = 1; i < batch.positions.length; i += 3)
          if (Number(batch.positions[i]) < min)
            throw Error("Roof member intrudes into the occupied envelope");
      }
    }
  });

  it("honours explicit zeros and style-independent form pins while auto uses the programme", () => {
    expect(roofForm(decodeIndustrial({ purpose: "hangar" }))).toBe("barrel");
    expect(roofForm(decodeIndustrial({ purpose: "mill" }))).toBe("sawtooth");
    expect(roofForm(decodeIndustrial({ purpose: "mill", scifi: 1 }))).toBe("dome");
    const opts = {
      roof: "gable",
      scifi: 1,
      skylights: 0,
      trusses: 0,
      roofVents: 0,
      roofSeams: 0,
    } as const;
    const { d } = build(opts);
    expect(d.shapes.some((s) => s.type === "RoofRidge")).toBe(true);
    expect(
      d.shapes.some((s) => s.finish === "glass" || s.type === "VentCap" || s.type === "RoofSeam"),
    ).toBe(false);
    expect(Array.from(d.groups.values()).some((g) => g.type === "Truss")).toBe(false);
    expect(d.shapes).toEqual(build(opts).d.shapes);
    expect(() => decodeIndustrial({ roofBays: 1.5 })).toThrow();
  });
});
