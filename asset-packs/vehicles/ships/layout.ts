import { ContractFault, type Vec3 } from "@scenurgy/contracts";
import type { ShipParameters } from "./parameters";

/** @param lo - First coordinate. @param hi - Last coordinate.
 * @param t - Fraction from the first endpoint. @returns Affine interpolation. */
export const mix = (lo: number, hi: number, t: number) => lo + (hi - lo) * t;

/** @param p - Validated hull dimensions and assembly percentages.
 * @returns Shared design stations in metres. +Y upwards, +Z towards the bow,
 * +X to starboard. Local zero is midships at the design waterline.
 * No mesh or render LOD is consulted; hardware and physics sample the same lines. */
export function layout(p: ShipParameters) {
  const { length, beam, draft, freeboard } = p;
  /** @param t - Fraction from stern. @returns Signed longitudinal metres. */
  const z = (t: number) => length * (t - 0.5);
  /** @param at - Signed distance along +Z. @returns Stern-relative fraction. */
  const station = (at: number) => 0.5 + at / length;
  // Both taper spans stop before amidships. A power around 2 leaves a tangent
  // parallel to the keel at the shoulder. Large exponents keep the sides parallel
  // longer (carrier) and small ones create a fine entry (cutter).
  const breadth = (t: number) => {
    const aft = t < 0.5,
      r = aft ? p.sternRun : p.entry,
      u = Math.max(0, 1 - ((aft ? t : 1 - t) * 100) / r),
      tip = (aft ? p.transom : p.bowWidth) / 100,
      shape = 1.35 + (aft ? p.sternFullness : p.bowFullness) * 0.047;
    return 1 - (1 - tip) * u ** (p.stem === "scow" && !aft ? shape + 4 : shape);
  };
  /** @param t - Stern-relative fraction. @returns Elevation of the cap rail.
   * Sheer is confined to the end tenth; the mid-body stays truly walkable. */
  const top = (t: number) =>
    freeboard *
    (1 +
      (p.sternSheer * Math.max(0, 1 - t * 10) ** 2 + p.bowSheer * Math.max(0, 10 * t - 9) ** 2) /
        100);
  const fraction = p.floatWidth / 100;
  // A trimaran must leave room for a distinct centre hull. Use 80 percent of
  // the remaining span; the last fifth forms the two air gaps under the bridge.
  const floats =
    p.hulls === "mono"
      ? [{ id: "main", x: 0, width: beam, run: 1 }]
      : [
          ...(p.hulls === "trimaran"
            ? [{ id: "main", x: 0, width: beam * (1 - 2 * fraction) * 0.8, run: 1 }]
            : []),
          ...[-1, 1].map((side) => ({
            id: side < 0 ? "port" : "starboard",
            x: (side * beam * (1 - fraction)) / 2,
            width: beam * fraction,
            run: p.hulls === "catamaran" ? 1 : p.floatLength / 100,
          })),
        ];
  /** @param t - Deck fraction in the common frame. @returns Available half-span.
   * Outriggers may end before the main hull. The connecting platform uses
   * a matching full-length planform even when its side decks overhang. */
  const edge = (t: number) => (beam * breadth(t)) / 2;
  /** @param t - Panel station on this particular float. @param y - Actual height.
   * @param f - Float plan. @param side - Port -1 or starboard +1.
   * @returns Physical half-section point. At the waterline both the flared top
   * panel and the bilge meet at (1-flare) of the sheer's half-breadth. */
  const skin = (t: number, y: number, f: (typeof floats)[number], side: number): Vec3 => {
    const v = Math.max(0, Math.min(1, 1 + y / draft)),
      keel = p.keelWidth / 100,
      // The four forms share the same chine endpoints. Hard chine adds
      // a slope break near mid-height instead of rounding the corner.
      round = 1 - (1 - v) ** (1 + p.bilge * 0.052),
      section =
        p.section === "deepV"
          ? v
          : p.section === "round"
            ? round
            : p.section === "flat"
              ? 1 - (1 - v) ** 9
              : Math.min(v * 1.85, 0.7 + 0.3 * v),
      width =
        y < 0
          ? (1 - p.flare / 100) * mix(keel, 1, section)
          : 1 - (p.flare / 100) * (1 - y / top(t)),
      rake = p.stem === "plumb" ? 0 : p.stem === "reverse" ? -p.bowRake : p.bowRake,
      shift = (((1 - t) * p.sternRake - t * rake) * (top(t) - y)) / (top(t) + draft);
    return [
      f.x + side * f.width * 0.5 * breadth(t) * width,
      y,
      f.run * (z(t) + (length * shift) / 100),
    ];
  };
  // Two level landings remain clear for access. They need not be a fixed
  // fraction on a 400 m vessel: reserve a human stride on the shortest hull.
  const room = (length * p.houseLength) / 100,
    landing = Math.min((0.8 * length - room) / 2, 1.45),
    margin = length * 0.1 + landing,
    aft = mix(-length / 2 + margin, length / 2 - margin - room, p.housePosition / 100),
    fore = aft + room,
    mid = (aft + fore) / 2,
    span = (2 * Math.min(edge(station(aft)), edge(station(fore))) * p.houseWidth) / 100;
  const clear = span - 2 * (p.lining + p.coaming) - p.doorWidth,
    doorX = (clear * p.doorBias) / 200;
  /** @param ok - Joint fit predicate. @param field - Pin to examine. @param reason - Fit failure. */
  const require = (ok: boolean, field: string, reason: string) => {
    if (!ok) throw new ContractFault("InvalidRequirement", "/ships/" + field, reason);
  };
  if (p.decks > 0)
    require(room > 0.65 && span > 0.45, "houseWidth", "Deckhouse stock will not fit");
  if (p.interior) {
    require(p.decks > 0, "decks", "An open skiff has no enclosed room");
    require(landing >= 0.8, "houseLength", "Reserve at least 80 cm of exterior landing");
    require(clear >= 0, "doorWidth", "Not enough beam for a framed opening");
    require(room - 2 * p.lining >= 1, "houseLength", "No standing space between bulkheads");
    require(p.floorHeight - p.doorHeight >=
      p.coaming + 0.05, "doorHeight", "No headroom for the lintel");
  }
  // Occupy the larger free interval, preserving the exterior threshold. A
  // configurable through-room still has two landings when loaded.
  const workA = p.decks === 0 ? -0.39 * length : aft + fore >= 0 ? -0.39 * length : fore + landing;
  const workB = p.decks === 0 ? 0.39 * length : aft + fore >= 0 ? aft - landing : 0.39 * length;
  if (p.cargo !== "none" || p.cranes > 0)
    require(workB - workA > 0.45, "houseLength", "No free cargo deck beyond the landing");
  return {
    floats,
    z,
    station,
    breadth,
    top,
    edge,
    skin,
    aft,
    fore,
    mid,
    span,
    room,
    doorX,
    landing,
    workA,
    workB,
  };
}
export type ShipLayout = ReturnType<typeof layout>;
