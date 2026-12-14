import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { worldsGallery } from "@scenurgy/cosmos-pack/worlds";
import gallery from "@scenurgy/cosmos-pack/gallery";
import type {
  GalleryBuilder,
  GalleryModel,
  GallerySurfaceMap,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { discover, measure, readSettings } from "../../../apps/client/gallery/catalog";

type TextureTier = "eco" | "standard" | "hd" | "ultra";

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

/** @param card - Installed Cosmos builder. @returns Whether it offers the
 * optional standalone source map path instead of a separate recipe control. */
function hasInspection(card: GalleryBuilder): card is GalleryBuilder & {
  readonly inspectionMapsLod: "near";
  buildInspection(
    values: GalleryValues,
    quality: TextureTier,
  ): GalleryModel | Promise<GalleryModel>;
} {
  return (
    "inspectionMapsLod" in card &&
    card.inspectionMapsLod === "near" &&
    "buildInspection" in card &&
    typeof card.buildInspection === "function"
  );
}

/** @param model - Preview output. @returns Actual transferred maps in draw order. */
function mapsOf(model: GalleryModel): GallerySurfaceMap[] {
  return model.meshes.flatMap((mesh) => (mesh.surfaceMap ? [mesh.surfaceMap] : []));
}

/** @param map - High-detail chart. @param lower - Same surface at half width.
 * @returns Number of deterministic probes not copied from the lower chart.
 * Count real RGB changes, not dimensions, transparent alpha or array identity. */
function novelTexels(map: GallerySurfaceMap, lower: GallerySurfaceMap): number {
  let different = 0;
  for (let i = 7; i < 1024; i++) {
    const x = (i * 23771) % map.width,
      y = (i * 37871) % map.height,
      sample = (y * map.width + x) * 4,
      parent = ((y >> 1) * lower.width + (x >> 1)) * 4;
    if (
      map.rgba[sample] !== lower.rgba[parent] ||
      map.rgba[sample + 1] !== lower.rgba[parent + 1] ||
      map.rgba[sample + 2] !== lower.rgba[parent + 2]
    )
      different++;
  }
  return different;
}

describe("standalone primary map sampling", () => {
  it("retires the duplicate setting while preserving every ordinary field from imported files", async () => {
    const { catalog } = await discover({
      "/asset-packs/cosmos/gallery.ts": () => import("@scenurgy/cosmos-pack/gallery"),
    });
    expect(catalog.warnings).toEqual([]);
    expect(gallery.filter(hasInspection).map((card) => card.id)).toEqual(["planet", "small-body"]);
    for (const source of worldsGallery) {
      const item = catalog.items.find((card) => card.key === "cosmos/" + source.id);
      const example = source.presets[0]?.values;
      if (!item || !example) throw Error(source.id);
      expect(item.fields).toEqual(source.fields);
      expect(item.presets).toEqual(source.presets);
      const settings = { version: 1, builder: item.key };
      const previous = { ...example, seed: 19021, longitude: 84 };
      expect(readSettings(item, { ...settings, values: previous })).toEqual(previous);
      for (const closeMaps of [false, true])
        expect(
          readSettings(item, {
            ...settings,
            values: { ...previous, closeMaps },
          }),
        ).toEqual(previous);
      expect(() =>
        readSettings(item, {
          ...settings,
          values: { ...previous, closeMaps: 17 },
        }),
      ).toThrow();
      expect(() => source.build({ ...previous, closeMaps: true })).toThrow(
        "Cosmos: incomplete or unknown controls",
      );
    }
  });

  for (const id of ["planet", "small-body"] as const) {
    /** @returns The actual installed card, not the standalone class instance. */
    function installed() {
      const card = gallery.find((entry) => entry.id === id);
      const values = card?.presets[0]?.values;
      if (!card || !values || !hasInspection(card)) throw Error("Missing inspection for " + id);
      return { card, values };
    }

    it("only changes " + id + " sampling at near LOD", async () => {
      const { card, values } = installed();
      for (const lod of ["mid", "far"]) {
        const normal = await card.build({ ...values, lod });
        const ultra = await card.buildInspection({ ...values, lod }, "ultra");
        expect(mapsOf(ultra)).toHaveLength(0);
        expect(meshDigest(ultra)).toBe(meshDigest(normal));
        expect(ultra.facts).toEqual(normal.facts);
      }
    });

    it(
      "resamples " + id + " at four native map sizes without replacing geometry",
      async () => {
        const { card, values } = installed();
        const normal = await card.build(values);
        const digest = meshDigest(normal);
        const normalMaps = mapsOf(normal);
        const baseBytes = measure(normal).bytes;
        expect(normalMaps.map((map) => map.width)).toEqual(id === "planet" ? [1024, 512] : [1024]);
        let previous = normalMaps[0];
        if (!previous) throw Error("Missing standard primary map");
        let cloudDigest: string | undefined;
        for (const [quality, width, cloudWidth] of [
          ["eco", 512, 256],
          ["standard", 1024, 512],
          ["hd", 2048, 1024],
          ["ultra", 4096, 1024],
        ] as const) {
          const model = await card.buildInspection(values, quality);
          expect(model.facts).toEqual(normal.facts);
          expect(model.stage).toEqual(normal.stage);
          expect(meshDigest(model)).toBe(digest);
          const maps = mapsOf(model);
          const widths = id === "planet" ? [width, cloudWidth] : [width];
          expect(maps.map((map) => map.width)).toEqual(widths);
          expect(maps.every((map) => map.width === 2 * map.height)).toBe(true);
          const texelBytes = widths.reduce<number>((total, w) => total + 2 * w * w, 0);
          expect(maps.reduce((total, map) => total + map.rgba.buffer.byteLength, 0)).toBe(
            texelBytes,
          );
          if (quality !== "ultra")
            expect(measure(model).bytes).toBe(
              baseBytes -
                normalMaps.reduce((sum, map) => sum + map.rgba.byteLength, 0) +
                texelBytes,
            );
          if (quality === "standard")
            expect(maps.map((map) => createHash("sha256").update(map.rgba).digest("hex"))).toEqual(
              normalMaps.map((map) => createHash("sha256").update(map.rgba).digest("hex")),
            );
          const primary = maps[0];
          if (!primary) throw Error("Missing inspection primary map");
          if (quality === "hd" || quality === "ultra")
            expect(novelTexels(primary, previous)).toBeGreaterThan(70);
          previous = primary;

          const cloud = maps[1];
          if (cloud && quality === "hd")
            cloudDigest = createHash("sha256").update(cloud.rgba).digest("hex");
          if (cloud && quality === "ultra")
            expect(createHash("sha256").update(cloud.rgba).digest("hex")).toBe(cloudDigest);
        }
      },
      // Ultra intentionally samples eight million source texels in the worker.
      // Keep this stress case separate from the cheaper lower-LOD and import checks.
      90_000,
    );
  }
});
