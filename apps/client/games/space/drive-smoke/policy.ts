import type { FlightExhaust, FlightProfile } from "@scenurgy/star-wars-pack/spacecraft/flight";
import type { SpacePose, Vec3 } from "../physics";

export const failingDrive = 0.36;
export const outletLimit = 20;

/** Separate visual classification from hit handling and navigation. An
 * unsupported hull, utility ship or field-bearing capital is never inferred
 * to have failing fighter drives from its apparent on-screen size. */
export function failedDriveMask(
  profile: Pick<FlightProfile, "lore">,
  pose: Pick<SpacePose, "id" | "integrity" | "disabled" | "shield">,
  outlets: readonly FlightExhaust[] | undefined,
  seed: number,
  capital = false,
) {
  const integrity = pose.integrity;
  if (profile.lore?.role !== "fighter" || capital || pose.shield !== undefined ||
      pose.disabled || !(integrity > 0 && integrity < failingDrive) || !outlets?.length)
    return 0;
  const order = outlets.slice(0, outletLimit).map((o, index) => ({ o, index }));
  // Authored axes, not storage order (radii/rating can change with LOD).
  order.sort((a,b) => a.o.position[0] - b.o.position[0] ||
    a.o.position[1] - b.o.position[1] || a.o.position[2] - b.o.position[2]);
  const n = order.length;
  let key = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < pose.id.length; i++) key = Math.imul(key ^ pose.id.charCodeAt(i), 0x01000193) >>> 0;
  const slot = key % n, main = order[slot];
  if (!main) return 0;
  // In multi-engine stock always preserve at least one literal hot nozzle.
  const alternate = n >= 3 && integrity < 0.16 ? order[(slot + Math.floor(n / 2)) % n] : undefined;
  return (1 << main.index) | (alternate ? 1 << alternate.index : 0);
}

type Point = readonly [number,number,number];

/** @param pose - Actual sampled hull rotation and builder-centred position.
 * @param outlet - A surviving authored luminous aperture on the active mount.
 * @param centre - Same immutable builder pivot used by model presentation.
 * @returns World-space origin and exhaust normal, still in double precision. */
export function driveSocket(pose: Pick<SpacePose,"rotation"|"position">,
  outlet: FlightExhaust, centre: Point): {origin: Vec3; direction: Vec3} {
  const q = pose.rotation;
  const rotate = (x: number, y: number, z: number): Vec3 => {
    // Unit quaternion cross product, matching Babylon's builder -> world
    // transform. Keep on the CPU until the active presentation origin is known.
    const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z),
      tz = 2 * (q.x * y - q.y * x);
    return { x: x + tx * q.w + q.y * tz - q.z * ty,
      y: y + ty * q.w + q.z * tx - q.x * tz,
      z: z + tz * q.w + q.x * ty - q.y * tx };
  };
  const p = rotate(outlet.position[0] - centre[0], outlet.position[1] - centre[1],
    outlet.position[2] - centre[2]), d = rotate(...outlet.direction);
  const lead = 0.12 * outlet.radius;
  return {
    origin: { x: pose.position.x + p.x + d.x * lead,
      y: pose.position.y + p.y + d.y * lead, z: pose.position.z + p.z + d.z * lead },
    direction: d,
  };
}
