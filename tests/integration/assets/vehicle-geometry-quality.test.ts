import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";

const tiers = ["eco", "standard", "high", "ultra"] as const;

/** @param model - Same provider and same physical settings, at one distance.
 * @returns A digest covering the complete rendered prefix, including normals. */
function digest(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const mesh of model.meshes) {
    hash.update(mesh.positions).update(mesh.indices);
    if (mesh.normals) hash.update(mesh.normals);
  }
  return hash.digest("hex");
}

/** @param model - Main bike without a second pane.
 * @returns Maximum normal discontinuity at coincident quad edges and
 * the largest angular step along actual parameter lines (not diagonals).
 * Flat per-face normals appear perfect by the latter metric alone. */
function glazing(model: GalleryModel) {
  const pane = model.meshes.find(
    (mesh) =>
      mesh.part === "bike.cockpit.screen" ||
      mesh.surfaces?.some((s) => s.part === "bike.cockpit.screen"),
  );
  if (!pane?.normals) throw Error("Missing glass");
  const p = pane.positions,
    n = pane.normals;
  const seen = new Map<string, number>();
  const distance = (a: number, b: number) =>
    Math.hypot(...n.slice(a, a + 3).map((v, j) => v - (n[b + j] ?? NaN)));
  let jump = 0,
    step = 0;
  for (let i = 0; i < p.length; i += 3) {
    const point = p.slice(i, i + 3).join(",");
    const previous = seen.get(point);
    if (previous !== undefined) jump = Math.max(jump, distance(i, previous));
    else seen.set(point, i);
    if (Math.abs(Math.hypot(...n.subarray(i, i + 3)) - 1) > 1e-6 || !(Number(n[i + 2]) > 0))
      throw Error("Invalid glazing normal");
    step = Math.max(step, distance(i, i % 12 === 9 ? i - 9 : i + 3));
  }
  expect(seen.size).toBeLessThan(p.length / 6);
  expect(jump).toBe(0);
  return { triangles: pane.indices.length / 3, degrees: (360 * Math.asin(step / 2)) / Math.PI };
}

it("keeps the windshield optically continuous at fixed distance and hard rims independent", async () => {
  const bike = vehicles.find((b) => b.id === "motorcycle");
  const values = bike?.presets[0]?.values;
  if (!bike?.buildGeometry || !values) throw Error("Missing motorcycle geometry");
  const standard = await bike.build(values);
  let step = Infinity,
    triangles = 0;
  for (const geometryQuality of tiers) {
    const model = await bike.buildGeometry(values, { geometryQuality });
    const glass = glazing(model);
    expect(glass.degrees).toBeLessThan(step);
    expect(glass.triangles).toBeGreaterThan(triangles);
    expect(model.facts).toEqual({ ...standard.facts, Geometry: model.facts?.Geometry });
    expect(model.mechanisms).toEqual(standard.mechanisms);
    if (geometryQuality === "standard") expect(digest(model)).toBe(digest(standard));
    if (geometryQuality === "ultra") {
      expect(glass.degrees).toBeLessThan(5);
      // Smooth only the rolled side walls. Both cut ends must stay closed
      // on the original planes; neighbouring folded flanks remain angular.
      for (const part of [
        "bike.cowl.nose",
        "bike.cockpit.right.mirror",
        "bike.cockpit.right.mirror.face",
      ]) {
        const formed = shoulder(model, part);
        const original = shoulder(standard, part);
        expect(formed.planes).toEqual(original.planes);
        expect(formed.jumps).toBe(0);
        expect(original.jumps).toBeGreaterThan(0);
        expect(formed.sides).toBeGreaterThan(original.sides);
      }
      expect(shoulder(model, "bike.cowl.right")).toEqual(shoulder(standard, "bike.cowl.right"));
      const enabled = await bike.buildGeometry(
        { ...values, destructible: true },
        { geometryQuality },
      );
      expect(enabled.fracture).toBeDefined();
      expect(digest(enabled)).toBe(digest(model));
    }
    step = glass.degrees;
    triangles = glass.triangles;
  }
  const alternate = { ...values, screen: "touring", screenSlope: 56, screenHeight: 0.65 };
  for (const lod of ["mid", "far"]) {
    const base = await bike.buildGeometry({ ...alternate, lod }, { geometryQuality: "eco" });
    const fine = await bike.buildGeometry({ ...alternate, lod }, { geometryQuality: "ultra" });
    glazing(base);
    glazing(fine);
    if (lod === "far") expect(digest(base)).toBe(digest(fine));
    else expect(digest(base)).not.toBe(digest(fine));
  }
}, 60000);

/** @param model - One realised draw set.
 * @returns Ordered materials and their physical owners. Ranges may change
 * length, but a reflection, attachment or interaction must not switch parts. */
function owners(model: GalleryModel) {
  return model.meshes.map((mesh) => [
    mesh.material,
    mesh.color,
    mesh.part,
    mesh.surfaces?.map((s) => [s.part, s.slot]),
  ]);
}

it.each(vehicles)(
  "scales $id curves at fixed Near; all profiles share the exact Far stock",
  async (card) => {
    const values = card.presets[0]?.values;
    if (!values || !card.buildGeometry) throw Error("Missing vehicle preview profile");
    const near = { ...values, lod: "near" };
    const stock = await card.build(near);
    let last = 0;
    for (const geometryQuality of tiers) {
      const model = await card.buildGeometry(near, { geometryQuality });
      expect(model.facts?.Geometry?.toString().toLowerCase()).toBe(geometryQuality);
      const count = model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(count).toBeGreaterThan(last);
      last = count;
      if (geometryQuality === "standard") expect(digest(model)).toBe(digest(stock));
      expect(owners(model)).toEqual(owners(stock));
      expect(model.mechanisms).toEqual(stock.mechanisms);
      for (const key of ["Parts", "Attachments", "Supports", "Colliders"]) {
        expect(model.facts?.[key]).toBeDefined();
        expect(model.facts?.[key]).toBe(stock.facts?.[key]);
      }
    }
    const far = { ...values, lod: "far" };
    const compact = await card.buildGeometry(far, { geometryQuality: "eco" });
    const premium = await card.buildGeometry(far, { geometryQuality: "ultra" });
    expect(premium.facts?.Geometry).toBe("Shared · Far");
    expect(digest(premium)).toBe(digest(compact));
  },
  60000,
);

/** @param model - Installed inspection model. @param name - One stable owner.
 * @returns Hard end planes and normal continuity on the shell, independently
 * of how many materials share the buffer. Count actual corners, not metadata. */
function shoulder(model: GalleryModel, name: string) {
  const normals = new Map<string, string>();
  const planes = new Set<number>();
  let jumps = 0,
    sides = 0;
  for (const { positions: p, normals: n, indices, surfaces, part } of model.meshes) {
    if (!n) continue;
    for (const range of surfaces ?? [{ part, firstIndex: 0, indexCount: indices.length }]) {
      if (range.part !== name) continue;
      const corners = new Set(
        indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
      );
      for (const vertex of corners) {
        const i = vertex * 3;
        if (n[i] === 0 && n[i + 1] === 0 && Math.abs(Number(n[i + 2])) === 1) {
          planes.add(Number(p[i + 2]));
          continue;
        }
        const key = p.subarray(i, i + 3).join(",");
        const normal = n.subarray(i, i + 3).join(",");
        if (normals.has(key) && normals.get(key) !== normal) jumps++;
        normals.set(key, normal);
        sides++;
      }
    }
  }
  expect(planes.size).toBe(2);
  return { planes, jumps, sides };
}
