import type { Brezhnevka } from "@scenurgy/russia-pack/urban/parameters";
import type { ResolveRequest, Values } from "../contracts";

/** A planner may pin the stair plan, but a hand-authored balcony grid must
 * never be partly re-phased by the automatic supplier. Even zero is a pin. */
const grid = [
  "phase", "stride", "run", "backShift", "frontRate", "backRate", "firstFloor",
  "slab", "balconyDepth", "inset", "grilleRate", "cheek",
] as const;

type Plan = Pick<Brezhnevka, "bays" | "bayWidth" | "floors" | "depth" | "stagger" | "sections">;

/**
 * @param r - Dense modern Russian lease. Planners may fix a smaller stair
 * section than the free-standing building that first fit this address.
 * @param plan - Whole-section defaults before those structural pins.
 * @param draw - Stable independent draws for the local building supplier.
 * @returns Native loggia controls only, or an untouched programme where no
 * eligible private wall and sufficient measured setback are available.
 * The codec still owns admission; malformed pins are never repaired here.
 */
export function loggiaProgramme(
  r: ResolveRequest, plan: Plan, draw: (key: string) => number,
): Values {
  const pins = r.params;
  if (r.frontage !== "private" || r.maxDepth === undefined ||
      grid.some(key => pins?.[key] !== undefined)) return {};
  const bays = Number(pins?.bays ?? plan.bays);
  const bayWidth = Number(pins?.bayWidth ?? plan.bayWidth);
  const floors = Number(pins?.floors ?? plan.floors);
  if (floors < 8 || bays < 1 || Number(pins?.annexDepth ?? 0) > 0) return {};

  // Stay inside the original 1.47 * (1 - 0.18) m cantilever. Both ends
  // must fit even on alternating sections. The extra 4 cm accommodates
  // folded flashings and the rail edge beyond the nominal deck.
  const offset = Number(pins?.sections ?? plan.sections) > 1
    ? Math.abs(Number(pins?.stagger ?? plan.stagger)) : 0;
  const margin = (r.maxDepth - Number(pins?.depth ?? plan.depth) - offset) / 2;
  const projection = Math.min(1.20, margin - Number(pins?.shoulder ?? 0.32) - 0.04);
  if (projection < 0.65) return {};

  // The secondary face can be staggered but it starts INSIDE this wing,
  // not in a hypothetical next bay. Two short contiguous bays share a
  // dividing wall; long modules stay single. At most one bank per wing.
  const paired = bays >= 2 && bayWidth * 2 <= 7.3 && draw("paired-ports") < 0.40;
  const run = paired ? 2 : 1;
  const stride = Math.max(2, bays);
  const choices = bays - run + 1;
  const phase = Math.floor(draw("phase") * choices);
  const rear = Math.floor(draw("opposite-bank") * choices);

  // A deep protected recess favours solid side returns; a lighter,
  // projecting deck can carry open grilles. Climate guides construction,
  // not today's precipitation. Tenant glazing stays independently seeded.
  const sheltered = draw("loggia-exposure") < 0.72 - 0.46 * (r.context?.warmth ?? 0.5);
  const balconyDepth = ((sheltered ? 148 : 122) + Math.floor(23 * draw("deck-stock"))) / 100;
  const inlet = (sheltered ? 0.45 : 0.19) + 0.16 * draw("deck-return");
  const inset = Math.ceil(100 * Math.max(inlet, 1 - projection / balconyDepth)) / 100;
  const grilleRate = ((sheltered ? 7 : 32) + Math.floor(24 * draw("guard-stock"))) / 100;
  const cheek = ((sheltered ? 81 : 24) + Math.floor(19 * draw("cast-cheek"))) / 100;
  return {
    phase, stride, run, backShift: (rear + stride - phase) % stride,
    // Preserve an ordered bank on the opposite face of a narrow wing;
    // avoid forcing a duplicate row on every street-facing module.
    frontRate: bays === 1 ? 0.72 : paired ? 0.83 : 0.94,
    backRate: bays === 1 ? 1 : paired ? 0.73 : 0.87,
    balconyDepth, inset, grilleRate, cheek,
    // The full-height opening starts 130 mm above the storey datum.
    // Leave the upper 10 mm of the sill exposed instead of burying it.
    slab: 0.12,
  };
}
