import type { Industrial } from "./industrial/parameters";
import { industrialLight } from "./industrial/facade/windows";
import type { Apartment } from "./apartments/parameters";
import type { Commercial } from "./commercial/parameters";
import type { House } from "./houses/parameters";
import { deck } from "./apartments/interior/plan";
import type { WindowUse } from "./houses/draft";

type Use = Apartment["groundUse"];

/** Street occupancy applies only to the wall containing the public door.
 * The return and courtyard of a mixed-use wing are not additional shops. */
export function groundUse(use: Use, street: boolean, back: "private" | "service"): Use {
  if (use === "auto" || street) return use;
  return back;
}

/** Native lighting and blinds consume the same address as the rough opening.
 * An unassigned ground floor retains the authored gallery programme. */
export function room(use: Use): WindowUse | undefined {
  switch (use) {
    case "private":
      return "residential";
    case "service":
      return "service";
    case "lobby":
      // Reception glazing fronts a public room. Repeating a stair landing
      // in every light turns even a gallery into a row of stairwells.
      return "civic";
    case "hospitality":
      // A restaurant below a hotel has tables, not guest beds. Only
      // unassigned upper windows inherit the host's bedroom programme.
      return "dining";
    case "retail":
      // A neighbourhood counter trades in shelf goods. Unassigned
      // department stores can still show mannequins and clothing rails.
      return "counter";
    default:
      return undefined;
  }
}

/** Budget tiers are decided by physical extent, never by observer distance. */
export function housingTier(count: number) {
  return count > 650 ? 3 : count > 265 ? 2 : count > 135 ? 1 : 0;
}

/** Pure opening schedules in wall metres. Both the native cutters and the
 * skyline use these functions; the latter omits individual returns, entrances,
 * party-wall contacts and projecting balconies, not the architectural rhythm. */
