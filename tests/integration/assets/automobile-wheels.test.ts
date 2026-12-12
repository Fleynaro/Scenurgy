import type { GalleryMesh } from "@scenurgy/asset-sdk";
import cars from "@scenurgy/vehicles-pack/gallery";
import { layout } from "@scenurgy/vehicles-pack/automobiles/layout";
import { defaults } from "@scenurgy/vehicles-pack/automobiles/parameters";
import type { CarParameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import { expect, it } from "vitest";

/** One true index interval. A shared draw's inspector group can be the
 * entire car, so grouping by mesh.part alone would lose the four corners. */
type Surface = Pick<GalleryMesh, "part" | "positions" | "indices" | "material">;

/** @param values - Complete car controls assembled independently of presets.
 * @param lod - Public editor selection. @returns Zero-copy surface views of
 * the validated preview, including bodywork that can obscure the wheels. */
async function inspect(values: CarParameters, lod: "near" | "mid" | "far"): Promise<Surface[]> {
  const builder = cars[0];
  if (!builder) throw Error("Missing road car gallery entry");
  const model = await builder.build({ ...values, seed: 71, lod });
  return model.meshes.flatMap(
    ({ part, positions, indices, material, surfaces }) =>
      surfaces?.map(({ part, firstIndex, indexCount }) => ({
        part,
        positions,
        material,
        indices: indices.subarray(firstIndex, firstIndex + indexCount),
      })) ?? [{ part, positions, material, indices }],
  );
}

/** @param faces - Actual indexed surfaces of one component. @param y - Axle height in metres.
 * @param z - Longitudinal centre in metres. @returns Radial and signed lateral bounds and
 * the two outermost road contacts. Unreferenced vertices never count as evidence. */
function measure(faces: readonly Surface[], y: number, z: number) {
  let left = Infinity,
    right = -Infinity,
    inner = Infinity,
    outer = 0,
    bottom = Infinity,
    top = -Infinity;
  let first = Infinity,
    last = -Infinity;
  for (const { positions: p, indices } of faces) {
    for (const index of indices) {
      const x = p[index * 3] ?? NaN,
        h = p[index * 3 + 1] ?? NaN,
        s = p[index * 3 + 2] ?? NaN;
      const r = Math.hypot(h - y, s - z);
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, h);
      top = Math.max(top, h);
      inner = Math.min(inner, r);
      outer = Math.max(outer, r);
      // One micrometre is more than the rounding of one vehicle-space Float32.
      if (Math.abs(h) < 1e-6) {
        first = Math.min(first, x);
        last = Math.max(last, x);
      }
    }
  }
  return { left, right, bottom, top, inner, outer, contact: last - first };
}

/** @param surfaces - All draws, with primitive ownership intact. @param side - Outward X sign.
 * @param y - Height of the sight line. @param z - Longitudinal aim in metres.
 * @returns First physical surface seen along the axle from the requested side.
 * Project onto YZ and interpolate X from barycentric coordinates. This
 * oracle operates directly on triangles, without trusting a declared port,
 * bounding box, expected wheel part or a particular triangle order. */
function firstHit(
  surfaces: readonly Surface[],
  side: number,
  y: number,
  z: number,
): string | undefined {
  let nearest = -Infinity;
  let hit: string | undefined;
  for (const { part, positions: p, indices: t } of surfaces) {
    for (let i = 0; i < t.length; i += 3) {
      const a = 3 * (t[i] ?? NaN),
        b = 3 * (t[i + 1] ?? NaN),
        c = 3 * (t[i + 2] ?? NaN);
      const y0 = p[a + 1] ?? NaN,
        z0 = p[a + 2] ?? NaN;
      const by = (p[b + 1] ?? NaN) - y0,
        bz = (p[b + 2] ?? NaN) - z0;
      const cy = (p[c + 1] ?? NaN) - y0,
        cz = (p[c + 2] ?? NaN) - z0;
      const area = by * cz - bz * cy;
      // Parallel faces have no area in the projection. Skip submicron slivers.
      if (Math.abs(area) < 1e-12) continue;
      const u = ((y - y0) * cz - (z - z0) * cy) / area,
        v = (by * (z - z0) - bz * (y - y0)) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const depth = side * ((1 - u - v) * (p[a] ?? NaN) + u * (p[b] ?? NaN) + v * (p[c] ?? NaN));
      if (depth > nearest) {
        nearest = depth;
        hit = part;
      }
    }
  }
  return hit;
}

