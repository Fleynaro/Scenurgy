import { describe, expect, it } from "vitest";
import { deepStrictEqual, notDeepStrictEqual } from "node:assert/strict";
import {
  growth,
  growthPresets,
  projectTreeSeason,
  treeModel,
  treePortrait,
  treeSeason,
  woodlandTreeModels,
} from "@scenurgy/nature-pack/trees";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

const oak = growth({ needle: 0, pinnate: 0, seed: 67847 });
const spruce = growthPresets.find((p) => p.name === "Norway spruce")?.values;
if (!spruce) throw Error("Missing reference evergreen");

function mesh(model: ReturnType<typeof treeModel>) {
  const m = model.meshes[0];
  if (!m) throw Error("Season must not remove the tree");
  return m;
}

const leaf = (m: GalleryMesh) =>
  m.surfaces?.filter((s) => s.part.endsWith("-fan")).map((s) => s.part) ?? [];
function woody(m: GalleryMesh) {
  return m.surfaces
    ?.filter((s) => !s.part.endsWith("-fan"))
    .map(({ part, firstIndex, indexCount }) => [
      part,
      [...m.indices.subarray(firstIndex, firstIndex + indexCount)].map((index) =>
        [...m.positions.subarray(index * 3, index * 3 + 3)],
      ),
    ]);
}

describe("Temperate seasons project the same specimen", () => {
  it("leaves the old stock and silhouette exactly unchanged with no effect", () => {
    const base = treeModel(oak, 4);
    expect(projectTreeSeason(base, oak)).toBe(base);
    expect(projectTreeSeason(base, oak, { winter: 0, snow: 0 })).toBe(base);
    expect(treeSeason({ winter: 0, snow: 0 })).toBeUndefined();
    expect(treeSeason({ winter: 0.97, snow: 0.48 })).toEqual({ winter: 1, snow: 0.5 });
    expect(() => treeSeason({ winter: 1.01 })).toThrow();
    expect(() => treeSeason({ snow: NaN })).toThrow();
    expect(treeModel(oak, 4, 512, undefined, { snow: 1 })).toEqual(base);
    expect(treePortrait(oak, false, { winter: 0, snow: 0 })).toEqual(treePortrait(oak, false));
    expect(treePortrait(oak, false, { snow: 1 })).toEqual(treePortrait(oak, false));
  }, 20_000); // Cold combined runs build the complete summer geometry and atlas before comparing.

  it("drops occupied leaf surfaces monotonically, with actual stock wood untouched", () => {
    for (const level of [2, 3, 4] as const) {
      const base = treeModel(oak, level, 256);
      let last = new Set(leaf(mesh(base)));
      expect(last.size).toBeGreaterThan(3);
      for (const winter of [0.25, 0.5, 0.75, 1]) {
        const m = mesh(projectTreeSeason(base, oak, { winter, snow: 0 }));
        const remaining = leaf(m);
        expect(remaining.every((id) => last.has(id))).toBe(true);
        expect(m.surfaceMap?.rgba).toBe(mesh(base).surfaceMap?.rgba);
        expect(new Set(m.indices).size).toBe(m.positions.length / 3);
        expect(m.surfaceMap?.uv.length).toBe((m.positions.length * 2) / 3);
        if (winter === 1) {
          expect(remaining).toHaveLength(0);
          expect(woody(m)).toEqual(woody(mesh(base)));
          expect(m.indices.length).toBeLessThan(mesh(base).indices.length);
        }
        last = new Set(remaining);
      }
    }
  });

  it("accumulates snow diffusely on existing evergreen sprays without felling them", () => {
    const base = treeModel(spruce, 4, 256);
    expect(projectTreeSeason(base, spruce, { winter: 1, snow: 0 })).toBe(base);
    const origin = mesh(base);
    const snow = mesh(projectTreeSeason(base, spruce, { winter: 1, snow: 1 }));
    expect(snow.positions).toBe(origin.positions);
    expect(snow.indices).toBe(origin.indices);
    expect(snow.normals).toBe(origin.normals);
    expect(snow.surfaceMap).toBe(origin.surfaceMap);
    expect(snow.surfaces).toBe(origin.surfaces);
    expect(leaf(snow).length).toBeGreaterThan(3);
    expect(snow.colors).not.toEqual(origin.colors);
    const leaves = new Set(
      snow.surfaces
        ?.filter((s) => s.part.endsWith("-fan"))
        .flatMap(({ firstIndex, indexCount }) => [...snow.indices.subarray(firstIndex, firstIndex + indexCount)]),
    );
    const original = origin.colors;
    const covered = snow.colors;
    if (!original || !covered) throw Error("No real vertex palette");
    let dusted = 0,
      green = 0;
    for (let v = 0; v < snow.positions.length / 3; v++) {
      const i = v * 4;
      const same = original[i] === covered[i] && original[i + 1] === covered[i + 1] && original[i + 2] === covered[i + 2];
      if (!leaves.has(v)) expect(same).toBe(true);
      else if (same) green++;
      else dusted++;
    }
    expect(green).toBeGreaterThan(0);
    expect(dusted).toBeGreaterThan(0);
  });

  it("keeps summer clearance while making a restrained, woody winter skyline", () => {
    const baseline = treePortrait(oak, true);
    const bare = treePortrait(oak, true, { winter: 1, snow: 1 });
    expect([bare.width, bare.depth]).toEqual([baseline.width, baseline.depth]);
    expect(bare.positions.length / 3).toBeLessThanOrEqual(20);
    expect(bare.indices.length / 3).toBeLessThanOrEqual(15);
    expect(bare.indices.length).toBeGreaterThan(18);
    // The Far bole is a chord. Prove each taper sleeve actually starts
    // there; a nearby point on the finer native axis may float beside it.
    const centre = (first: number, axis: number) =>
      (Number(bare.positions[(first + 0) * 3 + axis]) +
        Number(bare.positions[(first + 1) * 3 + axis]) +
        Number(bare.positions[(first + 2) * 3 + axis])) / 3;
    for (let first = 9; first < bare.positions.length / 3; first += 4) {
      const progress = (centre(first, 1) - centre(0, 1)) / (centre(4, 1) - centre(0, 1));
      expect(progress).toBeGreaterThan(0);
      expect(progress).toBeLessThan(1);
      for (const axis of [0, 2])
        expect(centre(first, axis)).toBeCloseTo(
          centre(0, axis) * (1 - progress) + centre(4, axis) * progress,
          5,
        );
    }
    for (const p of growthPresets.map((preset) => preset.values)) {
      const summer = treePortrait(p, true);
      for (const winter of [0.25, 0.75, 1]) {
        const season = treePortrait(p, true, { winter, snow: 1 });
        expect(season.width).toBe(summer.width);
        expect(season.depth).toBe(summer.depth);
        expect(season.positions.length / 3).toBeLessThanOrEqual(33);
        for (let i = 0; i !== season.positions.length; i += 3) {
          expect(Math.abs(Number(season.positions[i]))).toBeLessThanOrEqual(summer.width + 1e-5);
          expect(Math.abs(Number(season.positions[i + 2]))).toBeLessThanOrEqual(summer.depth + 1e-5);
        }
      }
    }
    const green = treePortrait(spruce, false);
    const snow = treePortrait(spruce, false, { winter: 1, snow: 1 });
    expect(snow.positions).toEqual(green.positions);
    expect(snow.indices).toEqual(green.indices);
    expect(snow.colors).not.toEqual(green.colors);
  });
});

