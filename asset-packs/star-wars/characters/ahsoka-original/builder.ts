import { facialMorphs } from "./face";
import type { GalleryMesh, GalleryModel, GallerySurfaceMap } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { bind } from "./rig";
import type { Point, Survey } from "./types";

/** Material sampling operates on original bind-space geometry; only the final
 * drawing stream is transformed into Scenurgy metres, so a moving actor cannot
 * swim through her own markings. The original bitmap never enters this API. */
export interface Pigment {
  finishFor(s: string, u: number, v: number, p: Point, first: number): string;
  vertexColor(
    s: string,
    u: number,
    v: number,
    p: Point,
    first: number,
  ): readonly [number, number, number, number];
  finishProperties(id: string): { metallic: number; roughness: number };
  buildSurfaceMap(
    s: string,
    first: number,
    points: readonly Point[],
    normals: readonly Point[],
    indices: readonly number[],
  ): GallerySurfaceMap | undefined;
}
const must = <T>(a: readonly T[], i: number): T => {
  const x = a[i];
  if (x === undefined) throw Error("Invalid source vertex " + i);
  return x;
};
const pin = "043f59524e89e48bde91acbe06740a262085b580a8c79339bc1fd078826f83d8";
const english: Record<string, string> = {
  head: "face",
  head_mouth_eyes: "mouth",
  hips: "leggings",
  hips_skirt: "skirt",
  hips_skirt_belts: "belt",
  hips_pouch: "pouch",
  torso: "tunic",
  l_arm: "left-arm",
  l_leg: "left-boot",
  l_hand: "left-hand",
  r_arm: "right-arm",
  r_leg: "right-boot",
  r_hand: "right-hand",
};
const partName = (s: string, island: number) =>
  s === "head" && island === 18
    ? "headdress"
    : s === "head_mouth_eyes" && island >= 57
      ? island === 57
        ? "left-eye"
        : "right-eye"
      : (english[s] ?? s);
/** The sculpt fuses all three head-tails and the paired crowns into one
 * continuous surface. Label their anatomical regions without cutting the mesh
 * or forcing a new material boundary. Axes are those of the original sculpt. */
function headOwner(p: Point) {
  const [x, y, z] = p,
    side = x > 0 ? "left" : "right";
  if (y > 6.58) return side + "-montral";
  if (y < 6.12) return z < -0.19 ? "rear-lekku" : side + "-front-lekku";
  return "headdress-crown";
}
/** Build the original full-resolution silhouette; delta skinning is supplied
 * by the native Gallery renderer, not an imported skeleton or animation. */
