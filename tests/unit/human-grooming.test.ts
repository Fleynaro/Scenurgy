import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-pack/gallery";
import { headHeight, parameters } from "@scenurgy/characters-pack/parameters";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";

/**
 * @param selections - Sparse wardrobe and grooming pins, independent of examples.
 * @returns Actual meshes after admission through the public provider and SDK.
 */
async function figure(selections: GalleryValues): Promise<GalleryModel> {
  const card = gallery[0];
  if (!card) throw Error("Missing human gallery");
  return card.build({ lod: "near", ...selections });
}

/**
 * @param model - SDK-validated preview.
 * @returns Peak height and front extremum in metres for each visible part.
 * Iterate only referenced triangles. A label on a merged batch or a loose
 * unreferenced vertex cannot stand in for actual coverage.
 */
function extents(model: GalleryModel) {
  const surfaces = new Map<string, { top: number; front: number; triangles: number }>();
  for (const mesh of model.meshes) {
    const ranges = mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ];
    for (const { part, firstIndex, indexCount } of ranges) {
      let top = -Infinity,
        front = -Infinity;
      for (const index of mesh.indices.subarray(firstIndex, firstIndex + indexCount)) {
        top = Math.max(top, mesh.positions[index * 3 + 1] ?? NaN);
        front = Math.max(front, mesh.positions[index * 3 + 2] ?? NaN);
      }
      surfaces.set(part, { top, front, triangles: indexCount / 3 });
    }
  }
  return surfaces;
}

it("fits all head coverings to recombined heads and keeps separate fabric hits across LODs", async () => {
  for (const recipe of [
    { headwear: "beanie", hair: "long", faceWidth: 0 },
    { headwear: "fedora", hair: "bald", faceWidth: 1 },
    { headwear: "cap", hair: "curly", faceWidth: 1 },
    { headwear: "bucket", hair: "bun", faceWidth: 0 },
  ]) {
    const p = parameters({
      ...recipe,
      hairVolume: 1,
      brimWidth: 1,
      headwearColor: 0xff0000,
      bandColor: 0x00ff00,
    });
    let cost = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await figure({ ...p, lod });
      const shapes = extents(model);
      const cloth = model.meshes.filter(
        (mesh) =>
          mesh.material === "characters:finish.headwear" ||
          mesh.material === "characters:finish.hatBand",
      );
      expect(cloth.map((mesh) => mesh.color)).toEqual([
        [1, 0, 0],
        [0, 1, 0],
      ]);
      // The hat encloses the vault while the gathered hair remains below
      // it, including a bun that would protrude through the top if left high.
      expect(shapes.get("hat.crown")?.top).toBeGreaterThan(p.height);
      expect(shapes.has("hair")).toBe(p.hair !== "bald");
      for (const [id, shape] of shapes) {
        if (id.startsWith("hair")) expect(shape.top).toBeLessThan(p.height - 0.1 * headHeight(p));
      }
      expect(shapes.has("hat.band")).toBe(true);
      expect(shapes.has("hat.button")).toBe(p.headwear === "cap" && lod !== "far");
      expect(shapes.has("hat.brim")).toBe(p.headwear !== "beanie");
      if (p.headwear !== "beanie")
        expect(shapes.get("hat.brim")?.front).toBeGreaterThan(
          shapes.get("hat.crown")?.front ?? Infinity,
        );
      const triangles = cloth.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(triangles).toBeLessThan(cost);
      cost = triangles;
    }
  }
}, 30000);

it("extends the bill without stretching the shell or leaving invisible hat surfaces", async () => {
  const narrow = extents(await figure({ headwear: "cap", brimWidth: 0 }));
  const wide = extents(await figure({ headwear: "cap", brimWidth: 1 }));
  expect(narrow.get("hat.crown")).toEqual(wide.get("hat.crown"));
  expect(wide.get("hat.brim")?.front).toBeGreaterThan(narrow.get("hat.brim")?.front ?? Infinity);
  expect(
    Array.from(extents(await figure({ headwear: "none" })).keys()).some((id) =>
      id.startsWith("hat."),
    ),
  ).toBe(false);
  expect(() => parameters({ headwear: "unknown" })).toThrow();
  expect(() => parameters({ brimWidth: -1 })).toThrow();
}, 10000);
