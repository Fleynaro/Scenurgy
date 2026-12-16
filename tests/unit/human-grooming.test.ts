import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import { headHeight, parameters } from "@scenurgy/characters-deprecated-pack/parameters";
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

it("weaves three addressable braids and tucks the front fringe beneath a cap", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const plait = extents(
      await figure({
        lod,
        hair: "braid",
        hairLength: 1,
        hairWave: 1,
        faceDepth: 1,
        headwear: "fedora",
      }),
    );
    for (const id of ["left", "centre", "right"]) {
      expect(plait.get("hair.braid." + id)?.top).toBeLessThan(
        plait.get("hat.band")?.top ?? -Infinity,
      );
    }
    const fringe = extents(await figure({ lod, hair: "fringe", hairLength: 0, hairPart: 1 }));
    expect(fringe.has("hair.fringe")).toBe(true);
    const covered = extents(await figure({ lod, hair: "fringe", headwear: "cap" }));
    expect(covered.has("hair.fringe")).toBe(false);
  }
}, 20000);

it("builds distinguishable scalp silhouettes from the same skull and swatch", async () => {
  const peaks = new Set<number>();
  for (const hair of ["fade", "quiff", "undercut", "waves"]) {
    const shapes = extents(
      await figure({ hair, hairPart: 0.09, hairVolume: 0.93, hairLength: 0.85, hairWave: 1 }),
    );
    if (hair === "waves") {
      expect(shapes.has("hair.left") && shapes.has("hair.right")).toBe(true);
    } else {
      const top = shapes.get("hair")?.top;
      if (top === undefined) throw Error("Missing scalp");
      peaks.add(top);
    }
  }
  expect(peaks.size).toBe(3);
}, 10000);

it("keeps the independent upper lip and jaw visible only when selected", async () => {
  const cases = [
    ["none", "pencil", false, true],
    ["full", "none", true, false],
    ["chinstrap", "auto", true, false],
    ["goatee", "auto", true, true],
    ["moustache", "auto", false, true],
    ["boxed", "horseshoe", true, true],
    ["pointed", "walrus", true, true],
    ["none", "none", false, false],
  ] as const;
  for (const [beard, moustache, chin, lip] of cases) {
    const model = await figure({
      beard,
      moustache,
      hair: "bald",
      mouthWidth: 1,
      mouthHeight: 0,
      beardLength: 1,
    });
    const shapes = extents(model);
    expect(shapes.has("beard")).toBe(chin);
    expect(shapes.has("moustache")).toBe(lip);
  }
  expect(() => parameters({ moustache: "unknown" })).toThrow();
}, 15000);

it("preserves a separately pigmented handlebar and its animation on a stubbled jaw", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const figureWithHair = await figure({
      lod,
      hair: "bald",
      beard: "stubble",
      moustache: "handlebar",
      mouthWidth: 0,
    });
    const jaw = figureWithHair.meshes.find((x) => x.part === "beard");
    const lip = figureWithHair.meshes.find((x) => x.part === "moustache");
    expect(jaw?.material).toBe("characters:finish.stubble");
    expect(lip?.material).toBe("characters:finish.hair");
    expect(jaw?.skin?.morphs.some((x) => x.channel === "jawOpen")).toBe(true);
    expect(lip?.skin?.morphs.some((x) => x.channel === "mouthSmileRight")).toBe(true);
  }
}, 10000);
