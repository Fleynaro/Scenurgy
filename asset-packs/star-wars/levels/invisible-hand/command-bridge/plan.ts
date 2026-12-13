import { rotateVector, type AttachmentPort } from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { admitBridge, type BridgeEdits } from "./controls";
import { local, key } from "./identity";

/** The plan is a convex hull with parallel radiating stations. X is across
 * the ship, +Z points at the nose, +Y is height above the aft threshold.
 * Flaring the middle belt around the aft centre keeps every pane planar and
 * preserves a single continuous mouth at the back. */
export function planCommandBridge(edits: BridgeEdits = {}) {
  const c = admitBridge(edits);
  const x = c.width / 2,
    fore = c.depth / 2,
    aft = -fore,
    shoulder = c.shoulder * c.depth,
    nose = c.nose * x;
  // The underside of a 36 cm deep roof cassette is also the physical bearing
  // of monitor hangers; never derive it from the frame of a particular LOD.
  const rampTop = aft + c.landing;
  const rampToe = rampTop + c.rampRun;
  const roofMountY = c.height - 0.36;
  const roofNose = fore - c.depth * c.taper;
  const roofShoulder = shoulder - (shoulder - aft) * c.taper;
  const socket: Socket = {
    at: [0, 0, aft],
    yaw: -Math.PI / 2,
    via: "bridge-aft",
    profile: c.profile,
    width: c.doorWidth,
    height: c.doorHeight,
  };
  const door = c.sealed
    ? undefined
    : { socket, port: passageAttachment("bridge", "bridge.aft.entry", socket) };
  const edges: Vec3[] = [
    [-x, 0, aft],
    [x, 0, aft],
    [x, 0, shoulder],
    [nose, 0, fore],
    [-nose, 0, fore],
    [-x, 0, shoulder],
  ];
  const roof = edges.map(
    ([u, , z]): Vec3 => [u * (1 - c.taper), roofMountY, z - (z - aft) * c.taper],
  );
  // The plug touches real stock: midway up the foot sill or inside
  // the lintel, never floating at the centre of an open passage.
  const mounts = (["visor", "bulkhead"] as const).map(
    (kind): AttachmentPort => ({
      id: local("bridge." + kind + ".seat"),
      part: local("bridge"),
      contract: key(kind),
      version: 1,
      tolerance: 0.0001,
      required: false,
      pose: {
        position:
          kind === "visor" ? [0, c.sill / 2, fore] : [0, c.doorHeight + c.surround / 2, aft],
        rotation: kind === "visor" ? [0, 1, 0, 0] : [0, 0, 0, 1],
      },
    }),
  );
  return {
    c,
    x,
    fore,
    aft,
    shoulder,
    nose,
    rampTop,
    rampToe,
    roofMountY,
    roofNose,
    roofShoulder,
    socket,
    door,
    edges,
    roof,
    mounts,
  };
}
export type BridgePlan = ReturnType<typeof planCommandBridge>;
/** Horizontal half-width of the clipped pressure hull. It is affine on
 * either side of the shoulder, so deck strips need only split there once. */
export const bridgeDeckRadius = (p: BridgePlan, z: number) =>
  p.x - (p.x - p.nose) * Math.max(0, (z - p.shoulder) / (p.fore - p.shoulder));

/** Height of the actual bearing surface, not the small visible tread relief.
 * @param p - Connected bridge plan.
 * @param x - Metres across the beam. @param z - Longitudinal ship metres.
 * @returns Y relative to the public aft passage. At the transverse step
 * and on the ramp edges return the upper surface; these knife edges are
 * deliberately excluded from equipment mounts. */
export function bridgeDeckY(p: BridgePlan, x: number, z: number): number {
  if (!(Number.isFinite(x) && z >= p.aft && z <= p.fore && Math.abs(x) <= bridgeDeckRadius(p, z)))
    throw RangeError("Point misses the command bridge deck");
  if (!p.c.rise || z <= p.rampTop) return 0;
  if (z >= p.rampToe || Math.abs(x) > p.c.rampWidth / 2) return -p.c.rise;
  return (-p.c.rise * (z - p.rampTop)) / p.c.rampRun;
}

/** @param p - Finished shell. @param z - Fore-aft station in metres.
 * @returns Full conservative equipment span after excluding the aft machinery,
 * mullion return and the inclined faces of the clipped nose. The setback in X
 * is divided by cos(angle) so it remains a true wall-normal allowance. */
