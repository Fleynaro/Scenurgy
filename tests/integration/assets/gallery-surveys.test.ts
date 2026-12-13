import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { GalleryBuilder, GalleryModel } from "@scenurgy/asset-sdk";
import nature from "@scenurgy/nature-pack/gallery";
import { pedestrianGallery } from "@scenurgy/routes-pack/pedestrian";
import { measure } from "../../../apps/client/gallery/catalog";
import { admittedStage } from "../../../apps/client/gallery/rendering/quality";

/** @param pack - Native pack, including any common default stage.
 * @param id - Subject to inspect. @returns The first public inspector recipe. */
async function inspect(pack: readonly GalleryBuilder[], id: string) {
  const builder = pack.find((c) => c.id === id);
  const preset = builder?.presets[0];
  if (!builder || !preset) throw Error("Missing Gallery survey: " + id);
  return builder.build(preset.values);
}

/** @param model - Native per-worker projection.
 * @returns Hash of physical UVs and material pixels, independent of the camera. */
function digest(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const mesh of model.meshes) {
    if (!mesh.surfaceMap) continue;
    hash.update(mesh.surfaceMap.uv);
    hash.update(mesh.surfaceMap.rgba);
  }
  return hash.digest("hex");
}

describe("Standalone land surveys", () => {
  it.each([
    ["relief-tile", false],
    ["lake-surface", true],
    ["river-reach", true],
    ["vegetation-scatter", false],
  ] as const)(
    "retains one finite ground and bounded opaque surface charts: %s",
    async (id, water) => {
      const model = await inspect(nature, id);
      const hint = admittedStage(model.stage);
      expect(hint).toMatchObject({ profile: "landscape", floor: "none", sky: "none" });
      const charts = model.meshes.flatMap((m) => (m.surfaceMap ? [m.surfaceMap] : []));
      expect(charts.map((m) => m.width)).toEqual(water ? [256, 128] : [256]);
      const geometry = {
        ...model,
        meshes: model.meshes.map((mesh) => {
          const copy = { ...mesh };
          delete copy.surfaceMap;
          return copy;
        }),
      };
      const extra = charts.reduce((sum, m) => sum + m.uv.byteLength + m.rgba.byteLength, 0);
      expect(measure(model).bytes - measure(geometry).bytes).toBe(extra);
      expect(measure(model).triangles).toBe(measure(geometry).triangles);
      for (const chart of charts) {
        expect(chart.repeatV).toBe(true);
        expect(chart.rgba.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
        expect(new Set(chart.rgba).size).toBeGreaterThan(24);
      }
      const original = digest(model);
      const transferred = structuredClone(model, {
        transfer: charts.flatMap((m) => [m.rgba.buffer, m.uv.buffer]),
      });
      expect(digest(transferred)).toBe(original);
      expect(digest(await inspect(nature, id))).toBe(original);
    },
  );
  it("looks into the actual carved opening; shape remains a voxel inspection", async () => {
    const rock = await inspect(nature, "subtractive-volume");
    const camera = admittedStage(rock.stage)?.camera;
    if (!camera) throw Error("No entrance view");
    expect(camera[2]).toBeGreaterThan(camera[5]);
    expect(rock.meshes[0]?.surfaceMap?.repeatV).toBe(true);
    expect(measure(rock).triangles).toBe(rock.facts?.["Collision triangles"]);
  });
  it("does not draw a false support below an elevated pedestrian flight", async () => {
    const model = await inspect([pedestrianGallery], "pedestrian");
    expect(admittedStage(model.stage)).toMatchObject({ profile: "landscape", floor: "none" });
    expect(measure(model).triangles).toBeGreaterThan(0);
  });
});
