import type { GalleryMesh, GalleryStage } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { HandParameters } from "./parameters";
import {
  grievousBowCamera,
  grievousCrossDeckCamera,
} from "../../../levels/invisible-hand/grievous-bridge/cameras";

type Detail = 0 | 1 | 2;
type Shape = Pick<HandParameters, "beam" | "length" | "bridgeHeight">;
export type HandRoom = "grievous" | "dooku" | "escape";
import { handRoomPoint, handRoomMounts as mounts, handSalonFixture } from "./room-mounts";
export { handRoomPoint } from "./room-mounts";

/** Rigid Levels have indexed positions and normals in room coordinates.
 * Inverse transpose is essential on the shallow nose installation. Never
 * mutate source buffers: the standalone level can be open at the same time. */
function mountMesh(room: HandRoom, source: GalleryMesh, p: Shape, outer = false): GalleryMesh {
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
  const prefix = (outer ? "bridgeShell." : "interior.") + room + ".";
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
/** @param lod - Render detail. @param p - Fitted ship dimensions.
 * @param includeInteriors - Whether to install furnishings, decks and escape-pod gallery.
 * @returns Common external shells and optional interiors in the same ship coordinates. */
export async function buildHandRooms(lod: Detail, p: Shape, includeInteriors: boolean) {
  const [grievous, dooku, pods] = await Promise.all([
    import("../../../levels/invisible-hand/grievous-bridge"),
    import("../../../levels/invisible-hand/generals-quarters/assemble"),
    includeInteriors
      ? import("../../../levels/invisible-hand/escape-pod-gallery/scene").then((m) =>
          m.buildEscapePodScene(lod, { corridor: { bays: 3 }, cutaway: false }),
        )
      : undefined,
  ]);
  const salon = { ...handSalonFixture, approach: false, cutaway: false, stars: false };
  const full = includeInteriors ? await dooku.buildGeneralsQuarters(lod, salon) : undefined;
  const upperShell = full
    ? full.meshes.filter(dooku.isQuartersEnvelopePart)
    : dooku.buildGeneralsQuartersEnvelope(lod, salon);
  return {
    shell: [
      ...grievous.buildGrievousEnvelope(lod).meshes.map((m) => mountMesh("grievous", m, p, true)),
      ...upperShell.map((m) => mountMesh("dooku", m, p, true)),
    ],
    interiors: includeInteriors
      ? [
          ...grievous.buildGrievousCabin(lod).meshes.map((m) => mountMesh("grievous", m, p)),
          ...(full?.meshes ?? []).filter((m) => !dooku.isQuartersEnvelopePart(m))
            .map((m) => mountMesh("dooku", m, p)),
          ...(pods?.meshes ?? []).map((m) => mountMesh("escape", m, p)),
        ]
      : [],
  };
}

/** @param p - Ship proportions. @returns A three-quarter view of the forward shell and its saddle. */
export function handGrievousExterior(p: Shape): GalleryStage {
  const eye = handRoomPoint("grievous", [31, 16, 29], p);
  const target = handRoomPoint("grievous", [0, -0.5, 1], p);
  return { profile: "interior", sky: "stars", floor: "none", camera: [...eye, ...target, 0.78] };
}

/** Exterior orbit close to the fitted upper viewport. It uses the geometry
 * of the whole built ship, not the standalone salon model or a cutaway. */
export function handSalonExterior(p: Shape): GalleryStage {
  const eye = handRoomPoint("dooku", [38, 19, 57], p);
  const target = handRoomPoint("dooku", [-2, 1, 12], p);
  return { profile: "interior", sky: "stars", floor: "none", camera: [...eye, ...target, 0.78] };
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
  if (room === "grievous") {
    const [x, y, z, a, b, c, fov] = bow ? grievousBowCamera : grievousCrossDeckCamera;
    const eye = handRoomPoint(room, [x, y, z], p);
    const target = handRoomPoint(room, [a, bow ? -22.6 : b, c], p);
    return {
      profile: "interior",
      sky: "stars",
      floor: "none",
      camera: [...eye, ...target, fov],
      lights: [{ at: eye, color: 0xbbccea, range: 20, intensity: 0.6 }],
    };
  }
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
