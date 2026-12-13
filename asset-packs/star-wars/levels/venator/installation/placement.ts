import { rotateVector, type GalleryMesh, type LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { scopedLevelId } from "../../shared/assembly";

export interface ShipInstallFrame {
  /** Absolute ship-space origin of the standalone room; local Y=0 is its finished floor. */
  readonly pose: LocalPose;
  /** Positive local XYZ factors in the room's unrotated construction frame. */
  readonly localScale: Vec3;
}

const path = "/venator/installation";
const axes = [0, 1, 2] as const;

/** @param room - A single independently built, intact architectural module.
 * @param id - Stable occurrence prefix; module builders can repeat local names.
 * @param frame - The hull's measured transform, applied independently to each stream.
 * @returns Fresh positions/normals; unchanged triangle winding, UVs and material bytes.
 * This method is a ship-display projection only. The walkable deck retains the
 * original metre-space collision witness instead of silently scaling an avatar,
 * floor clearance, or signed collider from an unrelated local recipe. */
export function installRoom(
  room: readonly GalleryMesh[],
  id: string,
  { pose, localScale }: ShipInstallFrame,
): GalleryMesh[] {
  const { position, rotation } = pose;
  if (
    !room.length ||
    !position.every(Number.isFinite) ||
    !localScale.every((x) => Number.isFinite(x) && x > 0) ||
    !(Math.abs(Math.hypot(...rotation) - 1) < 1e-8)
  )
    throw Error("Invalid ship attachment frame: " + id);

  const local = (key: string) => scopedLevelId(id, key, path);
  return room.map((draw) => {
    if (
      !draw.normals ||
      draw.normals.length !== draw.positions.length ||
      draw.positions.length % 3 !== 0 ||
      !draw.surfaces?.length ||
      draw.background ||
      draw.skin
    )
      throw Error("Expected static, owned geometry for " + id);
    const count = draw.positions.length,
      positions = new Float32Array(count),
      normals = new Float32Array(count);
    for (let i = 0; i < count; i += 3) {
      const at = rotateVector(
        [
          Number(draw.positions[i]) * localScale[0],
          Number(draw.positions[i + 1]) * localScale[1],
          Number(draw.positions[i + 2]) * localScale[2],
        ],
        rotation,
      );
      // Inverse transpose of R·S = R·S^-1. Scaling a normal like a
      // position would tilt light across a doorway on widened ships.
      const nn = rotateVector(
        [
          Number(draw.normals[i]) / localScale[0],
          Number(draw.normals[i + 1]) / localScale[1],
          Number(draw.normals[i + 2]) / localScale[2],
        ],
        rotation,
      );
      const length = Math.hypot(...nn);
      if (!(Number.isFinite(length) && length > 0) || !at.every(Number.isFinite))
        throw Error("Invalid room vertex at " + id);
      for (const a of axes) {
        positions[i + a] = at[a] + position[a];
        normals[i + a] = nn[a] / length;
      }
    }
    return {
      ...draw,
      part: local(draw.part),
      positions,
      normals,
      surfaces: draw.surfaces.map((r) => ({ ...r, part: local(r.part), slot: local(r.slot) })),
    };
  });
}
