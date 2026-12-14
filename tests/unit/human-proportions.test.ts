import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { studioStock } from "@scenurgy/characters-pack/studio-authoring";
import gallery from "@scenurgy/characters-pack/gallery";

/** @param model - Real gallery build. @param part - Construction owner.
 * @returns Referenced triangles of this owner, even when the GPU draw
 * includes neighbours with the same finish. Missing coverage is a fault. */
function surface(model: GalleryModel, part: string) {
  for (const mesh of model.meshes) {
    if (!mesh.surfaces && mesh.part === part) return mesh;
    const range = mesh.surfaces?.find((item) => item.part === part);
    if (range)
      return {
        ...mesh,
        indices: mesh.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
      };
  }
  throw Error("Missing human surface " + part);
}

/** @param model - Validated garment and rig. @param part - Named skin or cloth.
 * @param y - Horizontal cut in asset metres. @returns Transverse extrema.
 * Intersect actual triangle edges with the plane. A whole-arm bounding box
 * would also measure the slope of the bone and hide a swollen elbow. */
function cut(model: GalleryModel, part: string, y: number) {
  const { positions, indices } = surface(model, part);
  const xs: number[] = [];
  for (let i = 0; i < indices.length; i++) {
    const a = 3 * (indices[i] ?? NaN);
    const b = 3 * (indices[i % 3 === 2 ? i - 2 : i + 1] ?? NaN);
    const ay = positions[a + 1] ?? NaN,
      by = positions[b + 1] ?? NaN;
    if (ay > y === by > y) continue;
    const t = (y - ay) / (by - ay);
    xs.push((1 - t) * (positions[a] ?? NaN) + t * (positions[b] ?? NaN));
  }
  if (!xs.length) throw Error("Plane missed " + part);
  const min = Math.min(...xs),
    max = Math.max(...xs);
  return { min, max, width: max - min };
}

/** @param model - Complete model. @param id - Stable anatomical joint.
 * @returns Its absolute position, independent of garment or mesh order. */
function joint(model: GalleryModel, id: string) {
  const bone = model.rig?.joints.find((item) => item.id === id);
  if (!bone) throw Error("Missing bone " + id);
  return bone.at;
}

/** @param sex - One Studio authoring endpoint.
 * @param forearm - Measure 23% below the elbow instead of 68% below the shoulder.
 * @returns Transverse span in mm, independent of the generated section table.
 * The source's relaxed A pose makes a horizontal slice too broad. Each plane
 * passes through the local contour centre, normal to the line through the
 * neighbouring contour centres at ±16 mm. Use the outward side of the gap
 * between the arm and rib cage; the same plane also cuts through the chest. */
function sourceWidth(sex: "male" | "female", forearm: boolean) {
  const { positions: p, indices: f } = studioStock(sex);
  const male = sex === "male";
  const [x, y, z, nx, nz] = forearm
    ? male
      ? ([330.35, 1075.61, 11.52, -0.367, -0.203] as const)
      : ([283.42, 1075.61, -20.07, -0.509, -0.281] as const)
    : male
      ? ([267.14, 1208.64, -7.96, -0.444, -0.097] as const)
      : ([228.25, 1208.64, -29.22, -0.304, 0.084] as const);
  const mm = (i: number) => 1000 * (p[i] ?? NaN);
  const signed = (i: number) => nx * (mm(i) - x) + mm(i + 1) - y + nz * (mm(i + 2) - z);
  const across: number[] = [];
  for (const [j, index] of f.entries()) {
    const a = 3 * index,
      b = 3 * (f[j % 3 === 2 ? j - 2 : j + 1] ?? NaN);
    const l = signed(a),
      h = signed(b);
    if (l > 0 === h > 0) continue;
    const t = l / (l - h);
    const u = (1 - t) * mm(a) + t * mm(b),
      v = (1 - t) * mm(a + 1) + t * mm(b + 1);
    if (u > (male ? 199 : 168) + 0.3 * (1220 - v)) across.push((u - nx * v) / Math.hypot(1, nx));
  }
  if (!across.length) throw Error("Source cut missed the arm");
  return Math.max(...across) - Math.min(...across);
}

it("preserves the oblique Studio arm measurements when lowering both arms, including blended builds", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human card");
  const references = [false, true].map(
    (fore) => [sourceWidth("male", fore), sourceWidth("female", fore)] as const,
  );
  for (const femininity of [0, 0.5, 1]) {
    const model = await card.build({
      height: 1.76,
      femininity,
      lod: "near",
      top: "tank",
      bottom: "shorts",
    });
    for (const side of ["left", "right"]) {
      const shoulder = joint(model, side + "UpperArm")[1],
        elbow = joint(model, side + "Forearm")[1],
        wrist = joint(model, side + "Hand")[1];
      for (const [k, [male, female]] of references.entries()) {
        const y = k === 0 ? 0.32 * shoulder + 0.68 * elbow : 0.77 * elbow + 0.23 * wrist;
        const actual = cut(model, side + (k === 0 ? "UpperArm" : "Forearm"), y).width * 1000;
        // A few mm remain for soft tissue against the ribs, extensor
        // relief and the inclination of the fitted, nearly vertical arm.
        expect(Math.abs(actual - ((1 - femininity) * male + femininity * female))).toBeLessThan(5);
      }
    }
  }
}, 15000);

