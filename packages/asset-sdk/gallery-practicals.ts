import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryMesh, GalleryModel, GalleryStage } from "./gallery";

type Practical = NonNullable<GalleryStage["lights"]>[number];
const axes = [0, 1, 2] as const;

/** @param draw - Static indexed geometry in model metres.
 * @param start - Inclusive offset into the index stream.
 * @param count - Length of this real emitting surface, not the whole batch.
 * @returns A box centre. Do not average raw vertices: bevel tessellation
 * biases an average towards whichever end has the most support loops. */
function centre(draw: GalleryMesh, start: number, count: number): Vec3 {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const { indices, positions } = draw;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(count) ||
    start < 0 ||
    count < 3 ||
    start % 3 !== 0 ||
    count % 3 !== 0 ||
    start + count > indices.length
  )
    throw RangeError("Invalid emitter range");
  for (let i = start; i < start + count; i++) {
    const v = 3 * (indices[i] ?? NaN);
    for (const axis of axes) {
      const p = positions[v + axis] ?? NaN;
      if (!Number.isFinite(p)) throw RangeError("Invalid emitter point");
      min[axis] = Math.min(min[axis], p);
      max[axis] = Math.max(max[axis], p);
    }
  }
  const mid = (a: 0 | 1 | 2) => (min[a] + max[a]) * 0.5;
  return [mid(0), mid(1), mid(2)];
}

/** Pick actual static emitters in the worker, once per requested model. The
 * stage owner, not a builder or a saved recipe, creates the bounded live lights.
 * @param model - The final projected model, after cutaways and component omissions.
 * @param material - Exact emitting finish. Decorative markings and screen pixels
 * must not turn into lamps merely because their material is emissive.
 * @param reach - Typical throw in metres at which the practical should still read.
 * @param targets - One or two survey positions. Choose the nearest surviving
 * surface to each. Omit for a single fixture (group its filaments as one bulb).
 * @returns At most two distinct lamps, no geometry copies or scene graph handles.
 * Work is linear in matching indices; storage beyond the model stays constant. */
export function galleryPracticalSurvey(
  model: GalleryModel,
  material: string,
  reach: number,
  targets?: readonly [Vec3] | readonly [Vec3, Vec3],
): readonly { light: Practical; part: string }[] {
  if (!Number.isFinite(reach) || reach <= 0 || reach > 1000)
    throw RangeError("Invalid preview light throw");
  // The type controls trusted callers. Guard the runtime boundary as
  // well, before accepting any work proportional to an input array.
  if (targets && (!Array.isArray(targets) || targets.length < 1 || targets.length > 2))
    throw RangeError("Expected one or two survey targets");
  for (const target of targets ?? [])
    if (
      !Array.isArray(target) ||
      target.length !== 3 ||
      axes.some((axis) => !Number.isFinite(target[axis]))
    )
      throw RangeError("Invalid survey target");
  const best: { candidate: { light: Practical; part: string }; distance: number }[] = [];
  for (const draw of model.meshes) {
    const emission = draw.emission ?? 0;
    if (draw.material !== material || draw.skin || draw.background) continue;
    if (!Number.isFinite(emission) || emission < 0) throw RangeError("Invalid fixture emission");
    if (emission === 0) continue;
    const channel = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
    const [r, g, b] = draw.color;
    const color = (channel(r) << 16) | (channel(g) << 8) | channel(b);
    if (![r, g, b].every(Number.isFinite)) throw RangeError("Invalid emitting finish");
    if (!color) continue;
    // Inverse-square falloff: doubling all dimensions should not cost
    // four stops of brightness. Cap both the response and the SDK envelope.
    const intensity = Math.min(1e6, 0.8 * reach * reach * Math.min(3, emission));
    const ranges =
      targets && draw.surfaces?.length
        ? draw.surfaces
        : [
            {
              part: draw.part,
              sourcePart: undefined,
              firstIndex: 0,
              indexCount: draw.indices.length,
            },
          ];
    let end = 0;
    for (const { firstIndex, indexCount, part, sourcePart } of ranges) {
      if (firstIndex < end) throw RangeError("Overlapping emitter ranges");
      end = firstIndex + indexCount;
      const at = centre(draw, firstIndex, indexCount);
      const light = { at, color, range: 2.8 * reach, intensity };
      // Preserve the same object for both targets so coincident surveys
      // cannot silently request two lights at one source.
      const candidate = { light, part: sourcePart ?? part };
      if (!targets) return [candidate];
      for (const [index, target] of targets.entries()) {
        const distance = Math.hypot(at[0] - target[0], at[1] - target[1], at[2] - target[2]);
        if (distance < (best[index]?.distance ?? Infinity)) best[index] = { candidate, distance };
      }
    }
  }
  return [...new Set(best.map(({ candidate }) => candidate))];
}

/** Existing presentation-only consumer. Keep surface identities out of stage
 * data for renderers that do not request controllable circuits. */
export function galleryPracticals(
  model: GalleryModel,
  material: string,
  reach: number,
  targets?: readonly [Vec3] | readonly [Vec3, Vec3],
): readonly Practical[] {
  return galleryPracticalSurvey(model, material, reach, targets).map(({ light }) => light);
}
