import {
  tradeProfile,
  TradeFault,
  type TradeProfile,
} from "@scenurgy/buildings-pack/merchant/profile";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult, rejection } from "./assets";
export { timberAccess } from "@scenurgy/buildings-pack/merchant/profile";

const hall = "buildings.merchant",
  counter = "buildings.market-stall";
/** @param r - The same measured commission in the horizon and the native page.
 * @returns Only one of the opted-in exterior uses. No modern fallback or
 * electric material can enter through a high-tech style preference. */
function survey(r: ResolveRequest) {
  const kind = r.classId,
    c = r.context;
  if (
    c?.era !== "medieval" ||
    (kind !== "merchant-house" && kind !== "coaching-inn" && kind !== "market-stall")
  )
    throw new TradeFault("unsupported", "Timber trade stock requires a medieval street use");
  if (r.providerId !== undefined && r.providerId !== (kind === "market-stall" ? counter : hall))
    throw new TradeFault("unsupported", "Mismatched trade provider");
  const sample = (key: string) => dice(r.seed, "trade:" + key);
  return tradeProfile({
    ...r,
    kind,
    sample,
    detail: c.urbanDetail ?? 1,
    warmth: c.warmth ?? 0.5,
    snow: c.snow ?? 0,
    cost: c.cost ?? sample("cost"),
  });
}

/** @param r - Potential skyline address.
 * @returns Exact envelope and ridge for admitted buildings. A loose stall
 * is intentionally too low for a roof proxy; never invent a house for it. */
export function timberRecipe(r: ResolveRequest): Values | undefined {
  if (r.signal?.aborted || r.classId === "market-stall") return;
  try {
    return survey(r);
  } catch (error) {
    if (error instanceof TradeFault) return;
    throw error;
  }
}

/** @param id - Native supplier.
 * @param classes - Uses of this kind only; the existing house provider is untouched.
 * @returns A stationary offer. Its LOD-invariant reservation includes the
 * covered court, not a different bounding box for every layer of roof trim. */
function provider(id: string, classes: readonly string[]): Provider {
  const offer: Provider & { eras: readonly string[] } = {
    id,
    classes,
    eras: ["medieval"],
    async build(r) {
      if (r.signal?.aborted) return rejection(r, "cancelled", "Timber build cancelled");
      let p: TradeProfile;
      try {
        p = survey(r);
      } catch (error) {
        if (error instanceof TradeFault) return rejection(r, error.code, error.message);
        throw error;
      }
      const { tradeBuilding } = await import("@scenurgy/buildings-pack/merchant");
      const model = tradeBuilding(p, r.lod);
      const native = assetResult(r, id, p, model.meshes, 0, { x: 0, y: 0, z: 0 });
      if (native.issue) return native;
      const a = native.asset;
      const x = p.width / 2,
        z = p.depth / 2;
      // Guard asymmetric overhang and apron placement too; checking spans
      // alone misses a shifted roof which crosses the right property line.
      if (
        a.min.x < -x - 0.0001 ||
        a.min.z < -z - 0.0001 ||
        a.max.x > x + 0.0001 ||
        a.max.z > z + 0.0001
      )
        return rejection(r, "conflict", "Trade stock overhang crosses the street parcel");
      return { asset: { ...a, min: { x: -x, z: -z, y: a.min.y }, max: { x, z, y: a.max.y } } };
    },
  };
  return offer;
}
/** Explicit registration, not a mutation of the default producer table. */
export const timberProviders: readonly Provider[] = [
  provider(hall, ["merchant-house", "coaching-inn"]),
  provider(counter, ["market-stall"]),
];
