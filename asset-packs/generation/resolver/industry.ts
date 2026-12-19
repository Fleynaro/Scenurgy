import type { GalleryModel } from "@scenurgy/asset-sdk";
import {
  decodeThermal,
  thermalPins,
  thermalPlan,
} from "@scenurgy/buildings-pack/thermal/parameters";
import {
  decodeRefinery,
  refineryPins,
  refineryPlan,
} from "@scenurgy/buildings-pack/refinery/parameters";
import type { Lod, Provider, ResolveRequest, Values } from "../contracts";
import { assetResult, rejection } from "./assets";

type StyleInput = readonly [number, "american" | "russia", number];
function regionalInput(r: ResolveRequest): StyleInput {
  return [
    r.seed >>> 0,
    r.context?.region === "russia" ? "russia" : "american",
    r.context?.cost ?? 0.5,
  ];
}

function register<P extends Values>(
  programme: "thermal" | "refinery",
  pins: (r: ResolveRequest) => P,
  survey: (p: P) => { width: number; depth: number },
  materialize: (p: P, lod: Lod) => Promise<GalleryModel>,
): Provider {
  const id = "buildings." + programme;
  return {
    id,
    classes: [programme],
    eras: ["modern"],
    pinnedOnly: true,
    async build(r) {
      let p: P;
      try {
        p = pins(r);
      } catch (error) {
        return rejection(
          r,
          "unsupported",
          id +
            ": " +
            (error instanceof Error ? error.message : "invalid controls"),
        );
      }
      const { width, depth } = survey(p);
      // A cheap cold check rejects a too-small lease before any installed
      // module, archive or gallery materialization. Native bounds are
      // verified again after composition; the survey never sizes a mesh.
      if (width > (r.maxWidth ?? Infinity) || depth > (r.maxDepth ?? Infinity))
        return rejection(
          r,
          "conflict",
          id + ": needs a complete industrial site footprint",
        );
      if (r.signal?.aborted)
        return rejection(
          r,
          "cancelled",
          "Cancelled before compound construction",
        );
      const model = await materialize(p, r.lod);
      return assetResult(
        r,
        id,
        p,
        model.meshes,
        0,
        undefined,
        undefined,
        model.plumeOutlets,
      );
    },
  };
}

/** These types are explicit world-editor pins, not alternatives sampled by an
 * ordinary industrial-building query. A surveyed auto-site uses the same pin. */
export const industrialSiteProviders = [
  register(
    "thermal",
    (r) => decodeThermal({ ...thermalPins(...regionalInput(r)), ...r.params }),
    thermalPlan,
    async (p, lod) =>
      (await import("@scenurgy/buildings-pack/thermal")).buildThermal(p, lod),
  ),
  register(
    "refinery",
    (r) =>
      decodeRefinery({ ...refineryPins(...regionalInput(r)), ...r.params }),
    refineryPlan,
    async (p, lod) =>
      (await import("@scenurgy/buildings-pack/refinery")).buildRefinery(p, lod),
  ),
] satisfies readonly Provider[];
