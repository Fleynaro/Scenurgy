import { fittedEngineStates, type EngineReadout, type FittedEngine } from "./drive-readout";
import type { Battle } from "../battle";
import type { Quat, Vec3 } from "../formation";
import type { SpacePose } from "../physics";

/** Admitted pilot actions at the last fixed step. Stick axes are signed; throttle is [0,1]. */
export interface CockpitControls {
  readonly pitch: number;
  readonly yaw: number;
  readonly roll: number;
  readonly throttle: number;
  readonly fire: boolean;
  readonly brake: boolean;
}
/** Exact last hull debit. Local axes are normalized to the bounds of this occurrence, +Z bow. */
export interface CockpitDamage {
  readonly part?: string;
  readonly local: Vec3;
  readonly time: number;
}
/** An actual, still flying game piece, expressed relative to the pilot rather than the camera. */
export interface CockpitContact {
  readonly id: string;
  readonly modelId: string;
  readonly slot: number;
  readonly local: Vec3;
  readonly range: number;
  readonly relation: "friendly" | "hostile" | "neutral";
  readonly attacking: boolean;
  readonly pursuing: boolean;
}
/** View-only readout. Missing damage, targets or outlets mean "not reported", not random failures. */
export interface CockpitTelemetry {
  readonly modelId: string;
  readonly controls: CockpitControls;
  readonly speed: number;
  readonly hull: number;
  readonly energy: number;
  readonly boosting: boolean;
  /** If this model supplied identifiable physical engines, report the actual surviving units. */
  readonly driveUnits?: EngineReadout;
  /** Optical outlet count, NOT a physical engine count. */
  readonly engines: { readonly online: number; readonly total: number };
  readonly contacts: readonly CockpitContact[];
  readonly target?: CockpitContact;
  readonly threat?: CockpitContact;
  readonly damage?: CockpitDamage;
}

export const restingControls: CockpitControls = Object.freeze({
  pitch: 0,
  yaw: 0,
  roll: 0,
  throttle: 0,
  fire: false,
  brake: false,
});
/** @param delta - Relative world position. @param q - Pilot hull, not camera, orientation.
 * @returns World displacement expressed in +Z nose/+Y up cockpit axes (inverse quaternion). */
export function cockpitLocal(delta: Vec3, q: Quat): Vec3 {
  const x = delta.x,
    y = delta.y,
    z = delta.z;
  const u = 2 * (q.z * y - q.y * z),
    v = 2 * (q.x * z - q.z * x),
    w = 2 * (q.y * x - q.x * y);
  return {
    x: x + q.w * u + q.z * v - q.y * w,
    y: y + q.w * v + q.x * w - q.z * u,
    z: z + q.w * w + q.y * u - q.x * v,
  };
}
interface CockpitSource {
  readonly poses: readonly SpacePose[];
  readonly ships: readonly {
    readonly profile: { readonly id: string; readonly engineLayout?: readonly FittedEngine[] };
    readonly exhausts?: readonly { readonly owner?: string }[];
  }[];
  readonly battle?: Battle | undefined;
  readonly selected: number;
  readonly outletCount: number;
  readonly failedOutlets: number;
}
/** @param source - Same live frame used to draw the fleet, its actual selection and installed exhaust mask.
 * @returns Readout for the human slot, or undefined in observer mode. Practice contacts are explicitly neutral.
 * The nearest actually attacking enemy is the warning contact; a nearby friendly is never substituted. */
export function cockpitTelemetry({
  poses,
  ships,
  battle,
  selected,
  outletCount,
  failedOutlets,
}: CockpitSource): CockpitTelemetry | undefined {
  const own = poses[0],
    lead = ships[0];
  if (!own?.drive || !lead || battle?.observe) return undefined;
  const contacts: CockpitContact[] = [];
  let target: CockpitContact | undefined,
    threat: CockpitContact | undefined,
    forward: CockpitContact | undefined;
  for (let i = 1; i < poses.length; i++) {
    const pose = poses[i],
      ship = ships[i];
    if (!pose || !ship || pose.disabled) continue;
    const local = cockpitLocal(
      {
        x: pose.position.x - own.position.x,
        y: pose.position.y - own.position.y,
        z: pose.position.z - own.position.z,
      },
      own.rotation,
    );
    const relation = !battle
      ? "neutral"
      : battle.parts[i]?.ally === battle.parts[0]?.ally
        ? "friendly"
        : "hostile";
    const contact: CockpitContact = {
      id: pose.id,
      modelId: ship.profile.id,
      slot: i,
      relation,
      local,
      range: Math.hypot(local.x, local.y, local.z),
      attacking: relation === "hostile" && pose.attackingSlot === 0,
      pursuing: relation === "hostile" && pose.pursuingSlot === 0,
    };
    contacts.push(contact);
    if (i === selected) target = contact;
    // Recognize a ship on the forward display even before a first hit. This feeds an ID card only;
    // there is no connection from here to fire, encounter selection, trajectory or a control solver.
    if (
      relation !== "friendly" &&
      local.z > 0 &&
      local.z >= contact.range * 0.82 &&
      contact.range <= 1200 * (battle?.scale ?? 1) &&
      (!forward || contact.range < forward.range)
    )
      forward = contact;
    if (
      (contact.attacking || contact.pursuing) &&
      (!threat ||
        Number(contact.attacking) > Number(threat.attacking) ||
        (contact.attacking === threat.attacking && contact.range < threat.range))
    )
      threat = contact;
  }
  target ??= forward;
  let online = 0;
  for (let i = 0; i < outletCount; i++)
    if (!own.disabled && (i >= 32 || !(failedOutlets & (1 << i)))) online++;
  const driveUnits = fittedEngineStates(
    lead.profile.engineLayout,
    lead.exhausts,
    failedOutlets,
    own.disabled,
  );
  return {
    ...(driveUnits && { driveUnits }),
    modelId: lead.profile.id,
    controls: own.controls ?? restingControls,
    speed: own.speed,
    hull: own.integrity,
    energy: own.drive.charge,
    boosting: own.drive.mode === "boost",
    engines: { online, total: outletCount },
    contacts,
    ...(target && { target }),
    ...(threat && { threat }),
    ...(own.lastDamage && { damage: own.lastDamage }),
  };
}
