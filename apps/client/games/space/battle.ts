import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FormationAsset, SpaceBody, Vec3 } from "./formation";

/** All numbers below are arcade presentation conventions, not lore measurements.
 * The first member belongs to the player. Each side may add two large vessels,
 * ten wing members and one utility visitor. */
export const battleLimit = 27;
export type Duty =
  | "interceptor"
  | "multirole"
  | "bomber"
  | "gunship"
  | "transport"
  | "shuttle"
  | "courier"
  | "escort"
  | "carrier"
  | "flagship"
  | "destroyer"
  | "frigate"
  | "freighter"
  | "independent";

/** The pack resolves factions before the game begins. The fixed clock only
 * knows allies and rivals; a second copy of a model owns its own score. */
export interface Part {
  readonly ally: boolean;
  readonly capital: boolean;
  readonly duty: Duty;
  /** Visual reference in centred drawing coordinates, never a world-space aim point. */
  readonly mark: Vec3;
  /** An existing artist-defined socket, optional on reduced drawings. */
  readonly light?: Vec3;
}

export interface Battle {
  readonly parts: readonly Part[];
  readonly seed: number;
  readonly scale: number;
  readonly difficulty: "relaxed" | "standard" | "intense";
}

/** @param seed - Arena seed. @param slot - Occurrence index.
 * @param beat - Integer event number or negative choreography salt.
 * @returns A reproducible unit fraction without advancing a shared PRNG. */
