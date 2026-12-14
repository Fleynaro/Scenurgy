import type { AssetLod } from "@scenurgy/asset-sdk";

/**
 * Select a visual representation from a verified provider descriptor. Viewport,
 * object scale and projection are already included in each camera's density.
 * @param levels - SDK-validated levels in increasing provider level order.
 * @param installed - Provider level of the currently visible representation.
 * @param densities - Pixels per local metre for each visible camera. Positive
 * infinity represents a near-plane intersection.
 * @param eligible - Whether the level retains every required cue in the committed state.
 * @returns The selected provider level, or undefined when no representation is demanded or eligible.
 */
export function chooseVisualLevel(
  levels: readonly AssetLod[],
  installed: number | undefined,
  densities: readonly number[],
  eligible: (level: AssetLod) => boolean,
): number | undefined {
  if (densities.length === 0) return undefined;
  const valid = levels.filter(eligible);
  const finest = valid[0];
  if (!finest) return undefined;

  // For nonnegative deviations the maximum density is the most demanding
  // camera at every level. An unbounded or indeterminate projection requires
  // maximum detail even when a coarser level also declares zero deviation.
  let density = 0;
  for (const camera of densities) {
    if (!Number.isFinite(camera) || camera < 0) return finest.level;
    density = Math.max(camera, density);
  }

  // At a 90-degree field of view tan(pi/4) can round just below one. Give
  // nominal equality a few ulps of slack at both pixel thresholds.
  const tolerance = 4 * Number.EPSILON;
  const current = valid.find((level) => level.level === installed);
  if (!current || current.deviation * density > 2 * (1 + tolerance)) {
    // This also initializes a missing or newly ineligible installed level.
    // If every legal choice exceeds the target, minimize visual error.
    for (let i = valid.length - 1; i >= 0; i--) {
      const level = valid[i];
      if (level && level.deviation * density <= 2 * (1 + tolerance)) return level.level;
    }
    return finest.level;
  }

  // Provider indices order deviation, but the SDK does not require cost
  // bounds to decrease. A demotion must improve one budget without consuming
  // more of the other. No exchange rate exists between bytes and triangles.
  for (let i = valid.length - 1; i >= 0; i--) {
    const level = valid[i];
    if (!level || level.level <= current.level) break;
    if (
      level.deviation * density <= 1 + tolerance &&
      level.maxTriangles <= current.maxTriangles &&
      level.maxBytes <= current.maxBytes &&
      (level.maxTriangles < current.maxTriangles || level.maxBytes < current.maxBytes)
    )
      return level.level;
  }
  return current.level;
}
