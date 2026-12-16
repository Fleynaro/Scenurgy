import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import { defaults, characterEyes } from "@scenurgy/characters-deprecated-pack";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import {
  compiledSections,
  projectStudio,
  studioStock,
} from "@scenurgy/characters-deprecated-pack/studio-authoring";

/** @param model - Mounted gallery payload. @param part - Logical surface.
 * @returns Referenced triangles only; renderer batches may include adjacent
 * stock with the same skin finish (notably, the pinna next to the temple). */
function geometry(model: GalleryModel, part: string) {
  for (const mesh of model.meshes) {
    const range = mesh.surfaces?.find((s) => s.part === part);
    if (range)
      return {
        positions: mesh.positions,
        indices: mesh.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
      };
    if (!mesh.surfaces && mesh.part === part) return mesh;
  }
  throw Error("Missing part " + part);
}

/** @param mesh - Source triangles or resampled semantic patch.
 * @param y - Horizontal station, metres. @param z - Optional mandible cut.
 * @returns Half width and anterior depth in mm, from actual cut edges. */
function slice(
  mesh: { positions: ArrayLike<number>; indices: ArrayLike<number> },
  y: number,
  z = -Infinity,
  limit = Infinity,
) {
  const { positions: p, indices: f } = mesh;
  let width = -Infinity,
    front = -Infinity;
  for (let j = 0; j < f.length; j++) {
    const a = 3 * (f[j] ?? NaN),
      b = 3 * (f[j % 3 === 2 ? j - 2 : j + 1] ?? NaN);
    const l = p[a + 1] ?? NaN,
      h = p[b + 1] ?? NaN;
    if (l > y === h > y) continue;
    const t = (y - l) / (h - l);
    const at = (k: number) => ((1 - t) * (p[a + k] ?? NaN) + t * (p[b + k] ?? NaN)) * 1000;
    if (at(2) >= z && at(0) < limit) width = Math.max(width, at(0));
    front = Math.max(front, at(2));
  }
  return { front, width };
}

it.each([0, 0.5, 1])(
  "retopologizes the two authored sculpts in the editable near builder (%s)",
  async (femininity) => {
    const card = gallery[0];
    if (!card) throw Error("Missing human");
    const params = {
      ...defaults,
      asymmetry: 0,
      femininity,
      hair: "buzz",
      beard: "none",
      top: "tank",
      bottom: "shorts",
    } as const;
    const model = await card.build({ ...params, lod: "near" });
    const k = (1.76 * 0.134) / 230;
    const latitude = (y: number) => 1.76 + (y - 230) * k;
    const sample = (part: string, y: number) => slice(geometry(model, part), latitude(y));
    const eyes = characterEyes(params);
    const male = studioStock("male", 0),
      female = studioStock("female", 0);
    const blend = (a: number, b: number) => (((1 - femininity) * a + femininity * b) * 230) / 239;
    const nose = blend(slice(male, 1.608).front - 57, slice(female, 1.612).front - 62);
    const jaw = blend(slice(male, 1.559, 77).width, slice(female, 1.561, 83).width);
    const temple = blend(slice(male, 1.67375, 47).width, slice(female, 1.67375, 53).width);
    const measured = (v: number) => v / (k * 1000);
    // Use independent cuts of the delivered source triangles and the actual
    // gallery skin. Comparing precomputed grids could accidentally pass if
    // the builder had selected the previous analytic drawing for both sexes.
    const close = (actual: number, reference: number, tolerance: number) => {
      expect(Math.abs(actual - reference)).toBeLessThan(tolerance);
    };
    close(measured(sample("nose", 76).front), nose, 1);
    close(measured(sample("head", 36).width), jaw, 1.4);
    close(measured(sample("head", 140).width), temple, 1.5);
    // The opening uses an animated lip roll instead of the static lip. A
    // two-millimetre tolerance allows the seam to close when the jaw returns.
    close(
      measured(sample("mouth.upper", 47).front),
      blend(slice(male, 1.575).front - 57, slice(female, 1.578).front - 62),
      2,
    );
    close(
      measured(sample("mouth.lower", 42).front),
      blend(slice(male, 1.566).front - 57, slice(female, 1.569).front - 62),
      2,
    );
    // Source eye centres and separate globe radii, measured before fitting.
    // Upper and lower rims must cover (not sit behind) the eyeball.
    close(eyes.left[0] / k, blend(34.25, 35.32), 1);
    close(eyes.left[2] / k, blend(127.23 + 12.4 - 57, 130.9 + 12.4 - 62), 1);
    for (const rim of [sample("eye.left.upper", 114.8), sample("eye.left.lower", 105.8)]) {
      const seat = rim.front - eyes.left[2] * 1000;
      expect(seat).toBeGreaterThan(0);
      expect(seat).toBeLessThan(4);
    }
    // The pose differs, so compare the same anatomical waist station, not
    // identical scene Y coordinates. The 195 mm boundary rejects both arms.
    const waist = slice(geometry(model, "abdomen"), 1.066);
    const left = slice(male, 1.095, -Infinity, 195);
    const right = slice(female, 1.095, -Infinity, 195);
    close(waist.width, (1 - femininity) * left.width + femininity * right.width, 1.5);
    const joint = model.rig?.joints.find((item) => item.id === "leftUpperArm");
    if (!joint) throw Error("Missing arm socket");
    close(joint.at[0] * 1000, 181 - 24 * femininity, 4);
    close(joint.at[1] * 1000, 1396 + 4 * femininity, 4);
  },
  12000,
);

it("ships precisely the two precomputed source charts, without worker scans", async () => {
  const projection = await compiledSections();
  // Do not print binary data on failure. The generation command replaces
  // both together, preventing a new male mesh from using an old female chart.
  for (const female of [false, true]) {
    const key = female ? "female" : "male";
    expect(
      projectStudio(female) === projection[key],
      key + " source changed; regenerate sections",
    ).toBe(true);
  }
});
