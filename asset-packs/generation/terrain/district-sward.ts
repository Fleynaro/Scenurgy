import type { Context, XZ } from "../contracts";
import { fade, noise, type Knot } from "./fields";

type Survey = XZ & Pick<Knot,
  "urban" | "settlement" | "field" | "forest" | "road" | "major" | "sea" | "fresh" | "wet">;
export type SwardStock = "cut" | "sparse" | "damp";
const rise = (d: number, width: number) => 1 - fade(d, width);

/**
 * @param seed - Immutable drawing seed, not a feature ID or owner page.
 * @param p - Measured free-land province and absolute metres.
 * @param slope - Actual grade magnitude (rise in metres per horizontal metre).
 * @param context - Resolved local programme, climate, maintenance proxies and opt-outs.
 * @returns Continuous land-cover fractions and display-only linear albedo.
 * A district has drier worn shoulders, tended pockets near occupied
 * frontages and greener hollows. The functions follow the land, not
 * the block rectangle. The caller grants neither a path nor plant roots.
 */
export function districtSward(seed: number, p: Survey, slope: number, context?: Context) {
  const d = Math.min(p.urban, p.settlement), density = context?.density ?? 0.63;
  if (context?.region !== "russia" || (context.era && context.era !== "modern") ||
      context.winter || context.snow || context.urbanDetail === 0 || context.plantCover === 0 ||
      context.landUse === "industrial" || context.landUse === "service" ||
      (context.industry ?? 0) >= 0.45 || density <= 0.23 || density >= 0.73 ||
      p.field <= 6 || p.forest <= 0 || p.road <= 5 || p.major <= 9 || p.wet <= 18 ||
      p.sea <= 41 || d >= 28) return;

  // Fade slowly across the town outline and back into each protected
  // surface. A district's patched albedo must not paint the road, literal
  // bank, forest or field, or make a new perfectly outlined green pad.
  const blend = fade(d + 15, 43) * rise(density - 0.23, 0.12) * fade(density - 0.60, 0.13) *
    rise(p.road - 5, 6) * rise(p.major - 9, 8) * rise(p.wet - 18, 12) *
    rise(p.sea - 41, 12) * rise(p.field - 6, 9) * rise(p.forest, 14) *
    (context.urbanDetail ?? 1) * (context.plantCover ?? 1) *
    fade((context.industry ?? 0) - 0.32, 0.13);
  if (!blend) return;
  // Broad irregular pockets remain readable from the aerial camera.
  // Narrow organic scars break their edges without repeating UV stamps.
  // No direction here is related to the current camera or incident light.
  const patch = 0.67 * noise(seed ^ 0x3a975, p.x + 0.23 * p.z, p.z, 42) +
    0.33 * noise(seed ^ 0x761b5, p.x, p.z, 15);
  const surfaceGrain = noise(seed ^ 0x14eaf, p.x - p.z * 0.36, p.z, 10);
  const erosion = rise(slope - 0.10, 0.36);
  const hollow = fade(p.fresh - 20, 72) * (1 - 0.76 * erosion);
  const moisture = rise(
    0.50 * (context.wetness ?? 0.42) + 0.26 * hollow + 0.16 * (1 - erosion) +
      0.29 * patch - 0.085 * (context.warmth ?? 0.5) - 0.12,
    0.54,
  );
  // Even within a maintained area leave open soil at the dry, compacted
  // shoulder. Rough interior flats hold low sward and damp growth, not
  // another strip of road aggregate. Only surveyed road distance matters.
  const front = fade(p.road - 8, 24);
  const care = 0.23 + 0.42 * (context.centrality ?? 0.25) + 0.21 * (context.cost ?? 0.42);
  const upkeep = front * care + 0.28 * rise(density - 0.32, 0.30);
  const tended = rise(upkeep - 0.14 - 0.26 * patch, 0.42) * (1 - 0.82 * erosion);
  const worn = rise(front * (0.32 + 0.36 * (context.roadWear ?? 0.32)) +
    0.46 * erosion + 0.32 * (1 - moisture) - 0.31 * patch - 0.24, 0.64);
  // Tended vegetation is low but not a uniform modern RGB lawn. Dry
  // thatch and silty earth warm the exposed slope; damp grass carries a
  // darker mineral base. Neither choice encodes shade, AO or a reflection.
  const lush = [0.105, 0.172, 0.078], thatch = [0.225, 0.201, 0.119];
  const lawn = [0.135, 0.215, 0.074], earth = [0.234, 0.192, 0.133];
  const lamina = 1 + 0.12 * surfaceGrain;
  const rgb = lush.map((channel, i) => {
    const wild = channel * moisture + Number(thatch[i]) * (1 - moisture);
    const growing = wild + tended * (Number(lawn[i]) - wild);
    return (growing + worn * (Number(earth[i]) - growing)) * lamina;
  });
  return { blend: 0.86 * blend, moisture, tended, worn, rgb };
}

/**
 * @param sward - Surveyed fractions at an already-approved native grass root.
 * @param slope - The existing support-plane grade, never requested elevation.
 * @returns A low tended, exposed sparse or damp cohort. This never introduces
 * another root. Strong downhill grade thins grass even if the district is wet.
 */
export function districtStock(
  sward: ReturnType<typeof districtSward>, slope: number,
): SwardStock | undefined {
  if (!sward || sward.blend < 0.23) return;
  if (sward.worn > 0.43 && (sward.moisture < 0.60 || slope >= 0.225)) return "sparse";
  if (sward.tended > 0.58 && sward.moisture > 0.24) return "cut";
  if (sward.moisture > 0.70 && sward.worn < 0.38 && slope <= 0.15) return "damp";
  return;
}
