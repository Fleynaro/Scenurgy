import { ContractFault } from "@scenurgy/contracts";
import { decodeGarage, garagePins, garagePlan, type Garage } from "@scenurgy/russia-pack/urban/parameters";
import type { Context, Provider, ResolveRequest, Values } from "../contracts";
import { dice } from "../core/geometry";
import { snowCover, snowyRoof } from "../terrain/season";
import { assetResult, rejection } from "./assets";

const id = "russia.garages";
const classId = "garage-row";

/** @param context - Site-local upkeep and snow, never a way to request cars.
 * @param seed - Stable address seed. @param bays - Number of separate cells.
 * @returns A complete checked proposal and cold envelope. The same gate
 * spacing and plinth always survive a change to paint or survey detail. */
export function garageOffer(context: Context, seed: number, bays: number) {
  const p = garagePins({ cost: context.cost ?? 0.38, seed, bays });
  const cover = snowCover(context.snow ?? 0, 0.15 + 0.22 * dice(seed, "roof-snow"));
  const params = cover ? { ...p, roofColour: snowyRoof(p.roofColour, cover) } : p;
  return { kind: { classId, providerId: id, params }, plan: garagePlan(p) };
}

/** @param r - Explicit pin or a measured generated row.
 * @returns Native controls. Hard settings always win over district defaults. */
function controls(r: ResolveRequest): Garage {
  const base = garageOffer(r.context ?? {}, r.seed >>> 0, 1);
  return decodeGarage({ ...base.kind.params, ...r.params });
}

/** A single row has one native roof and shared internal piers, not a
 * sequence of unrelated shed instances or overlapping side elevations. */
export const garageProvider: Provider = {
  variableFootprint:r=>r.params?.interior===true,
  id, classes: [classId], eras: ["modern"], pinnedOnly: true,
  async build(r) {
    let p: Garage;
    try {
      p = controls(r);
    } catch (error) {
      if (!(error instanceof ContractFault)) throw error;
      return rejection(r, "unsupported", id + ": " + error.message);
    }
    const plan = garagePlan(p);
    if (plan.width > (r.maxWidth ?? Infinity) || plan.depth > (r.maxDepth ?? Infinity))
      return rejection(r, "conflict", "Insufficient space for the garage eaves");
    const card = (await import("@scenurgy/russia-pack/urban")).garageCards[0];
    if (!card) return rejection(r, "failed", "Missing garage stock");
    if (r.signal?.aborted) return rejection(r, "cancelled", "Cancelled before garage construction");
    const seed = 1 + Math.floor(dice(r.seed, "paint-lot") * 99999);
    const { meshes } = await card.build({ ...p, seed, lod: p.interior ? ["near","mid","far"][r.lod]??"far":r.lod === 0 ? "mid" : "far" });
    return assetResult(r, id, r.params?.interior===false?{...p,interior:false}:p, meshes, 0, { x: 0, y: 0, z: 0 });
  },
};

/** @param r - Same placement request as the near region.
 * @returns A single owner-correct roof with a repeated door pattern;
 * not the sparse height of a default one-storey house. */
export function garageSilhouette(r: ResolveRequest): Values | undefined {
  if (r.providerId !== id || r.classId !== classId ||
      (r.context?.era !== undefined && r.context.era !== "modern")) return;
  let p: Garage;
  try {
    p = controls(r);
  } catch (error) {
    if (error instanceof ContractFault) return;
    throw error;
  }
  const plan = garagePlan(p);
  if (plan.width > (r.maxWidth ?? Infinity) || plan.depth > (r.maxDepth ?? Infinity)) return;
  return {
    width: plan.span, depth: p.depth, storeyHeight: p.height, floors: 1,
    wallColour: p.wallColour, roofColour: p.roofColour, roof: "flat",
    garageBays: p.bays, gateColour: p.gateColour, gateHeight: plan.gateHeight,
    gateWidth: plan.clear, garagePitch: p.width,
  };
}