it("does not pinch a lined sleeve thinner than the arm at the ribs or the deltoid", async () => {
  const card = gallery[0],
    preset = card?.presets.find((item) => item.name === "Leon");
  if (!card || !preset) throw Error("Missing suit reference");
  for (const lod of ["near", "mid", "far"]) {
    const body = await card.build({ ...preset.values, top: "none", lod });
    const suit = await card.build({ ...preset.values, top: "suit", lod });
    expect(suit.rig?.joints).toEqual(body.rig?.joints);
    for (const side of ["left", "right"]) {
      const shoulder = joint(body, side + "UpperArm")[1],
        elbow = joint(body, side + "Forearm")[1];
      for (const t of [0.44, 0.52, 0.68]) {
        const y = (1 - t) * shoulder + t * elbow;
        const bare = cut(body, side + "UpperArm", y),
          sleeve = cut(suit, side + "Sleeve", y),
          jacket = cut(suit, "top", y);
        expect(sleeve.width).toBeGreaterThan(bare.width);
        expect(side === "left" ? sleeve.min - jacket.max : jacket.min - sleeve.max).toBeGreaterThan(
          0,
        );
      }
    }
  }
}, 15000);

it("scales the forearm to the build and keeps relaxed wrists near the hips", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human card");
  // Independently chosen frames, including the narrow shoulder / broad
  // pelvis combination. All measurements below are normalized by stature.
  for (const shape of [
    { height: 1.48, femininity: 1, muscle: 0.16, fat: 0.21, hipWidth: 0.85, shoulderWidth: 0.13 },
    { height: 2.04, femininity: 0.1, muscle: 0.86, fat: 0.19 },
    { height: 1.71, femininity: 0.44, muscle: 0.24, fat: 0.82 },
  ]) {
    const model = await card.build({ ...shape, top: "tank", bottom: "shorts", lod: "near" });
    const shoulder = joint(model, "leftUpperArm");
    const elbow = joint(model, "leftForearm");
    const wrist = joint(model, "leftHand");
    // Slice the belly of each muscle, then the radial narrowing above
    // the palm. The relaxed hand stays within 16% of stature laterally.
    const upper = cut(model, "leftUpperArm", 0.32 * shoulder[1] + 0.68 * elbow[1]);
    const fore = cut(model, "leftForearm", 0.75 * elbow[1] + 0.25 * wrist[1]);
    const distal = cut(model, "leftForearm", 0.09 * elbow[1] + 0.91 * wrist[1]);
    expect(wrist[0] / shape.height).toBeLessThan(0.16);
    expect(upper.width / shape.height).toBeLessThan(0.059);
    expect(fore.width / shape.height).toBeLessThan(0.051);
    expect(fore.width / upper.width).toBeLessThan(1.07);
    expect(distal.width / fore.width).toBeLessThan(0.77);
    expect(distal.width / shape.height).toBeGreaterThan(0.016);
    expect(fore.min).toBeGreaterThan(cut(model, "abdomen", 0.75 * elbow[1] + 0.25 * wrist[1]).max);
  }
}, 15000);

/** @param model - A fingerless build. @param id - Material interval.
 * @returns Exact bind positions with their influence tuples. A coincident
 * vertex alone would still allow the joint to open a crack in a fist. */
function seam(model: GalleryModel, id: string) {
  const { positions, indices, skin } = surface(model, id);
  if (!skin) throw Error("Missing hand influences");
  return new Set(
    Array.from(new Set(indices), (i) =>
      [
        positions.subarray(3 * i, 3 * i + 3),
        skin.indices.subarray(4 * i, 4 * i + 4),
        skin.weights.subarray(4 * i, 4 * i + 4),
      ].join("|"),
    ),
  );
}

