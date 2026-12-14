import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { createThumbnail } from "../../../apps/client/gallery/rendering/thumbnail";

const gallery = vehicles.find((builder) => builder.id === "modular-truck");
if (!gallery) throw new Error("Missing truck catalog entry");

/** @param model - Real gallery buffers. @returns A colour-independent occupancy
 * digest at card resolution. Force even the glazing opaque and reject the
 * soft shadow (alpha <= 48). Paint changes cannot produce new silhouettes. */
function silhouette(model: GalleryModel) {
  const render = createThumbnail({
    meshes: model.meshes.map((mesh) => ({ ...mesh, opacity: 1 })),
  });
  const pixels = render(0, 192, 112);
  const mask = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = (pixels[4 * i + 3] ?? 0) > 128 ? 1 : 0;
  expect(mask.includes(1)).toBe(true);
  return createHash("sha256").update(mask).digest("hex");
}

it("builds every freight silhouette with stable construction and progressively smaller buffers", async () => {
  const profiles = new Map<string, string>();
  expect(gallery.presets).toHaveLength(48);
  expect(gallery.presetSheet?.columns).toBe(6);
  const keys = gallery.fields.map((field) => field.key).sort();
  for (const { name, values } of gallery.presets) {
    expect(Object.keys(values).sort()).toEqual(keys);
    let lastFaces = Infinity,
      lastBytes = Infinity;
    let previous: GalleryModel["facts"];
    // Build one representation at a time so the matrix does not retain a fleet in memory.
    for (const lod of ["near", "mid", "far"]) {
      const model = await gallery.build({ ...values, lod });
      expect(model.facts?.Provider).toBe("trucks:modularTruck");
      if (lod === "near") {
        const mask = silhouette(model);
        expect(profiles.get(mask), name).toBeUndefined();
        profiles.set(mask, name);
      }
      if (previous)
        for (const key of ["Parts", "Supports", "Attachments", "Colliders"])
          expect(model.facts?.[key], name).toBe(previous[key]);
      previous = model.facts;
      let faces = 0,
        bytes = 0;
      const owners = new Set<string>();
      for (const mesh of model.meshes) {
        faces += mesh.indices.length / 3;
        bytes +=
          mesh.positions.byteLength + mesh.indices.byteLength + (mesh.normals?.byteLength ?? 0);
        if (mesh.surfaces) {
          let cursor = 0;
          for (const range of mesh.surfaces) {
            if (range.firstIndex !== cursor || !range.slot || !range.part)
              throw new Error(name + " contains an unowned triangle range");
            owners.add(range.part);
            cursor += range.indexCount;
          }
          expect(cursor).toBe(mesh.indices.length);
        } else owners.add(mesh.part);
      }
      expect(owners.size).toBeGreaterThan(model.meshes.length);
      expect(faces, name).toBeLessThan(lastFaces);
      expect(bytes, name).toBeLessThan(lastBytes);
      lastFaces = faces;
      lastBytes = bytes;
    }
  }
  expect(profiles.size).toBe(48);
}, 240_000);

it("fits a very low mixer and removes the upper deck without dropping the lower ramps", async () => {
  const p = gallery.presets[0]?.values;
  if (!p) throw new Error("Missing truck controls");
  for (const lod of ["near", "mid", "far"]) {
    const model = await gallery.build({
      ...p,
      lod,
      bodyKind: "mixer",
      mixerAngle: 20,
      mixerThroat: 65,
      bodyHeight: 0.9,
      bodyLength: 10,
      trailerCount: 1,
      trailerBody: "carrier",
      trailerLength: 3,
      carrierUpper: false,
      trailerCargo: "cars",
    });
    const names = model.meshes.flatMap(
      (mesh) => mesh.surfaces?.map((range) => range.part) ?? [mesh.part],
    );
    expect(names).toContain("truck.body.drum");
    expect(names).toContain("trailer1.body.tier0.left");
    expect(names.some((id) => /\.tier1|\.leftPost/u.test(id))).toBe(false);
  }
}, 30_000);
