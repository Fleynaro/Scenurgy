import { expect, it } from "vitest";
import { mc75Gallery } from "../../asset-packs/star-wars/spacecraft/ships/mc75";
import type { GalleryModel } from "@scenurgy/asset-sdk";

const base = mc75Gallery.presets[0]!.values;
/** Measure the assembled vehicle, not the disconnected theoretical profile.
 * Test the root, foot, mast and room bounds in asset metres at every LOD. */
function bounds(model: GalleryModel, key: string) {
  const span = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (const draw of model.meshes)
    for (const part of draw.surfaces ?? []) {
      if (part.part !== key) continue;
      for (let i = part.firstIndex; i < part.firstIndex + part.indexCount; i++) {
        const id = draw.indices[i]! * 3;
        for (let j = 0; j < 3; j++) {
          const p = draw.positions[id + j]!;
          span[2 * j] = Math.min(span[2 * j]!, p);
          span[2 * j + 1] = Math.max(span[2 * j + 1]!, p);
        }
      }
    }
  expect(span.every(Number.isFinite)).toBe(true);
  return span as [number, number, number, number, number, number];
}
it("preserves the measured bow, saddle, taper, bridge and shoe silhouette on all devices", async () => {
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await mc75Gallery.buildGeometry!({ ...base, lod }, { geometryQuality });
      const mast = bounds(model, "dorsal-mast");
      const shoe = bounds(model, "keel-shoe");
      const shaft = bounds(model, "ventral-pylon");
      const prow = bounds(model, "prow");
      const room = bounds(model, "bay");
      expect(mast[3]).toBeCloseTo(186.6, 1);
      expect(shoe[2]).toBeCloseTo(-485.16, 1);
      expect(shoe[3]).toBeGreaterThan(shaft[2]);
      expect(shoe[5] - shoe[4]).toBeGreaterThan(120);
      expect(prow[1] - prow[0]).toBeGreaterThan(450);
      expect((room[5] + room[4]) * 0.5).toBeLessThan(shaft[4]);
      expect(room[1]).toBeLessThan(0);
      // The painted collar runs from -8.14 to +10.01. The whole bay is
      // in its lower half, and clears the six main ribs including its rim.
      const lip = bounds(model, "bay-lip");
      expect(lip[4]).toBeGreaterThan(-8.14 * 12);
      expect(lip[3]).toBeLessThan(0);
      expect(lip[1]).toBeLessThan(0);
      if (lod !== "far") {
        const fan = bounds(model, "port-vent-recess");
        const clearance = fan[4] - lip[5];
        expect(clearance).toBeGreaterThan(0);
        expect(clearance).toBeLessThan(12);
        for (let i = 0; i < 6; i++)
          expect(bounds(model, "port-rib-" + i)[4]).toBeGreaterThan(lip[5]);
        // Corresponds to the red pointer on the reference, between the
        // trailing channel and the aft edge of the ribbed panel.
        expect((lip[4] + lip[5]) * 0.5).toBeGreaterThan(-3 * 12);
        expect((lip[4] + lip[5]) * 0.5).toBeLessThan(-1 * 12);
      }
      const triangles = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
      for (const m of model.meshes) {
        expect(m.positions.every(Number.isFinite)).toBe(true);
        expect(m.normals?.every(Number.isFinite)).toBe(true);
        expect(m.surfaces?.reduce((n, q) => n + q.indexCount, 0)).toBe(m.indices.length);
      }
    }
  }
});
it("keeps the structural bay fixed when changing the mast, vertical keel or lighting", async () => {
  const dark = await mc75Gallery.build({ ...base, mast: 75, keel: 125, windows: 0 });
  const lit = await mc75Gallery.build({ ...base, mast: 125, keel: 75, windows: 100 });
  expect(bounds(lit, "bay")).toEqual(bounds(dark, "bay"));
  expect(bounds(lit, "dorsal-mast")[3]).toBeGreaterThan(bounds(dark, "dorsal-mast")[3]);
  expect(bounds(lit, "keel-shoe")[2]).toBeGreaterThan(bounds(dark, "keel-shoe")[2]);
  expect(dark.meshes.some((m) => String(m.material).endsWith(".port"))).toBe(false);
  expect(lit.meshes.some((m) => String(m.material).endsWith(".port"))).toBe(true);
});
