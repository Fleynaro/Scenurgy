import {
  ruralProfile,
  RuralFault,
  ruralAccess as measure,
  type RuralProfile,
  type RuralKind,
} from "@scenurgy/rural-stock-pack/croft/profile";
import type { ResolveRequest, Values, Provider } from "../contracts";
import { assetResult, rejection } from "./assets";

/** @param r - Native commission. Explicit pins use the same verifier as
 * street slots. An omitted era, modern fallback or windpump is not a mill.
 * @returns A portable, deterministic survey before any allocation. */
function survey(r: ResolveRequest) {
  const kind = r.classId,
    c = r.context;
  if (c?.era !== "medieval" || (kind !== "longhouse" && kind !== "byre" && kind !== "croft"))
    throw new RuralFault("unsupported", "Medieval rural commission required");
  if (r.providerId !== undefined && r.providerId !== "rural-stock." + kind)
    throw new RuralFault("unsupported", "Mismatched farm stock");
  return ruralProfile({
    ...r,
    kind,
    detail: c.urbanDetail ?? 1,
    cost: c.cost ?? 0.42,
    warmth: c.warmth ?? 0.51,
    cultivation: c.cultivation ?? 0.84,
    snow: c.snow ?? 0,
  });
}
/** @param p - Effective supplier values. @returns The surveyed yard or
 * door contact only for this stock. Never infer an opening from its AABB. */
export function ruralAccess(p: Values) {
  if (p.kind !== "longhouse" && p.kind !== "byre" && p.kind !== "croft") return;
  if (![p.width, p.depth, p.layoutSeed, p.gateWidth].every(Number.isFinite)) return;
  return measure(p as RuralProfile);
}
/** @param r - Native address. @returns The very same gabled projection.
 * Omit the low garden entirely, never replace it with a fictitious house. */
export function ruralRecipe(r: ResolveRequest): Values | undefined {
  if (r.signal?.aborted || r.classId === "croft") return;
  try {
    const p = survey(r);
    return {
      ...p,
      rural: true,
      wallHeight: p.eaves,
      ridge: p.rise + 0.205,
      roofColour: p.snow > 0.5 ? 0xe6e7e6 : p.strawColour,
      wallColour: p.boarded ? 0x82583a : p.wallColour,
    };
  } catch (error) {
    if (error instanceof RuralFault) return;
    throw error;
  }
}
/** @param kind - A single typed use. @returns A bounded period supplier. */
function provider(kind: RuralKind): Provider {
  const id = "rural-stock." + kind;
  return {
    id,
    classes: [kind],
    eras: ["medieval"],
    async build(r) {
      if (r.signal?.aborted) return rejection(r, "cancelled", "Cancelled before farm assembly");
      if (kind !== r.classId) return rejection(r, "unsupported", "Requested a different rural use");
      let p: RuralProfile;
      try {
        p = survey(r);
      } catch (error) {
        if (error instanceof RuralFault) return rejection(r, error.code, error.message);
        throw error;
      }
      const { ruralStockMeshes } = await import("@scenurgy/rural-stock-pack/croft");
      const result = assetResult(r, id, p, ruralStockMeshes(p, r.lod), 0, { x: 0, y: 0, z: 0 });
      if (result.issue) return result;
      const { min, max } = result.asset,
        x = p.width / 2,
        z = p.depth / 2;
      if (min.x < -x - 0.0001 || max.x > x + 0.0001 || min.z < -z - 0.0001 || max.z > z + 0.0001)
        return rejection(r, "conflict", "The roof or gate crosses the farm reservation");
      return {
        asset: { ...result.asset, min: { x: -x, y: min.y, z: -z }, max: { x, y: max.y, z } },
      };
    },
  };
}
/** Installation is a single explicit registry operation, not an import side effect. */
export const ruralProviders: readonly Provider[] = [
  provider("longhouse"),
  provider("byre"),
  provider("croft"),
];
