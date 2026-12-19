import { stageTurnRate } from "./stage-flight";
import { wingScene } from "./stage-choreography";
import type { FlourishPhase } from "./stage-pass";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FormationAsset, SpaceBody, Vec3 } from "./formation";

/** All numbers below are arcade presentation conventions, not lore measurements.
 * One optional player plus two fleets. Each side may add two large vessels,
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
export interface HullMark { readonly point:Vec3; readonly part:string; }
export interface Part {
  /** Optional catalog of surveyed indexed art. A scripted hit uses the same mark for cue and debit. */
  readonly hullMarks?: readonly HullMark[];
  readonly ally: boolean;
  readonly capital: boolean;
  readonly duty: Duty;
  /** Visual reference in centred drawing coordinates, never a world-space aim point. */
  readonly mark: Vec3;
  /** An existing artist-defined socket, optional on reduced drawings. */
  readonly light?: Vec3;
}

/** Slot zero is an ordinary fleet member when both sides are automated.
 * The transport still names the first drawing "pilot" for backwards compatibility. */
export function pilotSlot(game?: {readonly observe?:boolean}): 0|undefined {
  return game?.observe ? undefined : 0;
}
export interface Battle {
  readonly observe?: boolean;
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
  /** Time derivative of the authored centreline in metres/second. */
  readonly velocity: Vector3;
  readonly rotation: Quaternion;
}
export type Track = ((seconds: number) => Key) & {
  /** A read-only marker of pre-authored motion, not an inbound game command. */
  readonly flourish?: (seconds: number) => FlourishPhase | undefined;
};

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
  const capitalBack = [0, 0];
  const palette = Math.floor(draw(battle.seed, 0, -21) * 3);
  let capitalOrdinal = 0;
  const spreadVisitor = 155;
  let lanes = 0;
  return ships.map((ship, i) => {
    const part = battle.parts[i];
    if (!part) throw Error("Missing fleet role.");
    // The same cast gives the same nonpilot curves in Fleet and Observe.
    // Reserve the ordinal before replacing the possible player route.
    const lane = part.capital ? -1 : lanes++;
    if (i === pilotSlot(battle)) return () => ({ position: Vector3.Zero(), velocity: Vector3.Zero(), rotation: Quaternion.Identity() });
    const side = part.ally ? -1 : 1;
    const { half } = ship,
      r = Math.hypot(half.x, half.y, half.z);
    const tempo = acting(part).pace * (ship.profile?.speedLimit ?? 250);
    const turn = stageTurnRate(ship.profile?.turnRate ?? 1.45, part.capital);
    const phase = draw(battle.seed, i, -2) * 2 * Math.PI;
    const scale = battle.scale;
    if (part.capital) {
      const row = part.ally ? (capitalSlots[0] ?? 0) : (capitalSlots[1] ?? 0);
      capitalSlots[part.ally ? 0 : 1] = row + 1;
      // Three authored shape families. Rotate the palette across seeds, not
      // by giving every ship an identical oval with a different starting phase.
      const family = (capitalOrdinal++ + palette) % 3;
      const span = Math.max(420, r * 2.8);
      const depth = (span + 490) * scale * (1 + row * 0.53);
      const width = Math.min(depth * 0.118, 160) * (0.86 + draw(battle.seed, i, -12) * 0.28);
      const aspect = (family === 1 ? 0.58 : family === 2 ? 0.67 : 0.91) +
        (draw(battle.seed, i, -20) - 0.5) * 0.07;
      const bend = family === 2 ? 0.10 : family === 1 ? 0.042 : 0;
      const rise = family === 2 ? 0.051 : family === 1 ? 0.018 : 0.008;
      const grade = family === 2 ? 0.08 : family === 1 ? -0.12 : 0.025;
      const axis = side * (family - 1) * 0.4 + (draw(battle.seed, i, -13) - 0.5) * 0.31;
      const ca = Math.cos(axis), sa = Math.sin(axis);

      // Reserve a conservative rectangle plus the actual hull sphere on
      // each side. On the same side depth bands do not overlap even when
      // different ship sizes and loop phases combine over long sessions.
      const extentU = width * (1 + bend);
      const extentV = width * aspect;
      const halfX = Math.abs(ca) * extentU + Math.abs(sa) * extentV + r;
      const halfZ = Math.abs(sa) * extentU + Math.abs(ca) * extentV + r;
      const margin = 45 * scale;
      const originX = side * Math.max(halfX + margin, depth * (row ? 0.62 : 0.395));
      const slot = part.ally ? 0 : 1;
      const originZ = Math.max(depth, (capitalBack[slot] ?? 0) + halfZ + margin);
      capitalBack[slot] = originZ + halfZ;

      // Upper bounds on first and second derivatives from the harmonics;
      // lower bound on horizontal tangent from an ellipse minus the second
      // harmonic. Hitting the tightest point must not demand excess yaw.
      const minTangent = aspect - 2 * bend;
      const maxTangent = Math.hypot(1 + 2 * bend, Math.abs(grade) + 2 * rise);
      const maxCurvature = Math.hypot(1 + 4 * bend, Math.abs(grade) + 4 * rise) / minTangent;
      const pace = Math.min(11.5, Math.max(3.7, tempo * 2));
      const rate = Math.min(pace / (width * maxTangent), turn * 0.76 / maxCurvature);
      const opening = (side > 0 ? Math.PI : 0) + Math.sin(phase) * 0.5;
      return (t) => {
        const a = opening + t * rate;
        const sin = Math.sin(a), cos = Math.cos(a);
        const echo = 2 * a + phase;
        const u = width * (sin + bend * Math.sin(echo));
        const v = width * aspect * cos;
        const du = width * (cos + 2 * bend * Math.cos(echo)) * rate;
        const dv = -width * aspect * sin * rate;
        const dx = ca * du + sa * dv, dz = -sa * du + ca * dv;
        const dy = width * (-grade * sin + 2 * rise * Math.cos(echo)) * rate;
        return {
          position: new Vector3(
            originX + ca * u + sa * v,
            depth * (row ? -0.245 : 0.092) + width * (grade * cos + rise * Math.sin(echo)),
            originZ - sa * u + ca * v,
          ),
          velocity: new Vector3(dx, dy, dz),
          rotation: Quaternion.RotationYawPitchRoll(
            Math.atan2(dx, dz), Math.atan2(-dy, Math.hypot(dx, dz)), side * 0.052,
          ),
        };
      };
    }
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
    // A high-speed authoring preset must not create a tighter lane than
    // this performer can physically follow. Reserve steering for tier changes.
    const cycle = Math.min(tempo / width, turn * leeway * 0.78);
    const bias = (((lane * 7) % 19) - 9) * 4.3;
    if (!civilian) {
      const family = ((palette + lane) % 3) as 0 | 1 | 2;
      return wingScene({
        family, side, width, depth, pace:tempo, turn,
        bias:bias*scale, rise:rise*scale, laneAspect:leeway, phase,
        shapePhase:2*Math.PI*draw(battle.seed,i,-30),
        movePhase:2*Math.PI*draw(battle.seed,i,-31),
        drift:draw(battle.seed,i,-32),
        step:(quick ? .10 : broad ? .066 : .083)+.025*draw(battle.seed,i,-33),
        bank:quick ? 1 : broad ? .36 : .63,
      });
    }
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
        velocity: new Vector3(dx * cycle, dy * cycle, dz * cycle),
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
