import {
  wearableBounds,
  type AssetPart,
  type AssetRig,
  type CharacterAppearanceTarget,
  type EquipmentAnchor,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { key, type Human } from "../human/parameters";
import { anatomy } from "../species/profiles";
import { traitsOf } from "../species/traits";

/** Appendages are independent of race labels. A horn sheath belongs to the
 * horn it coats, and a tail fin enlarges its tail's clearance, not the hips'. */
const growth = new Map<string, string>([
  [key("Tail"), "tail"],
  [key("DorsalFin"), "dorsalFin"],
  [key("Claw"), "claw"],
  [key("ear"), "ear"],
  [key("sweptHorn"), "horn"],
  [key("crownSpike"), "spike"],
  [key("cranialCrest"), "crest"],
  [key("scalpTendril"), "tendril"],
  [key("antenna"), "antenna"],
  [key("tusk"), "tusk"],
  [key("barbel"), "barbel"],
]);

/** Occupied part intervals are borrowed index views over the existing
 * validated buffers. No extra vertex pool or skin copy is allocated. */
export type BodyRanges = ReadonlyMap<string, readonly GalleryMesh[]>;

/**
 * @param parts - Logical hierarchy, including groups with no triangles.
 * @param ranges - Index ranges grouped by their exact semantic owner.
 * @param absolute - Stable datum in the same bind frame as the vertices.
 * @returns Conservative enclosing radii in metres for actual appendages.
 * An unrendered cap or detail never manufactures a visible appendage.
 */
function appendages(
  parts: ReadonlyMap<string, AssetPart>,
  ranges: BodyRanges,
  absolute: (id: string) => Vec3,
) {
  const families = new Map<string, { kind: string; meshes: GalleryMesh[] }>();
  for (const [id, draws] of ranges) {
    // Some growths, such as tail fins, have non-drawing groups between
    // the surface and its anatomical root. This pack's hierarchy is shallow.
    let part = parts.get(id);
    while (part && !growth.has(part.type) && part.parent) part = parts.get(part.parent);
    if (!part) continue;
    const kind = growth.get(part.type);
    if (!kind) continue;
    const family = families.get(part.id);
    if (family) family.meshes.push(...draws);
    else families.set(part.id, { kind, meshes: [...draws] });
  }
  return Array.from(families, ([id, { kind, meshes }]) => {
    const [x, y, z] = absolute(id);
    const b = wearableBounds(meshes);
    // Farthest AABB corner from this growth's own root. Unlike half of
    // its diagonal, this also encloses an off-centre or fully curled tail.
    const clearance = Math.hypot(
      Math.max(x - b.left, b.right - x),
      Math.max(y - b.bottom, b.top - y),
      Math.max(z - b.back, b.front - z),
    );
    return { id, kind, clearance };
  });
}

/**
 * @param identity - Caller-owned actor identity and actual phenotype family.
 * @param rig - Validated, unposed palette with absolute landmark positions.
 * @param anchors - Measured anatomical sockets in that same frame.
 * @param parts - Checked local hierarchy.
 * @param ranges - Per-owner index windows into this body's material batches.
 * @param regions - Named disjoint sets of physical owners at this LOD.
 * @param absolute - Resolve a construction datum to asset metres.
 * @param p - Resolved proportions. Never use raw species weights as morphs.
 * @returns The portable admission target. Axis-aligned bounds are ordered
 * [minX, minY, minZ, maxX, maxY, maxZ] in right-handed bind metres.
 */
export function appearanceTarget(
  identity: { instanceId: string; species: string },
  rig: AssetRig,
  anchors: Readonly<Record<string, EquipmentAnchor>>,
  parts: ReadonlyMap<string, AssetPart>,
  ranges: BodyRanges,
  regions: Readonly<Record<string, readonly string[]>>,
  absolute: (id: string) => Vec3,
  p: Human,
): CharacterAppearanceTarget {
  const features = appendages(parts, ranges, absolute);
  const channels = [
    ...anatomy,
    "femininity",
    "maturity",
    "asymmetry",
    "lidFold",
    "browArch",
  ] as const;
  const morphs = [
    ...channels.map((id) => ({ id: "body:" + id, value: p[id], min: 0, max: 1 })),
    ...Object.entries(traitsOf(p) ?? {}).map(([id, value]) => ({
      id: "body:" + id,
      value,
      min: 0,
      max: 1,
    })),
  ];
  return {
    instanceId: identity.instanceId,
    stature: p.height,
    rig: {
      family: "humanoid",
      version: 1,
      capabilities: ["skinning", "socket-attachments"],
      bones: Object.fromEntries(rig.joints.map(({ id }) => [id, id])),
      sockets: Object.fromEntries(
        Object.entries(anchors).map(([id, anchor]) => [
          id,
          { position: anchor.at, rotation: [0, 0, 0, 1] as const },
        ]),
      ),
    },
    morphs,
    morphology: {
      species: identity.species,
      tags: [...new Set(["biped", ...features.map(({ kind }) => kind)])],
      appendages: features,
      excludedRegions: [],
    },
    bodyRegions: Object.entries(regions).map(([id, ids]) => {
      const b = wearableBounds(ids.flatMap((part) => ranges.get(part) ?? []));
      return { id, visible: true, bounds: [b.left, b.bottom, b.back, b.right, b.top, b.front] };
    }),
  };
}
