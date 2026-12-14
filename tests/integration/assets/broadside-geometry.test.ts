import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { broadsidePropCards } from "@scenurgy/star-wars-pack/props/invisible-hand/broadside-deck";

const models = broadsidePropCards({ namespace: "star-wars", version: "1.0.0" });
const tiers = ["eco", "standard", "high", "ultra"] as const;
function digest(m: GalleryModel, includeNormals = true) {
  const h = createHash("sha256");
  for (const mesh of m.meshes) {
    h.update(mesh.positions);
    if (mesh.normals && includeNormals) h.update(mesh.normals);
    h.update(mesh.indices);
    h.update(JSON.stringify([mesh.part, mesh.surfaces]));
  }
  return h.digest("hex");
}
const slots = (m: GalleryModel) =>
  m.meshes.map((mesh) => [mesh.material, mesh.surfaces?.map(({ part, slot }) => [part, slot])]);

for (const model of models) {
  it(
    "keeps the mounted " + model.name + " inventory and refines only its near surface",
    async () => {
      const geometry = model.buildGeometry?.bind(model);
      if (!geometry) throw Error("Missing close geometry");
      for (const preset of model.presets) {
        const reference = await model.build(preset.values);
        let previous = 0;
        for (const geometryQuality of tiers) {
          const m = await geometry(preset.values, { geometryQuality });
          const cost = m.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
          expect(slots(m)).toEqual(slots(reference));
          expect(cost).toBeGreaterThan(previous);
          expect(cost).toBeLessThanOrEqual(50_000);
          previous = cost;
          if (geometryQuality === "standard") {
            expect(digest(m, false)).toBe(digest(reference, false));
          }
        }
        for (const lod of ["mid", "far"]) {
          const v = { ...preset.values, lod };
          expect(digest(await geometry(v, { geometryQuality: "ultra" }))).toBe(
            digest(await model.build(v)),
          );
        }
      }
    },
    30000,
  );
}
it("keeps round surfaces smooth at the duplicated meridian and their end caps flat", async () => {
  const model = models.find((m) => m.id.endsWith("-station"));
  const preset = model?.presets[0]?.values;
  if (!model?.buildGeometry || !preset) throw Error("No display");
  for (const geometryQuality of tiers) {
    const m = await model.buildGeometry(preset, { geometryQuality });
    const hit = m.meshes.find((mesh) =>
      mesh.surfaces?.some((s) => s.part === "station.relief.case"),
    );
    const span = hit?.surfaces?.find((s) => s.part === "station.relief.case");
    if (!hit?.normals || !span) throw Error("No surface data");
    let wall = 0,
      cap = 0;
    for (let index = span.firstIndex; index < span.firstIndex + span.indexCount; index++) {
      const i = 3 * Number(hit.indices[index]);
      const nx = Number(hit.normals[i]);
      if (Math.abs(nx) > 0.99) {
        cap++;
        continue;
      }
      const ny = Number(hit.normals[i + 1]),
        nz = Number(hit.normals[i + 2]);
      const y = Number(hit.positions[i + 1]) - 2.46,
        z = Number(hit.positions[i + 2]);
      expect((ny * y + nz * z) / Math.hypot(y, z)).toBeGreaterThan(0.999999);
      wall++;
    }
    expect(wall).toBeGreaterThan(0);
    expect(cap).toBe(wall);
  }
});
it("stays below the per-finish and per-job cutoffs at maximum repetition", async () => {
  for (const model of models) {
    const preset = model.presets[0]?.values;
    if (!model.buildGeometry || !preset) throw Error("Missing default");
    const all: GalleryValues = Object.fromEntries(
      model.fields.filter((f) => f.kind === "range").map((f) => [f.key, f.max]),
    );
    const v = { ...preset, ...all, ...("tiers" in preset ? { tiers: 1 } : {}) };
    const m = await model.buildGeometry(v, { geometryQuality: "ultra" });
    expect(m.meshes.every((mesh) => mesh.positions.length / 3 <= 65535)).toBe(true);
    expect(m.meshes.reduce((a, b) => a + b.indices.length / 3, 0)).toBeLessThanOrEqual(50_000);
  }
});
