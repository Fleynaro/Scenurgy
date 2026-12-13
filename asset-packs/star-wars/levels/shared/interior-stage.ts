/** A seven-number view in the same root-relative metres as the finished
 * passage. The last entry is a vertical field of view in radians. */
export type InteriorCamera = readonly [number, number, number, number, number, number, number];
type Point = readonly [number, number, number];

/** One local envelope, not necessarily the bounding box of an entire level.
 * A connected plan can use the envelope of the first room on its route. */
export interface InteriorStudy {
  /** Clear transverse extent in metres. */ readonly width: number;
  /** Clear height above this particular floor, not the building height. */ readonly height: number;
  /** Extent along the walking axis in metres. */ readonly depth: number;
  /** Finished floor centre; useful for levels built away from the origin. */ readonly center?: Point;
  /** Direction from the entrance, measured from +Z towards +X, in radians. */ readonly heading?: number;
  /** An unobstructed eye/target for unusual entrances; already in root space. */ readonly camera?: InteriorCamera;
  /** Existing backdrop can be kept by omitting a second sky. */ readonly sky?:
    | "none"
    | "stars"
    | "day";
  /** Packed sRGB tints for the two inspection sources; never surface paint. */ readonly tint?: number;
  /** Optional contrasting tint. */ readonly accent?: number;
  /** Non-negative source multiplier; zero explicitly removes local lights. */ readonly glow?: number;
  /** Studio illuminance multiplier. Independent of the material's emission. */ readonly intensity?: number;
  /** Keep exterior survey framing when a wall or lid has been peeled. */ readonly cutaway?: boolean;
  /** Optional net floor change along the local walking axis, in metres. */ readonly rise?: number;
}

/** A single bounded lighting rig for halls, stairs, corridors and hangars.
 * No mesh traversal, ID dispatch, simulation geometry, pigment edits, or
 * extra light per lamp. The two sources approximate bounce along the aisle;
 * they are inspection lights, not permanent fixtures in a saved World.
 *
 * @param local - Dimensions from the admitted recipe, before cutaway masks.
 * @returns Plain, transferable Gallery stage data, independent of mesh LOD.
 */
export function interiorStage(local: InteriorStudy) {
  const { width, height, depth, heading = 0, rise = 0, tint = 0xffdfa9 } = local;
  const [x, y, z] = local.center ?? [0, 0, 0];
  if (
    ![x, y, z, heading, rise].every(Number.isFinite) ||
    ![width, height, depth].every((n) => Number.isFinite(n) && n > 0)
  )
    throw RangeError("Invalid inspection envelope");
  // Right-handed rigid transform. At heading zero, u and v are exactly
  // +X and +Z. At pi/2, v advances east and u points towards -Z.
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const point = (u: number, h: number, v: number): Point => [
    x + u * c + v * s,
    y + h + rise * (0.5 + v / depth),
    z + v * c - u * s,
  ];
  // Enter a little way beyond the jamb. For tall halls keep the eye at
  // human scale and tilt up to catch a portion of the ceiling structure.
  const eye = Math.min(1.65, height * 0.44);
  const camera: InteriorCamera = local.camera ?? [
    ...point(Math.min(0.78, width * 0.09), eye, -0.415 * depth),
    ...point(-0.055 * width, Math.min(0.46 * height, eye + 0.11 * depth), 0.15 * depth),
    1.12,
  ];
  // Inverse-square falloff: two otherwise identical rooms at scales s
  // and 2s need 1x and 4x luminous intensity at corresponding positions.
  // Use a bounded *transverse* distance so an arbitrarily long passage
  // never overexposes its first bay. Range covers just over two such bays.
  const throwM = Math.max(0.25, Math.min(height * 0.77, width * 0.58, depth * 0.55, 23));
  const candela = Math.min(2, Math.max(0, local.glow ?? 1)) * throwM * throwM;
  const range = throwM * 2.8;
  const lights =
    candela > 0
      ? [
          {
            at: point(-width * 0.16, 0.68 * height, -0.2 * depth),
            color: tint,
            range,
            intensity: candela * 1.45,
          },
          {
            at: point(width * 0.18, 0.6 * height, 0.205 * depth),
            color: local.accent ?? 0xbcdcff,
            range,
            intensity: candela * 1.16,
          },
        ]
      : [];
  return {
    profile: "interior",
    ...(local.cutaway ? {} : { camera }),
    sky: local.cutaway ? "none" : (local.sky ?? "none"),
    intensity: Math.min(2, Math.max(0.25, local.intensity ?? 1)),
    lights,
  } as const;
}
