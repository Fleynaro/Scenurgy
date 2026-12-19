import type { FixtureLabel } from "./fixtures/ledger";
import type { ContactShell } from "./contact-shell";

/** Immutable game units, local +Y up and +Z forward. */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Active rotation, local → scene. */
export interface Quat extends Vec3 {
  readonly w: number;
}

/** Builder data only. No model ID, mesh label or rendering preset controls motion. */
export interface FlightTuning {
  /** Forward acceleration, speed limit, angular control speed in radians/s, relative mass. */
  readonly thrust: number;
  readonly speedLimit: number;
  readonly turnRate: number;
  readonly mass: number;
  /** Minimum time between arcade flashes; presentation owns their lifetime. */
  readonly emission: { readonly period: number };
}

/** Unscaled rigid proxy. The pivot is the measured centre, not the authoring origin. */
export interface SpaceBody {
  /** Optional identity binding from the battle launch survey. Not a collision proxy. */
  readonly fixtures?: readonly FixtureLabel[];
  /** Shared stable local contact drawing for a large vessel. */
  readonly contactShell?: ContactShell;
  readonly id: string;
  readonly half: Vec3;
  readonly position: Vec3;
  readonly rotation?: Quat;
  readonly velocity?: Vec3;
  readonly profile?: FlightTuning;
  /** Sub-box centres are relative to the measured centre, in the local frame. */
  readonly hits?: readonly { readonly center: Vec3; readonly half: Vec3 }[];
}

type Triple = readonly [number, number, number];

/** Pack-side coordinates are raw triples in the mesh authoring frame. */
export interface FormationAsset {
  /** Shared stable local contact drawing for a large vessel. */
  readonly contactShell?: ContactShell;
  readonly id: string;
  readonly center: Triple;
  readonly half: Triple;
  readonly hits?: readonly { readonly center: Triple; readonly half: Triple }[];
  readonly profile?: FlightTuning;
}

export const maxShips = 7;
export const maxCells = 16;

/** @param point - Pack vector. @returns Plain structural value for the physics lane. */
function vector([x, y, z]: Triple): Vec3 {
  return { x, y, z };
}

/** @param ships - Player first, followed by zero to six contacts; use unique occurrence IDs.
 * @param seed - Integer salt for the facing and handedness of the scene.
 * @returns Centred game hulls, player at rest facing +Z, others broadside.
 * Distances are chosen from measured radii; a fighter and a capital craft
 * don't have to share a scale. Nothing in the integration depends on this layout. */
export function flightFormation(
  ships: readonly FormationAsset[],
  seed: number,
): readonly SpaceBody[] {
  const player = ships[0];
  if (!player || ships.length > maxShips || !Number.isSafeInteger(seed))
    throw RangeError("Invalid flight formation");
  let radius = 1;
  for (const ship of ships) {
    if ((ship.hits?.length ?? 0) > maxCells || !ship.center.every(Number.isFinite))
      throw RangeError("Invalid ship cells");
    radius = Math.max(radius, Math.hypot(...ship.half));
  }
  const gap = radius * 2.5;
  const handedness = seed & 1 ? 1 : -1;
  return ships.map((ship, index) => {
    const [cx, cy, cz] = ship.center;
    const hits = ship.hits?.map(({ center: [x, y, z], half }) => ({
      center: { x: x - cx, y: y - cy, z: z - cz },
      half: vector(half),
    }));
    // Stage the typical deck height on the formation plane. A tall thin
    // mast can lift the bounding centre entirely above a broad hull. Use
    // the median local cell height at spawn only, never a view query or
    // a change to the pose, rotation or hit geometry during flight.
    const decks = hits?.map((c) => c.center.y).sort((a, b) => a - b) ?? [];
    const deck =
      ((decks[Math.floor((decks.length - 1) / 2)] ?? 0) +
        (decks[Math.floor(decks.length / 2)] ?? 0)) *
      0.5;
    const side = index % 2 === 0 ? handedness : -handedness;
    const row = Math.floor(index / 2);
    // Bounding spheres do not overlap. The second row leaves a vertical
    // reveal above the first silhouette without assuming a particular camera.
    const position =
      index === 0
        ? { x: 0, y: 0, z: 0 }
        : {
            x: side * row * gap * 0.66,
            y: row * gap * 0.23 - deck,
            z: gap * (1 + row * 0.53),
          };
    const yaw = index === 0 ? 0 : side * (Math.PI / 2 + (((seed >>> 1) % 9) - 4) * 0.04);
    return {
      id: ship.id,
      ...(ship.contactShell && { contactShell: ship.contactShell }),
      half: vector(ship.half),
      position,
      rotation: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
      ...(ship.profile && { profile: ship.profile }),
      ...(hits?.length && { hits }),
    };
  });
}
