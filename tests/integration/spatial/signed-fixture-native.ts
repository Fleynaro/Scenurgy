import {
  applyPose,
  composePoses,
  type AssetConstruction,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";

/** Cook the actual SDK solid boxes, not the visible fixture buffer. */
export function nativeBoxes(
  construction: AssetConstruction,
  placement: LocalPose,
  owner: DurableId = parseDurableId("fixture-contact:expected", ""),
) {
  const poses = new Map(construction.parts.map((p) => [p.id, p]));
  const frame = (id: (typeof construction.parts)[number]["id"]): LocalPose => {
    const p = poses.get(id);
    if (!p) throw Error("Missing native fixture part");
    return composePoses(p.parent ? frame(p.parent) : placement, p.pose);
  };
  return construction.colliders.flatMap((c) => {
    if (c.response !== "solid") return [];
    if (c.shape.kind !== "box") throw Error("Expected actual registered box");
    const [x, y, z] = c.shape.size.map((v) => v / 2);
    if (x === undefined || y === undefined || z === undefined) throw Error("Missing native extent");
    const pose = composePoses(frame(c.part), c.pose);
    const coords: Vec3[] = [
      [-x, -y, -z],
      [x, -y, -z],
      [x, -y, z],
      [-x, -y, z],
      [-x, y, -z],
      [x, y, -z],
      [x, y, z],
      [-x, y, z],
    ];
    return [
      {
        owner,
        contact: {
          positions: Float32Array.from(coords.flatMap((p) => applyPose(p, pose))),
          indices: Uint16Array.from([
            0, 1, 2, 0, 2, 3, 4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7,
            4, 1, 5, 6, 1, 6, 2,
          ]),
        },
      },
    ];
  });
}
