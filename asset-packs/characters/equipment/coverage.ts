import {
  applyPose,
  canonicalWearableSlots,
  type GalleryMesh,
  type AssetConstruction,
  type AssetPart,
  type AssetRig,
  type EquipmentAnchor,
  type EquipmentBody,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { cornea } from "../human/head/apertures";
import { Face } from "../human/head/frame";
import { key, type Human } from "../human/parameters";
import { traitsOf } from "../species/traits";
import { crownTypes } from "../species/vocabulary";

import { appearanceTarget } from "./target";

/** Stable local construction roots, not material names. A foot is a group;
 * its instep, every toe and each optional claw inherit that region. */
const roots = new Set([
  "head",
  "neck",
  "chest",
  "abdomen",
  "pelvis",
  ...["left", "right"].flatMap((side) =>
    ["UpperArm", "Forearm", "Hand", "Thigh", "Shin", "Foot"].map((bone) => side + bone),
  ),
]);

/** A headpiece can manage facial hair, long locks and horns separately from
 * the skull. Face paint, eyes and lips remain owned by the face beneath them.
 * Keep whiskers with the other facial appendages, not the face envelope. */
const byType = new Map<string, string>([
  [key("hair"), "hair"],
  [key("facialHair"), "beard"],
  [key("ear"), "ears"],
  [key("Tail"), "tail"],
  [key("DorsalFin"), "dorsalFin"],
  [key("whisker"), "crown"],
  ...crownTypes.map((type) => [key(type), "crown"] as const),
]);

/**
 * @param model - Validated neutral geometry for just one detail level.
 * @param construction - Same job's checked hierarchy, including non-drawing groups.
 * @param p - Resolved anatomical proportions; never raw inheritance weights.
 * @param level - Actual tessellation level.
 * @param identity - Actor identity and ancestry descriptor for admission.
 * @returns A worker-local view retaining the original skin, morphs and rig.
 * Region discovery visits surface ranges, not vertices or all levels of a mesh.
 * Only those exact ranges are measured for the admission target.
 */
export function bindBody(
  model: GalleryModel,
  construction: AssetConstruction,
  p: Human,
  level: number,
  identity: { instanceId: string; species: string },
): EquipmentBody {
  const { rig } = model;
  if (!rig || !rig.stature || rig.stature !== p.height)
    throw Error("The character equipment adapter requires a matching motion rig");

  // Parent order is not part of the SDK contract. Memoising each walk keeps
  // the cost linear even when many digit or ornament slots share one parent.
  const parts = new Map<string, AssetPart>(construction.parts.map((part) => [part.id, part]));
  const owners = new Map<string, string>();
  /** @param id - Exact construction owner. @returns Nearest anatomical cut.
   * The SDK already checked this hierarchy for cycles and dangling parents. */
  function owner(id: string): string {
    const cached = owners.get(id);
    if (cached) return cached;
    const part = parts.get(id);
    if (!part) throw Error("Missing equipment part " + id);
    const region =
      byType.get(part.type) ?? (roots.has(id) ? id : part.parent && owner(part.parent));
    if (!region) throw Error("No equipment region for " + id);
    owners.set(id, region);
    return region;
  }

  const ranges = new Map<string, GalleryMesh[]>();
  const members = new Map<string, Set<string>>();
  /** @param id - One rendered range owner, not its batched common ancestor.
   * @param draw - Borrowed view with exactly the indices of this owner.
   * A part with disjoint ranges still occurs exactly once in a region. */
  function include(id: string, draw: GalleryMesh) {
    const windows = ranges.get(id);
    if (windows) windows.push(draw);
    else ranges.set(id, [draw]);
    const region = owner(id);
    let set = members.get(region);
    if (!set) members.set(region, (set = new Set()));
    set.add(id);
  }
  for (const mesh of model.meshes) {
    if (!mesh.skin || !mesh.normals) throw Error("Missing character skin or normals");
    if (mesh.surfaces) {
      for (const { part, firstIndex, indexCount } of mesh.surfaces) {
        include(part, {
          part,
          material: mesh.material,
          color: mesh.color,
          positions: mesh.positions,
          indices: mesh.indices.subarray(firstIndex, firstIndex + indexCount),
        });
      }
    } else include(mesh.part, mesh);
  }
  for (const region of roots) {
    if (!members.has(region)) throw Error("Missing neutral body surface " + region);
  }
  const regions = Object.fromEntries(Array.from(members, ([region, ids]) => [region, [...ids]]));
  /** @param id - Construction datum. @returns Its origin in asset metres. */
  function absolute(id: string): Vec3 {
    let at: Vec3 = [0, 0, 0];
    for (let current: string | undefined = id; current !== undefined; ) {
      const part = parts.get(current);
      if (!part) throw Error("Missing anatomical datum " + current);
      at = applyPose(at, part.pose);
      current = part.parent;
    }
    return at;
  }
  const sockets = anchors(rig, absolute, p);
  return {
    target: appearanceTarget(identity, rig, sockets, parts, ranges, regions, absolute, p),
    model: { ...model, rig },
    level,
    slots: canonicalWearableSlots
      .map(({ id }) => id)
      .filter((id) => id !== "body:tail" || members.has("tail")),
    regions,
    anchors: sockets,
    // Project resolved controls, not ancestry labels or the private chart
    // symbol. Keeping these as plain data also supports structured cloning.
    traits: { ...Object.fromEntries(Object.entries(p)), ...traitsOf(p) },
  };
}

/**
 * @param rig - Palette shared with every material at the selected LOD.
 * @param absolute - Resolve a part origin in the asset bind frame.
 * @param p - The very same sculpt used for the eye and ear surfaces.
 * @returns Absolute right-handed bind-space anchors. No fixed head width,
 * inverse global scale, mesh sample ordinal or pose time enters a socket.
 */
function anchors(rig: AssetRig, absolute: (id: string) => Vec3, p: Human) {
  const result: Record<string, EquipmentAnchor> = Object.fromEntries(
    rig.joints.map(({ id, at }) => [id, { joint: id, at }]),
  );
  // 110 is the eye latitude in the 230 mm sculpt, not a fixed world
  // distance. Evaluate the actual eye chart to account for wider orbits
  // and muzzle projection. The iris datum's raw u is not a physical X.
  const f = new Face(p);
  const latitude = 110;
  for (const [side, sign] of [
    ["left", 1],
    ["right", -1],
  ] as const) {
    const x = f.skin(sign * f.eye, latitude)[0];
    result[side + "Eye"] = {
      joint: "head",
      at: f.pos([x, latitude, cornea(f, f.eye, latitude)]),
    };
    result[side + "Ear"] = { joint: "head", at: absolute("ear." + side) };
  }
  result.nose = { joint: "head", at: absolute("nose") };
  return result;
}
