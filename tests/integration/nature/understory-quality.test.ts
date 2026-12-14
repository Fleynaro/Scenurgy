import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/nature-pack/gallery";

const tiers = ["eco", "standard", "high", "ultra"] as const;

/** @param model - One requested Gallery projection.
 * @returns Exact buffer digest, independent of labels and nominal budgets. */
function measure(model: GalleryModel) {
  const mesh = model.meshes[0];
  if (!mesh?.normals || !mesh.colors || !mesh.surfaces || model.meshes.length !== 1)
    throw Error("Incomplete understory draw");
  const arrays = [mesh.positions, mesh.normals, mesh.indices, mesh.colors];
  const hash = createHash("sha256");
  let bytes = 0;
  for (const a of arrays) {
    hash.update(a);
    bytes += a.byteLength;
  }
  let offset = 0;
  const owners = mesh.surfaces.map(({ part, slot, firstIndex, indexCount }) => {
    if (firstIndex !== offset || indexCount <= 0 || indexCount % 3 || part !== slot)
      throw Error("Split or phantom understory owner");
    offset += indexCount;
    return part;
  });
  expect(offset).toBe(mesh.indices.length);
  expect(model.facts?.["Geometry bytes"]).toBe(bytes);
  expect(bytes).toBeLessThanOrEqual(16 * 1024 * 1024);
  return {
    owners,
    triangles: offset / 3,
    hash: hash.digest("hex"),
    stage: model.stage,
    finish: [mesh.material, mesh.roughness, mesh.detail, mesh.weathering, mesh.weatheringScale],
  };
}

it.each(["grass", "rosette", "shrub", "rock"])(
  "%s keeps all owners and the authored finish; only inspection density changes",
  async (id) => {
    const card = gallery.find((x) => x.id === id);
    if (!card?.buildGeometry) throw Error("Missing understory projection");
    for (const preset of card.presets) {
      const base = measure(await card.build(preset.values));
      let previous = 0;
      for (const geometryQuality of tiers) {
        const model = await card.buildGeometry(preset.values, { geometryQuality });
        const actual = measure(model);
        expect(actual.triangles).toBeGreaterThan(previous);
        expect(actual.triangles).toBeLessThanOrEqual(250000);
        previous = actual.triangles;
        expect(model.facts?.Geometry).toBe(geometryQuality);
        expect(actual.owners).toEqual(base.owners);
        expect(actual.stage).toEqual(base.stage);
        expect(actual.finish).toEqual(base.finish);
        if (geometryQuality === "standard") expect(actual.hash).toBe(base.hash);
      }
    }
    const start = card.presets[1];
    if (!start) throw Error("Missing second recipe");
    for (const detail of [0, 1, 2, 3]) {
      const pins = { ...start.values, seed: 42513, detail };
      const native = measure(await card.build(pins)).hash;
      const fine = measure(await card.buildGeometry(pins, { geometryQuality: "ultra" })).hash;
      for (const geometryQuality of tiers) {
        const result = measure(await card.buildGeometry(pins, { geometryQuality })).hash;
        if (detail || geometryQuality === "standard") expect(result).toBe(native);
        if (geometryQuality === "ultra") expect(result).toBe(fine);
      }
    }
  },
  30000,
);

it("keeps an all-flowering held-out shrub within budget without dropping owners", async () => {
  const card = gallery.find((x) => x.id === "shrub");
  const preset = card?.presets[0];
  if (!card?.buildGeometry || !preset) throw Error("Missing shrub");
  const pins = {
    ...preset.values,
    canes: 16,
    density: 1,
    broken: 0,
    disease: 0,
    flowers: 1,
    petals: 20,
    occupied: 1,
    forks: 5,
    leaves: 12,
  };
  const result = measure(await card.buildGeometry(pins, { geometryQuality: "ultra" }));
  expect(result.triangles).toBeLessThanOrEqual(250000);
  // Crown + 16 * (one leader + five branches) * (wood + leaves + disc + petals).
  expect(result.owners).toHaveLength(1 + 16 * 6 * (1 + 12 + 1 + 20));
  expect(result.owners).toEqual(measure(await card.build(pins)).owners);
  expect(() =>
    card.buildGeometry?.({ ...pins, detail: 4 }, { geometryQuality: "ultra" }),
  ).toThrow();
});
