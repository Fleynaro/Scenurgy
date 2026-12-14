import { hallCounts } from "./builder";
import {
  checkHallAnchor,
  hallShellProfile,
  hallShellVersion,
  hallStairwell as hole,
} from "./profile";
import type { HallShellOptions, HallShellRequest, HallShellVerification } from "./profile";
import { prismRecord, readPrismStream } from "../geometry/prism-stream";
import type { SolidReadback } from "../geometry/prism-readback";

/** Bounds here enclose a completely reconstructed closed prism, not an unchecked worker box. */
interface Bounds {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly y0: number;
  readonly y1: number;
}
/** @param s - Independent read-back of every boundary face. @returns Local-mm extrema. */
const bounds = (s: SolidReadback): Bounds => ({
  x0: s.x0,
  x1: s.x1,
  z0: Math.min(...s.ring.map((v) => v[0])),
  z1: Math.max(...s.ring.map((v) => v[0])),
  y0: Math.min(...s.ring.map((v) => v[1])),
  y1: Math.max(...s.ring.map((v) => v[1])),
});
/** @param bodies - Actual, independently checked closed prisms. @param id - Installed construction key.
 * @returns Only a rectangular body: a sloped/triangular remnant with similar overall bounds cannot
 * support an entire required slab. Four distinct measured corner pairs are required. */
function measuredBox(bodies: ReadonlyMap<string, SolidReadback>, id: string): Bounds | undefined {
  const s = bodies.get(id);
  if (!s || s.ring.length !== 4) return;
  const b = bounds(s);
  for (const z of [b.z0, b.z1])
    for (const y of [b.y0, b.y1]) if (!s.ring.some((p) => p[0] === z && p[1] === y)) return;
  return b;
}
/** @param a - Broad-phase bounds of a validated solid. @param b - Open volume that must be empty.
 * @returns True for positive overlap in every dimension. Exact boundary contact with the floor
 * or with either jamb is allowed. Rejecting overlap of bounding boxes is conservative for a
 * future pitched part; this fixed roof lies completely above both protected volumes. */
const intersects = (a: Bounds, b: Bounds): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1 && a.y0 < b.y1 && b.y0 < a.y1;

/** @param bodies - Topologically proved boundary of each visible *or* contact solid.
 * @returns Two independently measurable storeys and the open aperture, or no evidence if a deck,
 * opening or approach clearance cannot be established. It is NOT evidence that stairs are present. */