export function draw(seed: number, slot: number, beat: number) {
  let x = seed ^ Math.imul(slot + 1, 0x9e3779b1) ^ Math.imul(beat + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** @param duty - Role in this era. Civilian/support craft contribute to the
 * scale of the scene without taking a turn in the exchange. */
export function utility(duty: Duty) {
  return (
    duty === "transport" ||
    duty === "shuttle" ||
    duty === "courier" ||
    duty === "freighter" ||
    duty === "independent"
  );
}

/** @param part - Scripted participant. @returns Its arcade timing and acting
 * style. Profile speed, volume and palette still come from the selected model. */
export function acting(part: Part) {
  if (part.capital) {
    const carrier = part.duty === "carrier" || part.duty === "flagship";
    return {
      pace: carrier ? 0.018 : part.duty === "escort" ? 0.052 : 0.032,
      weight: carrier ? 0.74 : 0.93,
      cadence: carrier ? 1.3 : 1.04,
      defence: carrier ? 1.18 : part.duty === "escort" ? 0.84 : 1,
    };
  }
  switch (part.duty) {
    case "interceptor":
      return { pace: 0.27, weight: 0.72, cadence: 0.81, defence: 0.86 };
    case "bomber":
      return { pace: 0.17, weight: 1.5, cadence: 1.59, defence: 1.18 };
    case "gunship":
      return { pace: 0.15, weight: 1.19, cadence: 1.23, defence: 1.26 };
    case "multirole":
      return { pace: 0.22, weight: 1, cadence: 1.07, defence: 1 };
    default:
      return { pace: 0.11, weight: 0, cadence: 0, defence: 1.2 };
  }
}

/** Sample of one continuous animated track. Rotation is around local +Z forward. */
interface Key {
  readonly position: Vector3;
  readonly rotation: Quaternion;
}
export type Track = (seconds: number) => Key;

/** @param battle - Static roster. @param ships - Aligned player-first surveys.
 * @returns Periodic, bounded stage animations independent of camera and damage.
 * Capital silhouettes occupy opposite edges behind the much smaller performers.
 * Each wing member crosses the foreground at a different height and beat.
 * The paired signs keep the visible split into fleets when switching factions.
 */
export function tracks(battle: Battle, ships: readonly SpaceBody[]): Track[] {
  if (
    ships.length !== battle.parts.length ||
    ships.length > battleLimit ||
    ships.length < 3 ||
    !(battle.scale >= 0.8 && battle.scale <= 1.6) ||
    !Number.isSafeInteger(battle.seed)
  )
    throw RangeError("Invalid fleet stage.");
  const capitalSlots = [0, 0];
  const spreadVisitor = 155;
  let lanes = 0;
  return ships.map((ship, i) => {
    const part = battle.parts[i];
    if (!part) throw Error("Missing fleet role.");
    if (!i) return () => ({ position: Vector3.Zero(), rotation: Quaternion.Identity() });
    const side = part.ally ? -1 : 1;
    const { half } = ship,
      r = Math.hypot(half.x, half.y, half.z);
    const tempo = acting(part).pace * (ship.profile?.speedLimit ?? 250);
    const phase = draw(battle.seed, i, -2) * 2 * Math.PI;
    const scale = battle.scale;
    if (part.capital) {
      const row = part.ally ? (capitalSlots[0] ?? 0) : (capitalSlots[1] ?? 0);
      capitalSlots[part.ally ? 0 : 1] = row + 1;
      // Keep spans approximately equal on screen despite the different authored
      // sizes of a corvette and a command ship. Offset the second row vertically.
      const span = Math.max(420, r * 2.8);
      const depth = (span + 490) * scale * (1 + row * 0.53);
      const travel = Math.min(depth * 0.118, 160);
      const drift = Math.max(3.7, Math.min(11.5, tempo * 2));
      // Enter almost broadside and make a long, shallow arc. The salt
      // changes its position and curvature, not the consistency of the pose.
      const opening = (side > 0 ? Math.PI : 0) + Math.sin(phase) * 0.5;
      return (t) => {
        const a = opening + (t * drift) / travel;
        const sin = Math.sin(a), cos = Math.cos(a);
        // Facing is tangent to the drawn path; the heavy hull never appears
        // to slide backwards while continuing to face the same direction.
        const z = -0.56 * sin;
        const y = -0.14 * sin;
        return {
          position: new Vector3(
            side * depth * (row ? 0.62 : 0.395) + sin * travel,
            depth * (row ? -0.245 : 0.092) + cos * travel * 0.14,
            depth + cos * travel * 0.56,
          ),
          rotation: Quaternion.RotationYawPitchRoll(
            Math.atan2(cos, z), Math.atan2(-y, Math.hypot(cos, z)), side * 0.052,
          ),
        };
      };
    }
    const lane = lanes++;
    const civilian = utility(part.duty);
    const quick = part.duty === "interceptor";
    const broad = part.duty === "bomber" || part.duty === "gunship";
    // Distinct screen silhouettes, not only faster/slower instances of the
    // same path. Visitors coast on the outside rather than filling both wings.
    const width = (civilian ? 224 : (88 + lane * 4.4) * (quick ? 0.93 : broad ? 1.12 : 1)) * scale;
    const depth = (civilian ? 530 : 154 + 35 * (lane % 4) + (broad ? 25 : 0)) * scale;
    const lateral = civilian ? side * spreadVisitor * scale : 0;
    const rise = civilian ? 7 : quick ? 23 : broad ? 10 : 16;
    const leeway = civilian ? 0.58 : quick ? 0.78 : broad ? 0.61 : 0.72;
    const agility = civilian ? 0.38 : quick ? 1.14 : broad ? 0.64 : 1;
    const cycle = tempo / width;
    const bias = (((lane * 7) % 19) - 9) * 4.3;
    return (t) => {
      const a = phase + t * cycle;
      const sin = Math.sin(a), cos = Math.cos(a);
      // Derivative of the drawn orbit in the same units as each horizontal
      // and vertical axis. No estimated world up, and no one-frame flip.
      const dx = side * width * cos, dz = -width * leeway * sin;
      const dy = 2 * rise * scale * Math.cos(a * 2 + phase);
      return {
        position: new Vector3(
          lateral + side * width * sin,
          (bias + rise * Math.sin(a * 2 + phase)) * scale,
          depth + width * leeway * cos,
        ),
        rotation: Quaternion.RotationYawPitchRoll(
          Math.atan2(dx, dz), Math.atan2(-dy, Math.hypot(dx, dz)),
          side * agility * (0.34 + 0.36 * sin),
        ),
      };
    };
  });
}

/** @param plan - Session rules. @param ships - Actual provider bounds in occurrence order.
 * @param centre - Reuse the practice builder-to-body transform for each occurrence.
 * @returns Initial poses; same layout in the worker and live scene. */
export function battleFormation(
  plan: Battle,
  ships: readonly FormationAsset[],
  centre: (ship: FormationAsset) => SpaceBody,
): SpaceBody[] {
  const bodies = ships.map(centre);
  const paths = tracks(plan, bodies);
  return bodies.map((body, i) => {
    const path = paths[i];
    if (!path) throw Error("Missing acting lane.");
    const { position, rotation } = path(0);
    return {
      ...body,
      position: { x: position.x, y: position.y, z: position.z },
      rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
    };
  });
}

/** @param part - A living rendered participant. @param shield - Current normalized field.
 * @param loss - One abstract score debit. Ramming enters the same outer layer.
 * @returns A single visible result; no double charge for the field-breaking flash. */
export function debit(part: Part, shield: number, loss: number) {
  const effective = loss / acting(part).defence;
  if (part.capital && shield > 0)
    return { shield: Math.max(0, shield - Math.min(0.1, effective * 0.29)), hull: 0, field: true };
  return {
    shield: 0,
    hull: part.capital ? Math.min(0.016, effective * 0.057) : effective,
    field: false,
  };
}
