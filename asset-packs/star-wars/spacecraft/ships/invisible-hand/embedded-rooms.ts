import type { GalleryMesh, GalleryStage } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { metres } from "../cruiser/mesh";
import type { HandParameters } from "./parameters";

type Detail = 0 | 1 | 2;
type Shape = Pick<HandParameters, "beam" | "length" | "bridgeHeight">;
export type HandRoom = "grievous" | "dooku" | "escape";
type Mount = { base: Vec3; scale: Vec3 };
/** Coordinates follow the exterior drawing (+Z bow). Separate authored rooms
 * keep their furniture, openings and aspect; they never stretch to span the vessel. */
const mounts: Record<HandRoom, Mount> = {
  grievous: { base: [0, 40.55, 360.0], scale: [0.56, 0.72, 1.05] },
  dooku: { base: [0, 196.1, -357.8], scale: [0.67, 0.82, 1.06] },
  escape: { base: [0, 31.7, 332], scale: [1, 1, 1] },
};
export function handRoomPoint(room: HandRoom, local: Vec3, p: Shape): Vec3 {
  const { base: b, scale: s } = mounts[room];
  const y = b[1] + local[1] * s[1];
  return metres(p, [
    b[0] + local[0] * s[0],
    room === "dooku" ? 68 + ((y - 68) * p.bridgeHeight) / 100 : y,
    b[2] + local[2] * s[2],
  ]);
}
/** Rigid Levels have indexed positions and normals in room coordinates.
 * Inverse transpose is essential on the shallow nose installation. Never
 * mutate source buffers: the standalone level can be open at the same time. */
function mountMesh(room: HandRoom, source: GalleryMesh, p: Shape): GalleryMesh {
  const [x, y, z] = mounts[room].scale;
  const scale = [(x * p.beam) / 100, y * (room === "dooku" ? p.bridgeHeight / 100 : 1), z] as const;
  const at = handRoomPoint(room, [0, 0, 0], p),
    k = p.length / 1000;
  const pos = new Float32Array(source.positions.length);
  for (let i = 0; i < pos.length; i += 3)
    for (const j of [0, 1, 2] as const)
      pos[i + j] = at[j] + (source.positions[i + j] ?? NaN) * scale[j] * k;
  const normals = source.normals?.slice();
  if (normals)
    for (let i = 0; i < normals.length; i += 3) {
      const a = (normals[i] ?? NaN) / scale[0],
        b = (normals[i + 1] ?? NaN) / scale[1],
        c = (normals[i + 2] ?? NaN) / scale[2];
      const h = Math.hypot(a, b, c) || 1;
      normals[i] = a / h;
      normals[i + 1] = b / h;
      normals[i + 2] = c / h;
    }
  const prefix = "interior." + room + ".";
  return {
    ...source,
    part: prefix + source.part,
    material: prefix + source.material,
    positions: pos,
    ...(normals ? { normals } : {}),
    ...(source.surfaces
      ? {
          surfaces: source.surfaces.map((s) => ({
            ...s,
            part: prefix + s.part,
            ...(s.sourcePart ? { sourcePart: prefix + s.sourcePart } : {}),
          })),
        }
      : {}),
  };
}
/** Only project the visible bridge. The other station keeps its exterior
 * profile and need not build the internal furniture for this view. */
export async function buildHandRooms(
  lod: Detail,
  p: Shape,
  bridge?: Exclude<HandRoom, "escape">,
): Promise<GalleryMesh[]> {
  const [rooms, pods] = await Promise.all([
    bridge === "grievous"
      ? import("../../../levels/invisible-hand/command-bridge/scene").then((m) =>
          m.buildCommandBridgeScene(lod, {
            shell: { cutaway: false, spaceView: false, sealed: true },
          }),
        )
      : bridge === "dooku"
        ? import("../../../levels/invisible-hand/generals-quarters/assemble").then((m) =>
            m.buildGeneralsQuarters(lod, { approach: false, cutaway: false, stars: false }),
          )
        : undefined,
    import("../../../levels/invisible-hand/escape-pod-gallery/scene").then((m) =>
      m.buildEscapePodScene(lod, { corridor: { bays: 3 }, cutaway: false }),
    ),
  ]);
  return [
    ...(bridge && rooms ? rooms.meshes.map((m) => mountMesh(bridge, m, p)) : []),
    ...pods.meshes.map((m) => mountMesh("escape", m, p)),
  ];
}
const views: Record<HandRoom, [Vec3, Vec3]> = {
  grievous: [
    [2.4, 1.9, -6.8],
    [0, 1.65, 7],
  ],
  dooku: [
    [0, 2.4, 8],
    [0, 1, 19],
  ],
  escape: [
    [0, 1.65, -1],
    [0, 1.5, -11],
  ],
};
/** Both ends are room-relative; this also follows edited flagship dimensions. */
export function handRoomStage(room: HandRoom, p: Shape, bow = false): GalleryStage {
  const forward: [Vec3, Vec3] =
    room === "dooku"
      ? [
          [-2.6, 3.8, 15.2],
          [4, -9, 65],
        ]
      : [
          [1.8, 3.05, 8.4],
          [2, -9.6, 40],
        ];
  const [eye, target] = bow ? forward : views[room],
    a = handRoomPoint(room, eye, p),
    b = handRoomPoint(room, target, p);
  return {
    profile: "interior",
    sky: "stars",
    floor: "none",
    camera: [...a, ...b, 1.12],
    lights: [{ at: a, color: 0xbbccea, range: 20, intensity: 0.6 }],
  };
}
