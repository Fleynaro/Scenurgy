import { decodeCircus } from "@scenurgy/buildings-pack/circus/parameters";
import { decodeStadium } from "@scenurgy/buildings-pack/stadium/parameters";
import type { Provider, ResolveRequest } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult, rejection } from "./assets";

/** Shapes are independent of country. The regional context selects budget
 * and paint heuristics for the same measured builder, never changes its class. */
function weather(r: ResolveRequest) {
  return 0.12 + 0.38 * (1 - (r.context?.cost ?? 0.5)) + 0.08 * (r.context?.wetness ?? 0);
}
export const venueProviders: readonly Provider[] = [
  {
    id: "buildings.circus",
    classes: ["circus"],
    variableFootprint: (request) => request.params?.interior === true,
    eras: ["modern"],
    async build(r) {
      const russian = r.context?.region === "russia";
      const historic = dice(r.seed, "circus:palette") < 0.44;
      const availableWidth = r.maxWidth ?? 34;
      const availableDepth = r.maxDepth ?? 31;
      if (availableWidth < 19 || availableDepth < 21)
        return rejection(
          r,
          "conflict",
          "A civic circus needs room for the drum and public entrance.",
        );
      const pins = {
        width: Math.max(18, Math.min(availableWidth - 0.8, 23 + 9 * dice(r.seed, "circus:span"))),
        depth: Math.max(16, Math.min(availableDepth - 4.8, 22 + 7 * dice(r.seed, "circus:depth"))),
        wallColour: russian && historic ? 0xc1b9a9 : 0xcdc3b6,
        roofColour: historic ? 0x586b67 : 0x536578,
        accentColour: russian ? 0x956353 : 0x70604c,
        weathering: weather(r),
        seed: r.seed & 0xffff,
        ...r.params,
      };
      let recipe;
      try {
        recipe = decodeCircus(pins);
      } catch (e) {
        return rejection(r, "unsupported", "Invalid circus controls: " + String(e));
      }
      const { buildCircus } = await import("@scenurgy/buildings-pack/circus");
      const asset = buildCircus(recipe, r.lod);
      return assetResult(
        r,
        "buildings.circus",
        { ...recipe, ...(r.params?.interior === false && { interior: false }) },
        asset.meshes,
        0,
        recipe.interior ? { x: 0, y: 0, z: 0 } : undefined,
      );
    },
  },
  {
    id: "buildings.stadium",
    classes: ["stadium"],
    eras: ["modern"],
    async build(r) {
      // The planner must reserve a whole site; the provider never borrows an
      // adjacent plot when a smaller authored stadium would also not fit.
      const precinct = (r.maxWidth ?? 180) >= 135 && (r.maxDepth ?? 170) >= 167;
      const track = precinct && dice(r.seed, "stadium:track") < 0.51;
      const pins = {
        fieldWidth: precinct ? 56 : 25,
        fieldLength: precinct ? 86 : 39,
        trackWidth: track ? 5 : 0,
        tiers: precinct ? 3 : 1,
        standDepth: precinct ? 13 : 6,
        standRise: precinct ? 11 : 3,
        rounding: track ? 0.7 : 0.2,
        roofCover: precinct ? 0.55 : 0.15,
        accentColour: r.context?.region === "russia" ? 0x6c4543 : 0x405c72,
        seed: r.seed & 0xffff,
        ...r.params,
      };
      let recipe;
      try {
        recipe = decodeStadium(pins);
      } catch (e) {
        return rejection(r, "unsupported", "Invalid stadium controls: " + String(e));
      }
      const { buildStadium } = await import("@scenurgy/buildings-pack/stadium");
      const asset = buildStadium(recipe, r.lod);
      return assetResult(r, "buildings.stadium", recipe, asset.meshes, 0);
    },
  },
];
