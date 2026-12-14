import { prismRecord, readPrismStream } from "../geometry/prism-stream";
import type { SolidReadback } from "../geometry/prism-readback";
import { crossingCounts } from "./builder";
import { checkCrossingAnchor, crossingDeckProfile, crossingDeckVersion } from "./profile";
import type {
  CrossingDeckMeasurements,
  CrossingDeckOptions,
  CrossingDeckRequest,
  CrossingDeckVerification,
} from "./profile";

/** Extents of an actual measured box, relative to the west-end centre in millimetres. */
interface Box {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}
/** @param body - Positively oriented closed prism reconstructed from real triangles.
 * @returns Its exact rectangular section, or no evidence for a notched/tilted section whose
 * bounding box merely resembles a deck. Do not apply this shortcut to a future curved edition. */
function asBox(body: SolidReadback): Box | undefined {
  if (body.ring.length !== 4) return;
  const y0 = Math.min(...body.ring.map(([, y]) => y)),
    y1 = Math.max(...body.ring.map(([, y]) => y)),
    z0 = Math.min(...body.ring.map(([z]) => z)),
    z1 = Math.max(...body.ring.map(([z]) => z));
  if (body.x0 >= body.x1 || y0 >= y1 || z0 >= z1) return;
  for (const z of [z0, z1])
    for (const y of [y0, y1]) if (!body.ring.some(([a, b]) => a === z && b === y)) return;
  return { x0: body.x0, x1: body.x1, y0, y1, z0, z1 };
}
/** @param bodies - Complete independent reconstruction of EITHER the rendered OR the contact mesh.
 * @returns Measurements of the continuous support, unobstructed end portals, real longitudinal
 * guards and both abutments. No interpolated centreline or provider width claim is read here. */
function measure(bodies: ReadonlyMap<string, SolidReadback>): CrossingDeckMeasurements | undefined {
  const boxes = new Map<string, Box>();
  for (const [id, solid] of bodies) {
    const box = asBox(solid);
    if (!box) return;
    boxes.set(id, box);
  }
  const deck = boxes.get("deck"),
    west = boxes.get("west-abutment"),
    east = boxes.get("east-abutment"),
    south = boxes.get("south-top-rail"),
    north = boxes.get("north-top-rail");
  if (!deck || !west || !east || !south || !north) return;
  if (deck.x0 !== 0 || deck.y1 !== 0 || deck.z0 !== -deck.z1 || north.z0 !== -south.z1) return;
  const lengthMm = deck.x1 - deck.x0,
    clearWidthMm = north.z0 - south.z1,
    thicknessMm = deck.y1 - deck.y0,
    railHeightMm = north.y1 - deck.y1,
    bearingLengthMm = west.x1 - west.x0;
  if (
    lengthMm !== 28000 ||
    clearWidthMm !== 3000 ||
    deck.z1 - deck.z0 !== 3500 ||
    thicknessMm !== 250 ||
    railHeightMm !== 1125 ||
    bearingLengthMm !== 2000
  )
    return;
  // The two stone bodies must meet the full-width underside, terminate at the outer joints,
  // and leave the suspended middle free of a fictitious riverbed/bridge-wide collision envelope.
  if (
    west.x0 !== deck.x0 ||
    east.x1 !== deck.x1 ||
    east.x1 - east.x0 !== bearingLengthMm ||
    west.x1 >= east.x0 ||
    [west, east].some(
      (b) => b.z0 !== deck.z0 || b.z1 !== deck.z1 || b.y1 !== deck.y0 || b.y1 - b.y0 !== 1000,
    )
  )
    return;
  if (
    south.z0 !== deck.z0 ||
    north.z1 !== deck.z1 ||
    [north, south].some(
      (rail) =>
        rail.x0 !== deck.x0 ||
        rail.x1 !== deck.x1 ||
        rail.y1 !== deck.y1 + railHeightMm ||
        rail.y0 !== deck.y1 + 1000,
    )
  )
    return;
  let low = deck.y0;
  for (const b of boxes.values()) {
    // Reject any solid intruding above any part of the clear route, including both terminal
    // sections. The open lateral interval allows guard edges precisely on the corridor bounds.
    if (b.y1 > deck.y1 && b.x0 <= deck.x1 && b.x1 >= deck.x0 && b.z0 < north.z0 && b.z1 > south.z1)
      return;
    if (b.x0 < east.x0 && b.x1 > west.x1) low = Math.min(low, b.y0);
  }
  const suspendedDepthMm = deck.y1 - low;
  if (suspendedDepthMm !== 750) return;
  return { lengthMm, clearWidthMm, thicknessMm, railHeightMm, bearingLengthMm, suspendedDepthMm };
}

/** @param request - Authorized placement, validated separately from the submitted geometry.
 * @param candidate - Untrusted structured-clone output, not the recipe or a solver's witness.
 * @param options - Optional aggregate host span. Never discloses IDs, seed, or coordinates.
 * @returns Independent local-section evidence or a bounded reason. Area support, bank/approach
 * seams, water clearance and native traversal must be established by their respective consumers. */
export function verifyCrossingDeck(
  request: CrossingDeckRequest,
  candidate: unknown,
  options: CrossingDeckOptions = {},
): CrossingDeckVerification {
  let observed: ReturnType<NonNullable<CrossingDeckOptions["observe"]>> | undefined;
  let result: CrossingDeckVerification = { kind: "Rejected", reason: "Provenance" };
  try {
    observed = options.observe?.("settlement.crossing_deck.verify");
  } catch {
    /* optional exporter */
  }
  try {
    checkCrossingAnchor(request);
    if (
      !prismRecord(candidate) ||
      candidate.version !== crossingDeckVersion ||
      candidate.frame !== request.frame
    )
      return result;
    // Each stream must prove its own geometry and winding, even if the other one is pristine.
    // readPrismStream rejects wrong typed-array budgets, unused vertices, surface holes, forged
    // material binding, vertex sharing across collision bodies and underspecified triangle fans.
    let section: CrossingDeckMeasurements | undefined;
    for (const render of [true, false]) {
      const stream = readPrismStream(
        candidate,
        render,
        request,
        crossingDeckProfile.solids,
        crossingCounts,
        "crossing-deck",
      );
      if (!stream)
        return (result = { kind: "Rejected", reason: render ? "RenderDeck" : "ContactDeck" });
      const measured = measure(stream);
      if (!measured) return (result = { kind: "Rejected", reason: "CrossSection" });
      // measure accepts exactly the installed physical values. The second independent measurement
      // can therefore replace the first without silently accepting disagreement between layers.
      section = measured;
    }
    // Do not mark an operation successful while any layer is still unexamined.
    return (result = section
      ? { kind: "Verified", ...section }
      : { kind: "Rejected", reason: "CrossSection" });
  } finally {
    try {
      observed?.finish(
        result.kind === "Verified" ? "ok" : "error",
        result.kind === "Verified" ? "Verified" : result.reason,
        result.kind === "Verified"
          ? {
              "scenurgy.crossing_deck.clear_width_mm": result.clearWidthMm,
              "scenurgy.crossing_deck.length_mm": result.lengthMm,
            }
          : {},
      );
    } catch {
      /* a broken exporter cannot turn a forged bridge into a valid one */
    }
  }
}