it("keeps four ground contacts, flange seats and axle identities across three wheel resolutions", async () => {
  // Extreme section widths and rim ratios cross over the expected body
  // styles. The raised example also places the pivots above the wheel axis.
  const designs: CarParameters[] = [
    {
      ...defaults,
      body: "hatchback",
      width: 1.58,
      clearance: 350,
      wheelSize: 0,
      tyreWidth: 345,
      track: 0,
      spokes: 10,
      rimSize: 53,
      rimStyle: "mesh",
      tread: "trail",
      brakes: "ceramic",
    },
    {
      ...defaults,
      body: "pickup",
      width: 2.18,
      clearance: 70,
      wheelSize: 100,
      tyreWidth: 155,
      track: 100,
      spokes: 4,
      rimSize: 83,
      rimStyle: "aero",
      tread: "slick",
      brakes: "standard",
    },
  ];
  for (const design of designs) {
    const d = layout(design);
    let prior = Infinity;
    for (const [lod, limit] of [
      ["near", 17000],
      ["mid", 6000],
      ["far", 1800],
    ] as const) {
      const surfaces = await inspect(design, lod);
      let triangles = 0;
      for (const [axle, z] of [
        ["front", d.front],
        ["rear", d.rear],
      ] as const) {
        for (const side of [-1, 1]) {
          const id = axle + (side < 0 ? "Left" : "Right");
          const parts = surfaces.filter((s) => s.part.startsWith(id + "."));
          const ids = new Set(parts.map((s) => s.part));
          const only = (suffix: string) => parts.filter((s) => s.part === id + suffix);
          triangles += parts.reduce((n, s) => n + s.indices.length / 3, 0);
          const tread = measure(only(".tyre.tread"), d.r, z);
          const rubber = measure(only(".tyre"), d.r, z);
          const rim = measure(only(".rim"), d.r, z);
          expect(tread.bottom).toBeCloseTo(0, 6);
          expect(tread.top).toBeCloseTo(2 * d.r, 6);
          expect(tread.contact).toBeGreaterThan(0.1 * d.tyre);
          expect(tread.outer).toBeCloseTo(d.r, 6);
          expect(rubber.left).toBeCloseTo(side * d.track - design.tyreWidth / 2000, 6);
          expect(rubber.right).toBeCloseTo(side * d.track + design.tyreWidth / 2000, 6);
          expect(rubber.inner).toBeCloseTo(rim.outer, 6);
          expect(rim.outer).toBeCloseTo((d.r * design.rimSize) / 100, 6);
          expect(rubber.outer).toBeLessThan(tread.outer);
          expect(ids.has(id + ".hub")).toBe(true);
          expect(ids.has(id + ".rotor")).toBe(true);
          expect(ids.has(id + ".caliper")).toBe(lod !== "far");
          expect(ids.has(id + ".spindle")).toBe(lod !== "far");
          expect(ids.has(id + ".hub.nut1")).toBe(lod === "near");
          const arms = Array.from(ids).filter((x) => x.startsWith(id + ".rim.spoke"));
          expect(arms).toHaveLength(design.spokes * (design.rimStyle === "mesh" ? 2 : 1));
        }
      }
      expect(triangles).toBeLessThanOrEqual(limit);
      expect(triangles).toBeLessThan(prior);
      prior = triangles;
    }
  }
}, 15000);

it("resolves the hub, tyre, spokes and brake through real wheel apertures for six rim designs", async () => {
  const styles = ["split", "star", "mesh", "aero", "steel", "turbine"] as const;
  const silhouettes = new Set<string>();
  for (const rimStyle of styles) {
    const design = { ...defaults, body: "wagon" as const, rimStyle, spokes: 5 };
    const d = layout(design),
      surfaces = await inspect(design, "near");
    // Aim slightly off-centre, away from the shared fan vertex.
    expect(firstHit(surfaces, -1, d.r + 0.003, d.front)).toBe("frontLeft.hub.cap");
    expect(firstHit(surfaces, 1, (d.r - d.rim) / 2, d.rear)).toBe("rearRight.tyre");
    // A ring inside the front brake track must pass through gaps as
    // well as metal. A painted opaque disk with fake spokes fails here.
    // Sample around every sector, independently of the spoke tessellation.
    const hits = Array.from({ length: 100 }, (_, i) => {
      const a = (2 * Math.PI * (i + 0.37)) / 100;
      return firstHit(
        surfaces,
        1,
        d.r + 0.64 * d.rim * Math.cos(a),
        d.front + 0.64 * d.rim * Math.sin(a),
      );
    });
    expect(hits).toContain("frontRight.rotor");
    expect(hits).toContain("frontRight.caliper");
    expect(hits).toContain("frontRight.rim.spoke1");
    silhouettes.add(hits.map((x) => (x?.startsWith("frontRight.rim.spoke") ? "1" : "0")).join(""));
  }
  expect(silhouettes.size).toBe(styles.length);
  // Never silently change an unrepresentable director pin to a denser alloy.
  await expect(inspect({ ...defaults, spokes: 11 }, "near")).rejects.toThrow();
}, 15000);
