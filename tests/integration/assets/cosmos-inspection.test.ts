import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { worldsGallery } from "@scenurgy/cosmos-pack/worlds";
import gallery from "@scenurgy/cosmos-pack/gallery";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { discover, measure, readSettings } from "../../../apps/client/gallery/catalog";

/** @param model - A production projection.
 * @returns Digest of buffers that must be bit-identical across sampling tiers.
 * Include the UV seam copies, atmosphere, semantic labels and index ordering,
 * not the very texels that must change. */
function meshDigest(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const mesh of model.meshes) {
    hash.update(JSON.stringify([mesh.part, mesh.material, mesh.surfaces]));
    for (const view of [
      mesh.positions,
      mesh.indices,
      mesh.normals,
      mesh.colors,
      mesh.surfaceMap?.uv,
    ])
      if (view) hash.update(view);
  }
  return hash.digest("hex");
}

describe("standalone primary map sampling", () => {
  it("migrates only inspector settings, not the installed system and world recipes", async () => {
    const { catalog } = await discover({
      "/asset-packs/cosmos/gallery.ts": () => import("@scenurgy/cosmos-pack/gallery"),
    });
    expect(catalog.warnings).toEqual([]);
    const system = gallery.find((c) => c.id === "space-system");
    expect(system?.fields.some((f) => f.key === "closeMaps")).toBe(false);
    for (const source of worldsGallery) {
      const item = catalog.items.find((c) => c.key === "cosmos/" + source.id);
      const previous = source.presets[0]?.values;
      if (!item || !previous) throw Error(source.id);
      const current = readSettings(item, { version: 1, builder: item.key, values: previous });
      expect(current).toEqual({ ...previous, closeMaps: false });
      expect(source.fields.some((f) => f.key === "closeMaps")).toBe(false);
      expect(() =>
        readSettings(item, {
          version: 1,
          builder: item.key,
          values: { ...previous, closeMaps: 17 },
        }),
      ).toThrow();
    }
  });
  for (const [id, widths] of [
    ["planet", [2048, 1024]],
    ["small-body", [2048]],
  ] as const) {
    it(
      "samples " +
        id +
        " at fixed cost without adding triangles, changing UVs or affecting lower LOD",
      async () => {
        const card = gallery.find((c) => c.id === id);
        const example = card?.presets[0]?.values;
        if (!card || !example) throw Error(id);
        const normal = await card.build(example);
        const close = await card.build({ ...example, closeMaps: true });
        const maps = close.meshes.flatMap((m) => (m.surfaceMap ? [m.surfaceMap] : []));
        expect(maps.map((m) => m.width)).toEqual(widths);
        expect(maps.every((m) => m.width === 2 * m.height)).toBe(true);
        expect(measure(close).bytes - measure(normal).bytes).toBe(
          widths.reduce<number>((sum, width) => sum + width * width * 1.5, 0),
        );
        expect(meshDigest(normal)).toBe(meshDigest(close));
        expect(close.facts).toEqual(normal.facts);
        for (const lod of ["mid", "far"]) {
          const sparse = await card.build({ ...example, lod, closeMaps: true });
          expect(sparse.meshes.every((m) => !m.surfaceMap)).toBe(true);
        }
        expect(() => card.build({ ...example, closeMaps: "large" })).toThrow("invalid closeMaps");
      },
      30_000,
    );
  }
});
