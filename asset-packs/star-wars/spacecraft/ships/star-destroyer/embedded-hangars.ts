import type {
  GalleryCameraLocation,
  GalleryMesh,
  GalleryModel,
  GalleryStage,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { buildMb2EmbeddedHangar } from "../../../levels/mb2-sdestroyer/embedded-hangar";
import { dockOwner, dockPoint, dockSides, type DockSide } from "./hangar-mounts";

const source = "mb2Hangar";
/** A rigid half-turn about Y maps the room's positive Z to the ship's aft
 * direction. Translation applies to points only; uniform hull scale never
 * changes the unit normals. The donor's winding, indices and UVs are untouched.
 * @param v - Triples in the room frame. @param side - Mount occurrence.
 * @param scale - Class length/1600. @param normal - Rotate directions with no translation. */
function mounted(v: Float32Array, side: DockSide, scale: number, normal = false) {
  const dst = new Float32Array(v.length),
    base = dockPoint(side, [0, 0, 0], scale);
  const k = normal ? 1 : scale,
    x = normal ? 0 : base[0],
    y = normal ? 0 : base[1],
    z = normal ? 0 : base[2];
  for (let i = 0; i < v.length; i += 3) {
    dst[i] = x - v[i]! * k;
    dst[i + 1] = y + v[i + 1]! * k;
    dst[i + 2] = z - v[i + 2]! * k;
  }
  return dst;
}

/** @param exterior - Existing checked gallery hull with its aft bulkhead opened.
 * @param lod - Same distance tier used by the exterior. @param length - Actual hull metres.
 * @param powered - Original running-light circuit; independent of geometry.
 * @returns A single physical drawing with two separately pickable native Levels rooms.
 * Reuse immutable index buffers of equal furniture, but not owner names or positions. */
export function mountImperialHangars(
  exterior: GalleryModel,
  lod: 0 | 1 | 2,
  length: number,
  powered: boolean,
): GalleryModel {
  const scale = length / 1600,
    template = buildMb2EmbeddedHangar(lod, source),
    meshes: GalleryMesh[] = [];
  const cameras: GalleryCameraLocation[] = [],
    witnesses: string[] = [];
  const lights: NonNullable<GalleryStage["lights"]>[number][] = [];
  for (const side of dockSides) {
    const prefix = dockOwner(side),
      label = side < 0 ? "Port" : "Starboard";
    const rename = (s: string) => prefix + s.slice(source.length);
    let witness: string | undefined, wallDetail: string | undefined;
    for (const m of template.meshes) {
      const surfaces = m.surfaces?.map((r) => ({
        ...r,
        part: rename(r.part),
        slot: parseLocalId(rename(r.slot), ""),
        ...(r.sourcePart && { sourcePart: rename(r.sourcePart) }),
      }));
      witness ??= surfaces?.find((r) => r.indexCount >= 3)?.part;
      if (side < 0 && lod === 0)
        wallDetail ??= surfaces?.find(
          (r) =>
            r.part.startsWith(prefix + ".cladding.north.left.") &&
            r.part.endsWith(".shoe-lens.seat"),
        )?.part;
      meshes.push({
        ...m,
        part: rename(m.part),
        fractureStatic: true,
        positions: mounted(m.positions, side, scale),
        // The donor's receiver is an upward local floor at zero, while both
        // installed decks are at the same negative Y beneath the ship. Share
        // one live plane: never sample a reflection from the world origin.
        ...(m.planarReflection && {
          planarReflection: {
            ...m.planarReflection,
            y: dockPoint(side, [0, m.planarReflection.y, 0], scale)[1],
          },
        }),
        ...(m.normals && { normals: mounted(m.normals, side, scale, true) }),
        ...(surfaces && { surfaces }),
        ...(!powered && (m.unlit || m.emission)
          ? { unlit: false, emission: 0, color: [0.18, 0.19, 0.2] as const }
          : {}),
      });
    }
    const lamp = template.lights[0];
    if (lamp && powered)
      lights.push({
        at: dockPoint(side, lamp.at, scale),
        color: lamp.color,
        range: lamp.range * scale,
        intensity: lamp.intensity * scale * scale,
        ...(lamp.beam && {
          beam: {
            ...lamp.beam,
            direction: [-lamp.beam.direction[0], lamp.beam.direction[1], -lamp.beam.direction[2]],
          },
        }),
      });
    if (!witness) continue;
    witnesses.push(witness);
    // Opposite shoulders reveal that these are two separate installations.
    cameras.push({
      id: "mb2-hangar-" + label.toLowerCase(),
      label: label + " MB2 hangar",
      description:
        "On the " + label.toLowerCase() + " deck, looking across the MB2 cargo and upper walks.",
      eye: dockPoint(side, [side * 8.6, 2.75, 2.1], scale),
      target: dockPoint(side, [-side * 3, 5.2, 32], scale),
      fov: 1.04,
      owners: [witness],
    });
    if (side < 0)
      cameras.push({
        id: "mb2-port-threshold",
        label: "Port hangar: inside the doorway",
        description:
          "Beside the port deck, looking along the wall cladding to the rounded opening and the shared keel well.",
        eye: dockPoint(side, [-12.65, 2.24, 14.7], scale),
        target: dockPoint(side, [-18.9, 4.15, 0.35], scale),
        fov: 0.98,
        owners: [witness],
      });
    // Only offer the close-up when the underlying reference-specific foot and
    // service panel actually exist at this detail level (never in the distant proxy).
    if (wallDetail)
      cameras.push({
        id: "mb2-port-wall",
        label: "Port hangar: wall detail",
        description:
          "At deck height, looking along the recessed panels, service covers and lit cast feet beside the port entrance.",
        eye: dockPoint(side, [-16.6, 1.56, 16.45], scale),
        target: dockPoint(side, [-21, 2.51, 8.6], scale),
        fov: 1.07,
        owners: [wallDetail],
      });
  }
  const whole = (v: Vec3): Vec3 => [v[0] * scale, v[1] * scale, v[2] * scale];
  if (witnesses.length === 2)
    cameras.unshift({
      id: "mb2-hangar-pair",
      label: "Ventral dock: both entrances",
      description:
        "From below the keel, looking aft at the paired open hangars in the inner bulkhead.",
      eye: whole([-16, -48, 42]),
      target: whole([0, -20, -50]),
      fov: 0.86,
      owners: witnesses,
    });
  return {
    ...exterior,
    meshes: [...exterior.meshes, ...meshes],
    cameraLocations: [...(exterior.cameraLocations ?? []), ...cameras],
    stage: {
      profile: "orbit",
      floor: "none",
      sky: "stars",
      ...exterior.stage,
      ...(lights.length && { lights }),
    },
    facts: { ...exterior.facts, "MB2 hangars": witnesses.length },
  };
}
