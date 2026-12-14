import {
  composePoses,
  rotateVector,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { starKey } from "../../../../spacecraft/ships/cruiser/identity";
import type { HangarControls, ModuleKind } from "./controls";
import { cupDatum } from "./docking-alcove";

/** Public, local +Z facing, +Y clocking. Levels:Passage has its own (+X)
 * convention and deliberately travels through matchPassageEndpoint instead.
 * Section ordinates are ordered by *contract*, never compared as bounds alone. */
export interface Joint extends AttachmentPort {
  /** Finished widths/heights/depths, plus exponent for a vault section. */
  readonly section: readonly number[];
}
type Rotation = LocalPose["rotation"];
const half = Math.SQRT1_2;
const zero: Vec3 = [0, 0, 0];
const turn: LocalPose = { position: zero, rotation: [0, 1, 0, 0] };
const base: LocalPose = { position: zero, rotation: [-half, 0, 0, half] };
const up = base.rotation,
  down = composePoses(base, turn).rotation;
const west: Rotation = [0, -half, 0, half],
  east: Rotation = [0, half, 0, half];
const fore: Rotation = [0, 0, 0, 1],
  aft: Rotation = turn.rotation;

/** @param id - Feature within owner's frame. @param contract - Structural
 * interface. @param position - Floor datum or contact in metres.
 * @param rotation - Local normal frame. @param section - Fit signature.
 * @returns A versioned, named, renderer-independent mate. */
export function joint(
  id: string,
  contract: string,
  position: Vec3,
  rotation: Rotation,
  section: readonly number[],
): Joint {
  return {
    id: parseLocalId("hangar." + id, ""),
    part: parseLocalId("hangar", ""),
    contract: starKey(contract),
    version: 1,
    required: true,
    tolerance: 0.0001,
    pose: { position, rotation },
    section,
  };
}
/** @param a - Expected frame. @param b - Child.
 * @returns Only after finite dimensions and legal rigid frames match.
 * A slightly different arch is not a match merely because its AABB fits. */
function check(a: Joint, b: Joint) {
  if (
    a.contract !== b.contract ||
    a.version !== 1 ||
    a.version !== b.version ||
    !a.section.length ||
    a.section.length !== b.section.length ||
    !a.section.every((n, i) => n >= 0 && Math.abs(n - (b.section[i] ?? NaN)) <= 1e-5)
  )
    throw new RangeError("Incompatible Theed socket section");
  for (const p of [a, b])
    if (
      !(p.tolerance > 0 && Number.isFinite(p.tolerance)) ||
      !p.pose.position.every(Number.isFinite) ||
      !(Math.abs(1 - Math.hypot(...p.pose.rotation)) < 1e-7)
    )
      throw new RangeError("Invalid joint pose");
}
/** @param socket - Parent in assembly space. @param plug - Child in local
 * space. @returns Exact child pose. A · halfTurn · inverse(B) places B's
 * normal opposite A and preserves the clocking direction (roll). */
export function matingPose(socket: Joint, plug: Joint): LocalPose {
  check(socket, plug);
  const [x, y, z, w] = plug.pose.rotation,
    rotation: Rotation = [-x, -y, -z, w];
  const p = rotateVector(plug.pose.position, rotation);
  return composePoses(composePoses(socket.pose, turn), {
    rotation,
    position: [-p[0], -p[1], -p[2]],
  });
}
/** @param a - Parent in common coordinates. @param b - Child in the same
 * coordinates. @returns After real, placed ports mate. A unit quaternion may
 * be negated without changing the rotation; compare axes, not components. */
export function verifyMate(a: Joint, b: Joint) {
  check(a, b);
  const rel = matingPose(a, b),
    [x, y, z] = rel.rotation;
  if (
    Math.hypot(x, y, z) > 1e-6 ||
    Math.hypot(...rel.position) > Math.min(0.0001, a.tolerance, b.tolerance)
  )
    throw new RangeError("Misaligned Theed socket pose");
}
/** @param plug - Local interface. @param pose - Assembly transform.
 * @param prefix - Stable instance address. @returns World-aligned occurrence. */
export function placed(plug: Joint, pose: LocalPose, prefix: string): Joint {
  return {
    ...plug,
    part: parseLocalId("hangar", ""),
    id: parseLocalId(prefix + "." + plug.id, ""),
    pose: composePoses(pose, plug.pose),
  };
}
/** @param kind - Reusable module. @param c - Admitted controls.
 * @returns The exact interfaces of this module at *every* tessellation.
 * Longitudinal keys encode crown parameters; floor interfaces include bay
 * pitch; side receivers include lintel height. No magic mating tolerance. */
export function moduleJoints(kind: Exclude<ModuleKind, "hall">, c: HangarControls) {
  const h = c.span / 2,
    z = c.pitch / 2,
    deck = [c.span, c.pitch],
    mouth = [c.pitch - c.pier, c.spring * 0.89];
  const arch = [c.span, c.spring, c.rise, c.archPower, c.ribWidth, c.ribDrop, c.pier];
  if (kind === "vault")
    return [
      joint("aft", "theed-vault", [0, 0, -z], aft, arch),
      joint("fore", "theed-vault", [0, 0, z], fore, arch),
      joint("floor", "theed-floor", zero, down, deck),
      joint("west", "theed-mouth", [-h, 0, 0], west, mouth),
      joint("east", "theed-mouth", [h, 0, 0], east, mouth),
    ];
  if (kind === "deck")
    return [
      joint("bed", "theed-floor", zero, up, deck),
      joint("aft", "theed-deck", [0, 0, -z], aft, [c.span, c.tracks ? c.railWidth : 0]),
      joint("fore", "theed-deck", [0, 0, z], fore, [c.span, c.tracks ? c.railWidth : 0]),
    ];
  if (kind === "stair")
    return [
      joint("head", "boardingDeck", [0, c.stairHeight, 0], west, [c.stairWidth]),
      joint("foot", "theed-step", [c.landing + c.stairRun, 0, 0], down, [c.stairWidth]),
    ];
  return [
    joint("opening", "theed-mouth", zero, west, mouth),
    ...Array.from({ length: c.tiers }, (_, tier) =>
      joint("cup." + String(tier), "n1-berth", cupDatum(c, tier), west, [c.receiver, 0.35]),
    ),
  ];
}
/** @param id - Stable deck address. @param p - Solved foot centre.
 * @param dimensions - In-plane contact widths. @param step - Lower stair lip
 * rather than skid. @returns An upward interface on the true floor plane. */
export function floorMate(id: string, p: Vec3, dimensions: readonly number[], step = false) {
  return joint(id, step ? "theed-step" : "theed-skid", [p[0], 0, p[2]], up, dimensions);
}
/** @param id - Child address. @param p - Skid centre. @param size - Contact
 * width by depth. @returns Downward mate in the skid's actual local frame. */
export const skidMate = (id: string, p: Vec3, size: readonly number[]) =>
  joint(id, "theed-skid", p, down, size);
/** @param pose - Child pose. @returns Radians from +Z toward +X; reject any
 * tilt since both builders knowingly support only upright parking. */
export function heading(pose: LocalPose) {
  const [x, , z] = rotateVector([0, 0, 1], pose.rotation);
  if (rotateVector([0, 1, 0], pose.rotation)[1] < 0.999999) throw new RangeError("Tilted bay");
  return Math.atan2(x, z);
}