describe("Resolver-local woodland atlas ownership", () => {
  it("preserves native tier bytes after a caller transfers or edits the previous image", () => {
    const build = woodlandTreeModels();
    /** @param model - One generated native tree.
     * @returns Its owned and fully transferable RGBA allocation. */
    function rgba(model: ReturnType<typeof treeModel>): Uint8Array {
      const data = mesh(model).surfaceMap?.rgba;
      if (!data) throw Error("Missing woodland image");
      return data;
    }
    for (const level of [2, 3, 4] as const) {
      const baseline = treeModel(oak, level, 256);
      const built = build(oak, level);
      deepStrictEqual(built, baseline);
      const original = rgba(built);
      const store = original.buffer;
      if (!(store instanceof ArrayBuffer)) throw Error("Atlas is not transferable");
      const received = structuredClone(built, { transfer: [store] });
      expect(store.byteLength).toBe(0);
      deepStrictEqual(received, baseline);
      const next = build(oak, level);
      deepStrictEqual(next, baseline);
      expect(rgba(next).buffer).not.toBe(rgba(received).buffer);
      rgba(next)[0] = 0;
      deepStrictEqual(build(oak, level), baseline);
    }
    // Same growth seed and geometric dimensions, but a different
    // authored bark control must have its own raster.
    const different = growth({ ...oak, barkGrain: 0 });
    const negative = treeModel(different, 4, 256);
    const decay = treeModel(oak, 4, 256);
    deepStrictEqual(mesh(negative).positions, mesh(decay).positions);
    notDeepStrictEqual(rgba(negative), rgba(decay));
    deepStrictEqual(build(different, 4), negative);
  });
});
