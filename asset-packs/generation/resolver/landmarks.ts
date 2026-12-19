import type * as regionalCards from "@scenurgy/russia-pack/urban";
import { ContractFault } from "@scenurgy/contracts";
import {
  decodeShoppingCentre,
  decodeTheatre,
  decodeSkyscrapers,
  decodeSaintBasil,
} from "@scenurgy/russia-pack/urban/parameters";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import type { Provider, Values } from "../contracts";
import { dice, LIMITS } from "../core/geometry";
import { assetResult, rejection } from "./assets";

/** @param id - Stable explicit provider address. @param classId - Semantic use.
 * @param decode - Native sparse admission without loading the survey.
 * @param select - Trusted builder lookup inside the worker.
 * @returns A pin-only placement. Measured bounds include curved or stepped
 * fronts, stairs and service aprons. No automatic street lot gets a landmark. */
function landmark(
  id: string,
  classId: string,
  decode: (p: unknown) => Values,
  select: (cards: typeof regionalCards) => readonly GalleryBuilder[],
): Provider {
  return {
    id,
    classes: [classId],
    pinnedOnly: true,
    eras: ["modern"],
    variableFootprint: true,
    async build(r) {
      try {
        const p = decode(r.params ?? {});
        const card = select(await import("@scenurgy/russia-pack/urban"))[0];
        if (!card) return rejection(r, "failed", "Unavailable landmark " + id);
        if (r.signal?.aborted) return rejection(r, "cancelled", "Cancelled before landmark survey");
        const seed = 1 + Math.floor(dice(r.seed, "building-variation") * 99999);
        const { meshes } = await card.build({
          ...p,
          seed,
          lod: ["near", "mid", "far"][r.lod] ?? "far",
        });
        // A single native landmark can exceed a page before adding terrain
        // or semantic intervals. Refuse it here rather than issuing a packet
        // which cannot be transferred. The worker still charges the full page.
        const sources = new Set<ArrayBufferLike>();
        for (const m of meshes)
          for (const data of [m.positions, m.normals, m.indices, m.colors])
            if (data) sources.add(data.buffer);
        if (Array.from(sources).reduce((sum, b) => sum + b.byteLength, 0) > LIMITS.pageBytes)
          return rejection(r, "budget", id + ": landmark geometry exceeds a full page");
        return assetResult(
          r,
          id,
          r.params?.interior === false ? { ...p, interior: false } : p,
          meshes,
          0,
          { x: 0, y: 0, z: 0 },
        );
      } catch (e) {
        if (e instanceof ContractFault)
          return rejection(
            r,
            e.code === "BudgetExceeded" ? "budget" : "unsupported",
            id + ": " + e.message,
          );
        if (e instanceof RangeError) return rejection(r, "conflict", id + ": " + e.message);
        throw e;
      }
    },
  };
}

/** Large special-purpose structures retain the native frame of their models. */
export const landmarkProviders: readonly Provider[] = [
  landmark("russia.saint-basil", "church", decodeSaintBasil, (c) => c.saintBasilCards),
  landmark("russia.skyscrapers", "commercial", decodeSkyscrapers, (c) => c.skyscrapersCards),
  landmark("russia.theatre", "commercial", decodeTheatre, (c) => c.theatreCards),
  landmark(
    "russia.shopping-centre",
    "commercial",
    decodeShoppingCentre,
    (c) => c.shoppingCentreCards,
  ),
];
