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
    expect(model.facts).toEqual(standard.facts);
    expect(model.mechanisms).toEqual(standard.mechanisms);
    if (geometryQuality === "standard") expect(digest(model)).toBe(digest(standard));
    if (geometryQuality === "ultra") {
      expect(glass.degrees).toBeLessThan(5);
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
