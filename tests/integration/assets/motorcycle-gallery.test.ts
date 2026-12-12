import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { createThumbnail } from "../../../apps/client/gallery/rendering/thumbnail";

const gallery = vehicles.find((builder) => builder.id === "motorcycle");
if (!gallery) throw new Error("Missing motorcycle catalog entry");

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

it("builds every motorcycle silhouette with stable construction and progressively smaller buffers", async () => {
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
      expect(model.facts?.Provider).toBe("motorcycles:modularMotorcycle");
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
}, 420_000);

it("admits uncurated motorcycle combinations including steep saddles and the two field extrema", async () => {
  // A previously folded fastback had a very short horizontal run. The tail
  // must grow rather than violating the winding contract of a coarse loft.
  const test = {
    ...gallery.presets[0]?.values,
    tailRise: 0.24,
    tailLength: -0.13,
    tail: "fastback",
    passenger: false,
    seatWidth: 0.47,
    wheelbase: 1.56,
    seed: 34833,
    lod: "far",
  };
  await expect(gallery.build(test)).resolves.toMatchObject({ facts: { LOD: 2, Supports: 2 } });
  // Reproducible but unrelated to the examples: vary hidden as well as
  // visible fields, just like a loaded settings file, one model at a time.
  const levels = ["near", "mid", "far"] as const;
  for (let i = 0; i < 128; i++) {
    let state = i * 104729 + 1793;
    const values: Record<string, string | number | boolean> = {};
    for (const f of gallery.fields) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const k = i === 0 ? 0 : i === 1 ? 1 : state / 2 ** 32;
      if (f.kind === "toggle") values[f.key] = k >= 0.5;
      else if (f.kind === "select") {
        const choice = f.options[Math.round(k * (f.options.length - 1))];
        if (!choice) throw Error("Missing option " + f.key);
        values[f.key] = choice.value;
      } else if (f.kind === "range")
        values[f.key] = Number(
          (f.min + f.step * Math.round((k * (f.max - f.min)) / f.step)).toFixed(6),
        );
      else throw Error("Unexpected field " + f.key);
    }
    const model = await gallery.build({ ...values, lod: levels[i % 3] ?? "near" });
    expect(model.facts?.Supports, "sample " + String(i)).toBe(values.sidecar === "none" ? 2 : 3);
    expect(model.meshes.length).toBeGreaterThan(0);
    expect(model.meshes.length).toBeLessThanOrEqual(25);
  }
}, 180_000);
