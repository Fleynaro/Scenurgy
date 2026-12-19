import type { Pin, VectorMap } from "@scenurgy/generation-pack";

/** @param id - Stable address. @param x - Easting, metres. @param z - Northing, metres.
 * @param floors - Number of occupied levels. @param brick - Use a pitched brick block.
 * @returns One ordinary vector pin, facing the street from either bank. */
function block(id: string, x: number, z: number, floors: number, brick: boolean): Pin {
  return {
    kind: "point",
    role: "object",
    id,
    at: { x, z },
    yaw: x < 64 ? Math.PI / 2 : -Math.PI / 2,
    need: {
      classId: "apartment",
      providerId: "russia.khrushchyovka",
      params: {
        interior: true,
        sections: 1,
        floors,
        bays: 2,
        plinth: 0.4,
        depth: 11.4,
        coreWidth: 2.8,
        storeyHeight: 2.8,
        entranceSide: "front",
        ...(brick && { finish: "brick", endFinish: "brick", roof: "gable", wallColour: 0xc19678 }),
      },
    },
  };
}

/** Small editable City document. Geometry and ground still come from ordinary
 * owner pages. Keep the two opposing entrances and a continuous parking lane
 * on the starting page so a first visit needs no teleport or special spawner. */
export const district: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 476,
  context: { era: "modern", region: "russia", urbanRelief: 0 },
  features: [
    {
      kind: "area",
      role: "city",
      id: "Quarter",
      context: { density: 0.22, urbanDetail: 0.45 },
      points: [
        { x: -89, z: -90 },
        { x: 217, z: -90 },
        { x: 217, z: 218 },
        { x: -89, z: 218 },
      ],
    },
    {
      kind: "line",
      role: "road",
      id: "Avenue",
      width: 5,
      points: [
        { x: 64, z: -190 },
        { x: 64, z: 330 },
      ],
    },
    block("East", 80, 59, 5, false),
    block("West", 48, 68, 3, true),
  ],
};
