import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import type { GalleryModel } from "@scenurgy/asset-sdk";

/** @param model - SDK-validated gallery output. @returns A set of visible
 * occurrences. A grouped draw retains exact triangle ranges for each one. */
function visible(model: GalleryModel) {
  return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
}

/** @param model - Generated representation. @param part - Requested owner.
 * @returns Referenced positions in metres, excluding nearby ranges that
 * happen to use the same colour. Empty coverage is a test failure. */
function positions(model: GalleryModel, part: string) {
  const points: [number, number, number][] = [];
  for (const m of model.meshes) {
    const ranges = m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];
    for (const r of ranges) {
      if (r.part !== part) continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const k = 3 * (m.indices[i] ?? NaN);
        points.push([m.positions[k] ?? NaN, m.positions[k + 1] ?? NaN, m.positions[k + 2] ?? NaN]);
      }
    }
  }
  expect(points.length, part).toBeGreaterThan(0);
  return points;
}

it("keeps each shoe on its support through last, shaft and detail changes", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human gallery entry");
  const shape = { height: 1.53, footSize: 1, legLength: 0, top: "tee", bottom: "shorts" };
  for (const lod of ["near", "mid", "far"]) {
    const trainer = await card.build({ ...shape, shoes: "highTops", lod });
    const dress = await card.build({ ...shape, shoes: "oxfords", lod });
    expect(trainer.rig?.joints).toEqual(dress.rig?.joints);
    const ids = visible(dress);
    for (const side of ["leftFoot", "rightFoot"]) {
      expect(ids.has(side + ".shoe.welt")).toBe(true);
      expect(ids.has(side + ".shoe.cap")).toBe(lod !== "far");
      expect(ids.has(side + ".shoe.counter")).toBe(lod !== "far");
      expect(visible(trainer).has(side + ".shoe.collar")).toBe(true);
      for (const model of [trainer, dress]) {
        const ankle = model.rig?.joints.find((j) => j.id === side)?.at;
        if (!ankle) throw Error("Missing foot joint");
        const sole = positions(model, side + ".sole");
        expect(sole.every(([, y]) => y >= 0)).toBe(true);
        expect(sole.some(([x, y, z]) => Math.hypot(x - ankle[0], y, z - ankle[2]) < 1e-6)).toBe(
          true,
        );
      }
      // Measure the profile independently of material and recipe IDs.
      const front = (model: GalleryModel) =>
        Math.max(...positions(model, side + ".sole").map((p) => p[2]));
      expect(front(dress) - front(trainer)).toBeGreaterThan(0.01);
    }
  }
}, 20000);

/** @param model - Loaded builder output. @param x - Lateral probe in metres.
 * @param y - Probe height. @returns Owner of the first triangle seen looking
 * down -Z. Solve the projected barycentric system independently of chart
 * coordinates, so a buried shirt, reversed trim or omitted tie cannot pass. */
function frontHit(model: GalleryModel, x: number, y: number) {
  let nearest = -Infinity;
  let owner: string | undefined;
  for (const mesh of model.meshes) {
    const ranges = mesh.surfaces ?? [
      { firstIndex: 0, indexCount: mesh.indices.length, part: mesh.part },
    ];
    const xyz = mesh.positions;
    for (const range of ranges) {
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = 3 * (mesh.indices[i] ?? NaN),
          b = 3 * (mesh.indices[i + 1] ?? NaN),
          c = 3 * (mesh.indices[i + 2] ?? NaN);
        const ax = xyz[a] ?? NaN,
          ay = xyz[a + 1] ?? NaN;
        const bx = (xyz[b] ?? NaN) - ax,
          by = (xyz[b + 1] ?? NaN) - ay;
        const cx = (xyz[c] ?? NaN) - ax,
          cy = (xyz[c + 1] ?? NaN) - ay;
        const det = bx * cy - by * cx;
        if (det <= 0) continue;
        const u = ((x - ax) * cy - (y - ay) * cx) / det;
        const v = ((y - ay) * bx - (x - ax) * by) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z =
          (1 - u - v) * (xyz[a + 2] ?? NaN) + u * (xyz[b + 2] ?? NaN) + v * (xyz[c + 2] ?? NaN);
        if (z > nearest) {
          nearest = z;
          owner = range.part;
        }
      }
    }
  }
  return owner;
}

it("keeps both lapels, inset shirt and necktie optically distinct across representations", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human gallery entry");
  const style = {
    top: "suit",
    bottom: "slacks",
    shoes: "oxfords",
    neckwear: "tie",
    topColor: 0x273a54,
    bottomColor: 0x273a54,
    shirtColor: 0xe5f1fc,
    tieColor: 0x782d39,
  };
  let triangles = Infinity;
  for (const lod of ["near", "mid", "far"]) {
    const model = await card.build({ ...style, lod });
    expect(frontHit(model, 0.001, 1.305)).toBe("top.tie");
    expect(frontHit(model, 0.03, 1.305)).toBe("top.shirt");
    expect(frontHit(model, 0.07, 1.305)).toBe("top.leftLapel");
    expect(frontHit(model, -0.07, 1.305)).toBe("top.rightLapel");
    const ids = visible(model);
    expect(ids.has("top.tie.knot")).toBe(true);
    expect(ids.has("top.button1")).toBe(lod !== "far");
    expect(ids.has("top.leftPocket.flap")).toBe(lod !== "far");
    expect(ids.has("bottom.band")).toBe(false);
    const cost = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
    expect(cost).toBeLessThan(triangles);
    triangles = cost;
  }
}, 20000);

it("recombines cuts independently and omits inactive accessories", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human gallery entry");
  const narrow = await card.build({
    lod: "mid",
    top: "suit",
    bottom: "shorts",
    shoes: "highTops",
    gloves: "fingerless",
    neckwear: "none",
    shoulderWidth: 0,
    chestSize: 1,
    femininity: 1,
  });
  expect(visible(narrow).has("top.shirt.button1")).toBe(true);
  expect(visible(narrow).has("top.tie")).toBe(false);
  const broad = await card.build({
    lod: "near",
    top: "bomber",
    bottom: "slacks",
    shoes: "oxfords",
    gloves: "full",
    neckwear: "tie",
    shoulderWidth: 1,
    waistWidth: 1,
    fit: 1,
  });
  expect(visible(broad).has("top.tie")).toBe(false);
  expect(visible(broad).has("top.leftPocket")).toBe(true);
  expect(frontHit(broad, 0.001, 1.25)).toBe("top.zip");
  const shirt = await card.build({
    lod: "far",
    top: "dressShirt",
    bottom: "jeans",
    neckwear: "tie",
  });
  expect(visible(shirt).has("top.leftLapel")).toBe(false);
  expect(frontHit(shirt, 0.001, 1.05)).toBe("top.tie");
  expect(visible(shirt).has("bottom.band")).toBe(true);
}, 20000);
