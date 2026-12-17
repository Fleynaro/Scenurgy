import type { Context, XZ } from "../contracts";
import { fade, noise, type Knot } from "./fields";

type Soil = Pick<Knot, "road" | "field" | "forest" | "sea" | "wet" | "urban" | "settlement" | "urbanity">;
export type OpenMeadowForm = "worn" | "short" | "rank";

/** Boundary admission before the actual road, grading and lot-clearance
 * checks. A drawn green-space programme takes precedence over volunteer cover. */
export function openMeadowContext(c: Context) {
  return c.region === "russia" && (!c.era || c.era === "modern") &&
    !c.winter && !c.snow && c.parkPaths === undefined &&
    (c.density ?? .63) > 0 && (c.density ?? .63) < .68 &&
    c.urbanDetail !== 0 && c.plantCover !== 0 && (c.industry ?? 0) < .45 &&
    c.landUse !== "service" && c.landUse !== "industrial";
}

/** @returns Which cohort and fraction of the existing signed root lattice
 * this open-edge meadow admits. 44 m stand fields are elongated across
 * smaller irregular breaks rather than following an authored contour like
 * a planted hedge. Height classes do not re-seed addresses or multiply stock
 * per grass instance. The real ground, author and right-of-way vetoes come
 * later; a good moisture score never permits planting where a grade fails. */
export function openMeadow(seed: number, p: XZ, soil: Soil, c: Context) {
  const town = Math.min(soil.urban, soil.settlement);
  if (town <= -13 || town >= 64 || soil.road <= 11 || soil.wet <= 16 ||
      soil.sea <= 38 || soil.field <= 9 || soil.forest <= 9 ||
      soil.urbanity >= .62 || !openMeadowContext(c)) return;
  const broad = noise(seed ^ 8359, p.x + .39 * p.z, .83 * p.z, 44);
  const local = noise(seed ^ 4409, p.x, p.z, 13);
  const shelter = 1 - fade(soil.road - 11, 23);
  // Denser, generally taller stands behind the cut shoulder, with
  // occasional short/open pockets even away from the maintained road.
  const body = .48 + .89 * broad + .25 * local + .18 * shelter;
  const form: OpenMeadowForm = body < .38 ? "worn" : body > .60 ? "rank" : "short";
  const fill = form === "worn" ? .19 : form === "short" ? .64 : .98;
  const edge = (1 - fade(town + 13, 9)) * fade(town - 46, 18);
  const pressure = fade((c.density ?? .63) - .55, .13);
  const permitted = Math.min(c.urbanDetail ?? 1, c.plantCover ?? 1);
  // At the boundary the old rule takes over rather than cutting a
  // hard green edge against the continuation of the same countryside.
  return { form, fill, mix: edge * permitted * pressure * (.83 + .17 * shelter) };
}