export function buildAhsoka(
  source: Survey,
  stature: number,
  armAngle: number,
  paint: Pigment,
): GalleryModel {
  if (source.version !== 1 || source.sourcePin !== pin || source.stock.length !== 13)
    throw Error("Unexpected Ahsoka geometry version");
  if (
    !Number.isFinite(stature) ||
    stature < 1.4 ||
    stature > 2.2 ||
    !Number.isFinite(armAngle) ||
    armAngle < 0 ||
    armAngle > 35
  )
    throw Error("Invalid original-mesh controls");
  const { rig, palette, raw, coord, metre } = bind(source, stature, armAngle),
    meshes: GalleryMesh[] = [];
  for (const { row, weights, points, normals } of raw)
    for (const indices of row.sections) {
      const first = Math.min(...indices),
        groups = new Map<string, number[]>(),
        part = partName(row.id, first) + "-" + first;
      for (let i = 0; i < indices.length; i += 3) {
        const face = [must(indices, i), must(indices, i + 1), must(indices, i + 2)];
        const p = face.map((k) => must(row.positions, k));
        const centroid = (d: 0 | 1 | 2) => (must(p, 0)[d] + must(p, 1)[d] + must(p, 2)[d]) / 3;
        const id = paint.finishFor(row.id, 0, 0, [centroid(0), centroid(1), centroid(2)], first);
        let bucket = groups.get(id);
        if (!bucket) {
          bucket = [];
          groups.set(id, bucket);
        }
        bucket.push(...face);
      }
      for (const [id, faces] of groups) {
        const p: number[] = [],
          n: number[] = [],
          j: number[] = [],
          w: number[] = [],
          c: number[] = [];
        const orig: Point[] = [],
          direction: Point[] = [];
        for (const i of faces) {
          const xyz = must(row.positions, i);
          orig.push(xyz);
          direction.push(must(row.normals, i));
          p.push(...coord(must(points, i)));
          n.push(...must(normals, i));
          c.push(...paint.vertexColor(row.id, 0, 0, xyz, first));
          // Multiple source finger/twist nodes may resolve to the same canonical joint.
          // Coalesce before sending the four-lane palette to the GPU.
          const lanes = new Map<number, number>();
          for (const [bone, v] of must(weights, i)) {
            const index = palette.get(bone);
            if (index === undefined) throw Error("Missing mapped joint " + bone);
            lanes.set(index, (lanes.get(index) ?? 0) + v);
          }
          const sum = [...lanes.values()].reduce((a, b) => a + b, 0);
          if (!(sum > 0 && lanes.size <= 4)) throw Error("Unbound vertex");
          for (const [k, v] of lanes) {
            j.push(k);
            w.push(v / sum);
          }
          for (let k = lanes.size; k < 4; k++) {
            j.push(0);
            w.push(0);
          }
        }
        const surfaces: NonNullable<GalleryMesh["surfaces"]>[number][] = [];
        for (let k = 0; k < faces.length; k += 3) {
          const a = must(orig, k),
            b = must(orig, k + 1),
            d = must(orig, k + 2);
          const label =
            row.id === "head" && first === 18
              ? headOwner([
                  (a[0] + b[0] + d[0]) / 3,
                  (a[1] + b[1] + d[1]) / 3,
                  (a[2] + b[2] + d[2]) / 3,
                ])
              : part;
          const previous = surfaces[surfaces.length - 1];
          if (previous?.part === label)
            surfaces[surfaces.length - 1] = { ...previous, indexCount: previous.indexCount + 3 };
          else
            surfaces.push({
              part: label,
              slot: parseLocalId(label, "/ahsoka/part"),
              firstIndex: k,
              indexCount: 3,
            });
        }
        const sequential = faces.map((_, i) => i),
          map = paint.buildSurfaceMap(row.id, first, orig, direction, sequential);
        meshes.push({
          part,
          material: "ahsoka." + id,
          frontFacesOnly: true,
          color: [1, 1, 1],
          ...paint.finishProperties(id),
          positions: new Float32Array(p),
          normals: new Float32Array(n),
          indices: new Uint16Array(sequential),
          ...(map ? { surfaceMap: map } : { colors: new Float32Array(c) }),
          skin: {
            indices: new Float32Array(j),
            weights: new Float32Array(w),
            morphs: facialMorphs(source, row, first, faces, metre),
          },
          surfaces,
        });
      }
    }
  const h = stature;
  return {
    rig,
    meshes,
    stage: {
      profile: "deck",
      floor: "matte",
      camera: [0, h * 0.54, h * 1.98, 0, h * 0.5, 0, 0.57],
    },
    cameraLocations: [
      {
        id: "portrait",
        label: "Portrait",
        description: "Face and headdress at original proportions",
        eye: [0, h * 0.85, h * 0.46],
        target: [0, h * 0.855, 0],
        fov: 0.66,
        owners: ["face-0"],
      },
      {
        id: "three-quarter",
        label: "Three-quarter",
        description: "Original profile and wardrobe",
        eye: [h * 0.98, h * 0.59, h * 1.62],
        target: [0, h * 0.5, 0],
        fov: 0.6,
        owners: ["face-0"],
      },
      {
        id: "profile",
        label: "Profile",
        description: "Facial projection and head tails",
        eye: [h * 0.47, h * 0.85, h * 0.08],
        target: [0, h * 0.85, 0],
        fov: 0.69,
        owners: ["face-0"],
      },
    ],
    facts: {
      Triangles: meshes.reduce((a, m) => a + m.indices.length / 3, 0),
      "Original vertices": source.stock.reduce((a, m) => a + m.positions.length, 0),
      "Rig joints": rig.joints.length,
      "Original joints": source.joints.length,
      "Invisible caps excluded": 16,
    },
  };
}
