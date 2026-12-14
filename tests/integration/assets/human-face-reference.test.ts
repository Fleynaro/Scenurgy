import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/characters-pack/gallery";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { axisHit } from "./starship-probes";
import { characterFixture } from "./character-fixture";
import { charactersManifest, decodeHuman, decodeSpecies } from "@scenurgy/characters-pack";

/** @param model - Public gallery result in metres.
 * @returns Per-owner triangles: the brows, lids and skull may be packed
 * into shared material batches. */
function surfaces(model: GalleryModel) {
  return model.meshes.flatMap((mesh) => {
    const ranges = mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ];
    return ranges.map((range) => ({ part: range.part, appearance: mesh.material, mesh, range }));
  });
}

/** @param parts - Visible draws. @param part - Anatomical owner.
 * @param axis - Asset X or Y. @returns Bounds of referenced vertices only. */
function span(parts: ReturnType<typeof surfaces>, part: string, axis: 0 | 1) {
  let low = Infinity,
    high = -Infinity;
  for (const { mesh, range } of parts) {
    if (range.part !== part) continue;
    for (const i of mesh.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)) {
      const coordinate = mesh.positions[3 * i + axis] ?? NaN;
      low = Math.min(low, coordinate);
      high = Math.max(high, coordinate);
    }
  }
  if (!Number.isFinite(low + high)) throw Error("Missing landmark: " + part);
  return { low, high, midpoint: (high + low) / 2, width: high - low };
}

it("keeps the Archive portrait editable and its landmarks stable across detail levels", async () => {
  const human = gallery.find((card) => card.id === "human");
  const example = human?.presets.find((item) => item.name === "Archive");
  if (!human || !example) throw Error("Missing Archive example");
  const values = checkedGalleryValues(human, example.values);
  for (const card of gallery) {
    for (const preset of card.presets) {
      if (preset !== example) expect(preset.values.browSpan).toBe(0.5);
    }
  }
  for (const lod of ["near", "mid", "far"]) {
    const model = await human.build({ ...values, lod });
    const result = surfaces(model);
    const eye = span(result, "eye.left.pupil", 1).midpoint;
    const separation =
      span(result, "eye.left.pupil", 0).midpoint - span(result, "eye.right.pupil", 0).midpoint;
    const lowerFace = eye - span(result, "head", 1).low;
    const seam = (span(result, "mouth.upper", 1).low + span(result, "mouth.lower", 1).high) / 2;
    // Fractions from a frontal portrait, not absolute pixel dimensions.
    // Leave room for foreshortening and the lip overlap at a closed mouth.
    expect(Math.abs(separation / lowerFace - 0.53)).toBeLessThan(0.035);
    expect(Math.abs((eye - span(result, "nose.left", 1).midpoint) / lowerFace - 0.43)).toBeLessThan(
      0.04,
    );
    expect(Math.abs((eye - seam) / lowerFace - 0.65)).toBeLessThan(0.04);
    expect(model.rig?.channels).toHaveLength(52);
    if (lod === "near") {
      const neutral = surfaces(await human.build({ ...values, browSpan: 0.5 }));
      for (const side of ["left", "right"]) {
        const eye = "eye." + side;
        const brow = eye + ".brow";
        expect(span(result, brow, 0).width).toBeGreaterThan(span(neutral, brow, 0).width + 0.004);
        // A longer brow must not widen the eyes or change the gaze.
        expect(span(result, eye, 0)).toEqual(span(neutral, eye, 0));
        expect(span(result, eye + ".pupil", 1)).toEqual(span(neutral, eye + ".pupil", 1));
      }
      // A low eyebrow may still exist in the mesh but disappear behind
      // the lid return. Probe the middle of both brows from the front.
      for (const part of ["eye.left.brow", "eye.right.brow"]) {
        const x = span(result, part, 0).midpoint;
        const y = span(result, part, 1).midpoint;
        expect(axisHit(result, x, y, 2, 1)?.part).toBe(part);
      }
      const edited = surfaces(
        await human.build({
          ...values,
          eyeOpening: 0.9,
          noseLength: 0.2,
          mouthWidth: 0.2,
          hair: "swept",
        }),
      );
      // Pick the first visible lock instead of the buried scalp edge.
      // A 2 mm pitch tolerates small hair and forehead curvature changes.
      const hairline = (draws: typeof result) => {
        for (let i = 0; i <= 20; i++) {
          const rise = 0.056 + 0.002 * i;
          if (axisHit(draws, 0, eye + rise, 2, 1)?.part === "hair") return rise;
        }
        throw Error("Missing visible frontal hairline");
      };
      expect(hairline(result)).toBeGreaterThan(hairline(edited) + 0.003);
      expect(span(result, "hair", 1).high).toBeCloseTo(span(edited, "hair", 1).high, 3);
      expect(span(edited, "eye.left", 1).width).toBeGreaterThan(
        span(result, "eye.left", 1).width + 0.002,
      );
      expect(span(edited, "nose.left", 1).midpoint).toBeGreaterThan(
        span(result, "nose.left", 1).midpoint + 0.005,
      );
      expect(span(edited, "mouth.lower", 0).width).toBeLessThan(
        span(result, "mouth.lower", 0).width - 0.005,
      );
    }
  }
}, 15000);

it.each(["human", "species"] as const)(
  "preserves the original %s recipe at neutral brow span without weakening validation",
  async (product) => {
    const { prepare, build } = await characterFixture(charactersManifest, product);
    const decode = product === "human" ? decodeHuman : decodeSpecies;
    const original = await prepare();
    const neutral = await prepare({ browSpan: 0.5 });
    expect(neutral.digest).toBe(original.digest);
    expect(decode(neutral).parameters).not.toHaveProperty("browSpan");
    const extended = await prepare({ browSpan: 0.9 });
    const pins = decode(extended).parameters;
    expect(pins.browSpan).toBe(0.9);
    expect(extended.digest).not.toBe(original.digest);
    await build(extended, 0);
    const incomplete = { ...pins };
    Reflect.deleteProperty(incomplete, "browHeight");
    const forged = { ...extended, parameters: incomplete };
    expect(() => decode(forged)).toThrow();
    await expect(prepare({ browSpan: 1.1 })).rejects.toThrow();
  },
  15000,
);