function measure(
  bodies: ReadonlyMap<string, SolidReadback>,
): Extract<HallShellVerification, { kind: "Verified" }> | undefined {
  const floor = measuredBox(bodies, "ground-floor"),
    west = measuredBox(bodies, "upper-west"),
    east = measuredBox(bodies, "upper-east"),
    south = measuredBox(bodies, "upper-south"),
    north = measuredBox(bodies, "upper-north"),
    left = measuredBox(bodies, "jamb-south"),
    right = measuredBox(bodies, "jamb-north"),
    lintel = measuredBox(bodies, "door-head");
  if (!floor || !west || !east || !south || !north || !left || !right || !lintel) return;
  // Check the entire contiguous support geometry: two full-depth strips bookend the slot;
  // the remaining side plates meet those strips without a lateral gap or a doubled cap.
  if (
    floor.x0 !== 0 ||
    floor.x1 !== 16000 ||
    floor.z0 !== -7000 ||
    floor.z1 !== 7000 ||
    floor.y1 !== 0 ||
    west.x0 !== 250 ||
    east.x1 !== 15750 ||
    west.z0 !== -6750 ||
    west.z1 !== 6750 ||
    east.z0 !== west.z0 ||
    east.z1 !== west.z1 ||
    south.x0 !== west.x1 ||
    north.x0 !== west.x1 ||
    south.x1 !== east.x0 ||
    north.x1 !== east.x0 ||
    south.z0 !== west.z0 ||
    north.z1 !== west.z1 ||
    [west, east, south, north].some((plate) => plate.y1 !== west.y1 || plate.y0 !== west.y0) ||
    west.y1 - west.y0 !== hallShellProfile.slabThicknessMm
  )
    return;
  const storeyRiseMm = west.y1 - floor.y1,
    doorWidthMm = right.z0 - left.z1,
    doorHeightMm = lintel.y0 - floor.y1;
  if (
    storeyRiseMm !== hallShellProfile.levelRiseMm ||
    doorWidthMm !== hallShellProfile.entryWidthMm ||
    doorHeightMm !== hallShellProfile.entryHeightMm ||
    left.z1 !== -right.z0 ||
    left.x0 !== 0 ||
    right.x0 !== 0 ||
    lintel.x0 !== 0 ||
    left.y0 !== floor.y1 ||
    right.y0 !== floor.y1 ||
    west.x1 !== hole.minXmm ||
    east.x0 !== hole.maxXmm ||
    south.z1 !== hole.minZmm ||
    north.z0 !== hole.maxZmm
  )
    return;
  const shaft: Bounds = {
    x0: west.x1,
    x1: east.x0,
    z0: south.z1,
    z1: north.z0,
    y0: floor.y1,
    y1: west.y1 + 1800,
  };
  const entry: Bounds = {
    x0: -hallShellProfile.eaveOverhangMm,
    x1: 1000,
    z0: left.z1,
    z1: right.z0,
    y0: floor.y1,
    y1: lintel.y0,
  };
  for (const solid of bodies.values()) {
    const b = bounds(solid);
    if (intersects(b, shaft) || intersects(b, entry)) return;
  }
  return { kind: "Verified", levels: 2, storeyRiseMm, doorWidthMm, doorHeightMm, opening: hole };
}

/** @param request - Authoritative frame and lattice pose. @param shell - Untrusted structured-clone data;
 * recipe labels and surface ranges by themselves do not make a room or a stairwell.
 * @param options - Optional diagnostic hooks (never publication authority).
 * @returns Local static registration and aperture evidence, or a rejection of this finite candidate. */
export function verifyHallShell(
  request: HallShellRequest,
  shell: unknown,
  options: HallShellOptions = {},
): HallShellVerification {
  let result: HallShellVerification = { kind: "Rejected", reason: "Provenance" };
  let span: ReturnType<NonNullable<HallShellOptions["observe"]>> | undefined;
  try {
    span = options.observe?.("settlement.hall_shell.verify");
  } catch {
    /* optional exporter */
  }
  try {
    checkHallAnchor(request);
    if (!prismRecord(shell) || shell.version !== hallShellVersion || shell.frame !== request.frame)
      return result;
    const visible = readPrismStream(
      shell,
      true,
      request,
      hallShellProfile.solids,
      hallCounts,
      "hall-shell",
    );
    if (!visible) return (result = { kind: "Rejected", reason: "RenderShell" });
    const physical = readPrismStream(
      shell,
      false,
      request,
      hallShellProfile.solids,
      hallCounts,
      "hall-shell",
    );
    if (!physical) return (result = { kind: "Rejected", reason: "ContactShell" });
    const a = measure(visible),
      b = measure(physical);
    if (
      !a ||
      !b ||
      a.storeyRiseMm !== b.storeyRiseMm ||
      a.doorWidthMm !== b.doorWidthMm ||
      a.doorHeightMm !== b.doorHeightMm
    )
      return (result = { kind: "Rejected", reason: "Stairwell" });
    return (result = a);
  } finally {
    try {
      span?.finish(
        result.kind === "Verified" ? "ok" : "error",
        result.kind === "Verified" ? "Verified" : result.reason,
        result.kind === "Verified"
          ? {
              "scenurgy.hall_shell.rise_mm": result.storeyRiseMm,
              "scenurgy.hall_shell.door_width_mm": result.doorWidthMm,
            }
          : {},
      );
    } catch {
      /* evidence is independent of the inspector/exporter */
    }
  }
}