it("retains the hand rig and joins each exposed fingertip to its own glove finger at every LOD", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human card");
  const body = { height: 1.92, handSize: 0.12, armLength: 0.8, fit: 0.93 };
  const bare = await card.build({ ...body, top: "tee", lod: "near" });
  const full = await card.build({ ...body, top: "suit", gloves: "full", lod: "mid" });
  expect(full.rig?.joints).toEqual(bare.rig?.joints);
  expect(() => surface(full, "leftIndex")).toThrow("Missing human surface");
  expect(surface(full, "leftGloveIndex").material).toBe("characters:finish.glove");
  let previous = Infinity;
  for (const lod of ["near", "mid", "far"]) {
    const model = await card.build({ ...body, top: "bomber", gloves: "fingerless", lod });
    expect(model.rig?.joints).toEqual(bare.rig?.joints);
    let triangles = 0;
    for (const side of ["left", "right"]) {
      expect(surface(model, side + "Glove.cuff").material).toBe("characters:finish.gloveTrim");
      for (const name of ["Thumb", "Index", "Middle", "Ring", "Little"]) {
        const leather = side + "Glove" + name;
        const tip = side + name;
        const a = seam(model, leather),
          b = seam(model, tip);
        expect(Array.from(a).filter((v) => b.has(v))).toHaveLength(
          lod === "near" ? 8 : lod === "mid" ? 6 : 4,
        );
        expect(surface(model, tip).material).toBe("characters:finish.skin");
        triangles +=
          (surface(model, leather).indices.length + surface(model, tip).indices.length) / 3;
      }
    }
    expect(triangles).toBeLessThan(previous);
    expect(triangles).toBeLessThanOrEqual(1200);
    previous = triangles;
  }
}, 15000);

it("keeps the knee continuous and restores garment cuffs to each shoe opening", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human card");
  const frame = {
    top: "tee",
    height: 1.49,
    legLength: 0.02,
    thighSize: 0.7,
    calfSize: 0.76,
    footSize: 0.95,
  };
  const shorts = await card.build({ ...frame, bottom: "shorts", shoes: "none", lod: "near" });
  const knee = joint(shorts, "leftShin")[1],
    ankle = joint(shorts, "leftFoot")[1];
  const above = cut(shorts, "leftThigh", knee + 0.005);
  const below = cut(shorts, "leftShin", knee - 0.005);
  expect(Math.abs(above.width - below.width)).toBeLessThan(0.005);
  const calf = cut(shorts, "leftShin", knee * 0.68 + ankle * 0.32);
  expect(calf.width).toBeGreaterThan(below.width);
  expect(calf.min).toBeGreaterThan(0);
  let narrow = Infinity,
    broad = 0;
  for (const bottom of ["jeans", "slacks"]) {
    const model = await card.build({ ...frame, bottom, shoes: "oxfords", lod: "mid" });
    expect(model.rig?.joints).toEqual(shorts.rig?.joints);
    const edge = seam(model, "leftTrouserLeg.hem");
    const shoe = seam(model, "leftFoot.shoe");
    // The full 24-sample ring shares skin weights across the ankle.
    expect(Array.from(edge).filter((v) => shoe.has(v))).toHaveLength(24);
    const ankleWidth = cut(model, "leftTrouserLeg", ankle + (knee - ankle) * 0.14).width;
    if (bottom === "jeans") narrow = ankleWidth;
    else broad = ankleWidth;
  }
  // A pressed leg hangs away from the ankle even on short shins.
  expect(broad).toBeGreaterThan(narrow + 0.01);
}, 15000);

it("keeps long quilted sleeves clear of a broad pelvis at the seat and belt", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human card");
  // A short trunk, extended arms and maximum ease put the forearms
  // alongside the pants. This formerly overlapped the seat in projection
  // by several centimetres. Narrow hands also reduce wrist clearance.
  const pins = {
    height: 1.76,
    top: "bomber",
    bottom: "shorts",
    gloves: "fingerless",
    femininity: 1,
    fat: 1,
    muscle: 1,
    headSize: 0,
    armSize: 0,
    armLength: 1,
    handSize: 0,
    hipWidth: 1,
    chestSize: 1,
    waistWidth: 0,
    legLength: 1,
    thighSize: 0,
    shoulderWidth: 0,
    fit: 1,
  };
  for (const lod of ["near", "mid", "far"]) {
    const model = await card.build({ ...pins, lod });
    // 875 mm is the seat's lower seam on this 1760 mm body. Slice
    // outside the shared boundaries to test the emitted silhouettes.
    for (const y of [0.905, 0.923, 0.944]) {
      const seat = cut(model, "bottom", y);
      expect(cut(model, "leftLowerSleeve", y).min).toBeGreaterThan(seat.max);
      expect(cut(model, "rightLowerSleeve", y).max).toBeLessThan(seat.min);
    }
  }
}, 15000);

it("clears the jacket skirt when a short arm brings the thumb level with it", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human card");
  const model = await card.build({
    lod: "near",
    top: "suit",
    bottom: "slacks",
    gloves: "full",
    fit: 1,
    legLength: 0,
    armLength: 0,
    hipWidth: 1,
    waistWidth: 0,
    handSize: 0,
    shoulderWidth: 0,
    chestSize: 1,
    headSize: 0,
    muscle: 0,
    femininity: 0,
    fat: 0,
  });
  const y = joint(model, "leftThumb3")[1];
  expect(cut(model, "leftGloveThumb", y).min).toBeGreaterThan(cut(model, "top", y).max);
}, 15000);