export function apartmentCourse(p: Apartment, tier: number, ground: boolean, street: boolean) {
  const use = ground ? groundUse(p.groundUse, street, "private") : "auto";
  const privateRoom = use === "private" || use === "service";
  // Blend punched apertures into curtain modules, down to a 60 mm shoe and 240 mm
  // head rail (220 mm slab plus a 20 mm joint). Smaller apertures leave an opaque
  // spandrel. Vertical and horizontal proportions vary independently of module density.
  const glass =
    use === "retail"
      ? 0.89
      : use === "hospitality"
        ? 0.71
        : use === "lobby"
          ? 0.45
          : privateRoom
            ? 0
            : p.curtainWall;
  const tall = Math.max(p.modern, p.scifi, p.gothic, p.haussmann);
  const low = (0.99 - 0.36 * p.glazing - 0.21 * tall) * (1 - glass) + 0.06 * glass;
  // Reserve extra depth in the lintel for a hood mould when arch influence is high.
  const arch = p.ornament * Math.max(p.roman, p.gothic, p.artNouveau, p.russian);
  const high =
    p.storeyHeight -
    deck -
    0.02 -
    (0.56 - 0.25 * p.glazing - 0.2 * tall + 0.2 * arch) * (1 - glass);
  const ratio =
    (0.33 + 0.43 * p.glazing + 0.12 * Math.max(p.modern, p.constructivism)) * (1 - glass) + glass;
  // Increase clear span by combining modules in larger blocks. One curtain unit can still
  // contain many lights, independent of the number of separate holes in its supporting wall.
  // Pronounced ribs support closer, narrower vertical modules in the wall.
  // Soften the density reduction instead of broadening a whole room to office scale.
  const residential = 4.65 - 2.3 * p.rhythm;
  // The ordinary 300 mm pier allowance tapers away under a continuous screen.
  const dense = Math.max(0, (p.fins - 0.2) / 0.8);
  const pitch =
    (residential + 0.3 * (1 - dense)) *
    (1 + (0.3 * tier + 0.08 * tier * tier) * (1 - 0.92 * dense));

  // Apartments at pavement level should not be shop windows. Keep the sill
  // high enough for privacy, but leave a usable light even on a low storey.
  const sill = privateRoom
    ? Math.max(low, use === "service" ? 1.23 : 1.02 + 0.14 * (1 - p.glazing))
    : low;
  const head = Math.max(high, sill + 0.64);
  // A large residential block may share modules for the construction
  // budget, but its larger bay spacing needn't create a panoramic window.
  const scale = p.groundUse !== "auto" && tier > 0 && tier < 3 ? 1 - (1 - glass) * tier * 0.1 : 1;
  const spanRatio = scale * ratio * (1 - 0.22 * p.fins * (1 - glass));
  const fraction = privateRoom ? Math.min(spanRatio, use === "service" ? 0.32 : 0.52) : spanRatio;
  const grouped = tier === 3;
  return { glass, sill, head, fraction, grouped, pitch: grouped ? residential : pitch };
}
export function commercialCourse(
  p: Commercial,
  compact: boolean,
  modular: boolean,
  ground: boolean,
  street: boolean,
) {
  const use = ground ? groundUse(p.groundUse, street, "service") : "auto";
  const privateRoom = use === "private" || use === "service";
  // Display glazing and continuous curtain panels lower their sills independently.
  // Their union leaves 70 mm above the pavement at full strength. A fully opaque
  // panel is useful for exhibition rooms even under a transparent retail podium.
  const display = !ground
    ? 0
    : p.groundUse === "auto" || use === "retail" || use === "hospitality"
      ? p.storefront
      : use === "lobby"
        ? 0.38
        : 0;
  const ribbon =
    p.windowStyle === "ribbon" ||
    (p.windowStyle === "auto" && Math.max(p.streamline, p.constructivism) > 0.6);
  const continuity = p.windowStyle === "punched" || privateRoom ? 0 : p.curtainWall;
  const open = 1 - (1 - continuity) * (1 - display);

  const opaque = 1 - open;
  const low = 0.07 + opaque * (1.06 - 0.57 * p.glazing);
  const head = p.storeyHeight - deck - 0.1 - opaque * (0.62 - 0.43 * p.glazing);
  const proportion = 1 - opaque * (0.84 - 0.65 * p.glazing);
  // Typical pitches vary from 2.4 m to 4.8 m. Wider precast panels leave room
  // in the metadata budget for return walls, links and independently labelled doors.
  const pitch = 4.8 - 2.4 * p.rhythm;
  // A moderately sized facade can merge two modules for its stock budget.
  // Keep the dividing piers in that case as well, rather than one giant light.
  const grouped = compact || ribbon || continuity > 0.72 || (modular && p.groundUse !== "auto");
  const sill = privateRoom ? Math.max(low, use === "service" ? 1.38 : 1.04) : low;
  const fraction =
    p.glazing === 0 && open === 0 ? 0 : privateRoom ? Math.min(proportion, 0.42) : proportion;
  return { sill, head, fraction, pitch, grouped, opaque };
}
export function houseCourse(p: House, compact: boolean) {
  // Modern glazing reaches lower toward the floor. Gothic windows gain height at the head.
  // Leave at least 0.3 m above for framing plus a floor edge and 0.24 m below for a sill.
  const contemporary = Math.max(p.modern, p.scifi);
  const sill = 0.98 - 0.32 * p.glazing - 0.42 * contemporary;
  const head = p.storeyHeight - (0.75 - 0.25 * p.glazing - 0.2 * Math.max(p.gothic, contemporary));
  // Pitch varies independently from the glass fraction. A 0.26 m edge reveal keeps two
  // neighbours' extended sills separate even at the maximum requested glazing ratio.
  // On larger blocks increase the nominal pitch with frontage, up to 5.85 m.
  // The room boundaries still override pitch and keep narrow rooms independently glazed.
  const pitch = (compact ? 5.85 : 4.9) - (compact ? 0.4 : 2.55) * p.rhythm;
  const fraction = Math.min(0.9, 0.32 + 0.43 * p.glazing + 0.19 * contemporary);

  return { sill, head, pitch, fraction };
}

/** Tie depth in metres, independent of how often the posts repeat. */
export function tieDepth(p: Industrial) {
  return 0.22 + 0.14 * p.brutalist + 0.055 * p.soviet;
}

/** Simplify the same clear workshop bay, not an apartment storey. */
export function industrialCourse(p: Industrial) {
  const work = (p.floors * p.bodies * 2 * (p.width + p.depth)) / p.bayPitch;
  const tier = work > 180 ? 3 : work > 74 ? 2 : work > 35 ? 1 : 0;
  const pitch = p.bayPitch * (tier === 2 ? 1.6 : 1);
  const light = industrialLight(p, tier, 0, pitch, 0, p.storeyHeight - tieDepth(p));
  return {
    pitch,
    sill: light ? light.y - light.height / 2 : 0,
    head: light ? light.y + light.height / 2 : 0,
    fraction: light ? light.width / pitch : 0,
  };
}