export function bridgeWalkableSpan(p: BridgePlan, z: number) {
  const { c, x, nose, fore, aft, shoulder } = p;
  const lip = Math.max(0.32, c.mullion + 0.08);
  if (!Number.isFinite(z) || z < aft + Math.max(c.pierDepth + 0.15, 1.1) || z > fore - lip)
    return 0;
  const m = (x - nose) / (fore - shoulder);
  return Math.max(0, 2 * Math.min(x - lip, x - m * (z - shoulder) - lip * Math.hypot(1, m)));
}
/** @param p - Authored envelope. @param id - Stable receiving location.
 * @param x - Local transverse datum. @param z - Local longitudinal datum.
 * @param above - Ceiling, not floor. @returns Face-normal SDK attachment.
 * This claims only a point. A composite builder must still check opposed
 * plugs, all actual feet, and the object's entire reserved footprint. */
export function bridgeMount(
  p: BridgePlan,
  id: string,
  x: number,
  z: number,
  above = false,
): AttachmentPort {
  const q = Math.SQRT1_2;
  const slope = (p.x - p.nose) / (p.fore - p.shoulder);
  const reach = above
    ? Math.min(p.x * (1 - p.c.taper), p.x * (1 - p.c.taper) - slope * (z - p.roofShoulder)) - 0.25
    : bridgeWalkableSpan(p, z) / 2;
  if (
    !(Number.isFinite(x) && Number.isFinite(z) && reach > 0 && Math.abs(x) <= reach) ||
    (above && (z < p.aft + p.c.pierDepth + 0.2 || z > p.roofNose - 0.25))
  )
    throw RangeError("Mount misses usable bridge stock");
  // Do not attest a horizontal fitting on a slope, a flank seam or the
  // infinitesimal crest itself. Four centimetres cover the seam trim;
  // the assembler still checks the full footprint of a wide fitting.
  if (
    !above &&
    p.c.rise &&
    (Math.abs(z - p.rampTop) < 0.04 ||
      (z > p.rampTop && z < p.rampToe + 0.04 && Math.abs(x) <= p.c.rampWidth / 2 + 0.04))
  )
    throw RangeError("Mount needs a level bridge landing");
  return {
    id: local(id),
    part: local("bridge"),
    version: 1,
    required: false,
    tolerance: 0.0001,
    contract: parseSymbol(
      above ? "star-wars:bridgeFit.ceilingMount" : "star-wars:hand.deckMount",
      "",
    ),
    pose: {
      position: [x, above ? p.roofMountY : bridgeDeckY(p, x, z), z],
      rotation: [above ? q : -q, 0, 0, q],
    },
  };
}

/**
 * Check a standalone visor or bulkhead against a host plan before exchanging
 * that cartridge. A pose alone cannot certify the five broken sill/belt
 * stations. These are quantized metre/fraction controls on one common grid:
 * equality is exact for the shared contour, independent of detail or colour.
 * The part itself may use another pane count or another lock arrangement.
 * @param host - Destination room plan, in metres.
 * @param part - Standalone cartridge in the same metre axes.
 * @returns The engaged receiver; throws instead of resizing a misplaced plug.
 */
export function checkBridgeCartridge(
  host: BridgePlan,
  part: { plan: BridgePlan; ports: readonly AttachmentPort[] },
) {
  const plug = part.ports.find((p) => p.required && p.id.endsWith(".plug"));
  const seat = host.mounts.find((p) => p.contract === plug?.contract);
  if (!plug || !seat) throw RangeError("Missing bridge cartridge");
  const keys = ["width", "depth", "height", "flaring", "taper", "belt", "sill"] as const;
  const typeKeys =
    seat.contract === key("visor")
      ? (["nose", "shoulder", "mullion"] as const)
      : (["pierDepth", "profile", "doorWidth", "doorHeight", "sealed"] as const);
  if ([...keys, ...typeKeys].some((k) => host.c[k] !== part.plan.c[k]))
    throw RangeError("Bridge cartridge contour mismatch");
  const at = plug.pose.position,
    origin = seat.pose.position;
  const facing = rotateVector([0, 0, 1], plug.pose.rotation);
  const front = rotateVector([0, 0, 1], seat.pose.rotation);
  // Opposite face normals and aligned local up distinguish the correct seat
  // from a cartridge turned through half a revolution about its own axis.
  if (
    plug.version !== seat.version ||
    !(plug.tolerance > 0 && Number.isFinite(plug.tolerance)) ||
    !(Math.abs(Math.hypot(...plug.pose.rotation) - 1) < 1e-7) ||
    !(
      Math.hypot(at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]) <=
      Math.min(plug.tolerance, seat.tolerance)
    ) ||
    !(facing[2] * front[2] < -1 + 1e-8 && rotateVector([0, 1, 0], plug.pose.rotation)[1] > 1 - 1e-8)
  )
    throw RangeError("Bridge cartridge mounting mismatch");
  return seat;
}
