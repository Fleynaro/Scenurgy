import { frontage, type HouseCanopyReserve } from "./frontage";
import { rotateVector } from "@scenurgy/asset-sdk";
import type {
  AssetBounds,
  AttachmentPort,
  AssetConstruction,
  AssetPart,
  ColliderRecipe,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { Draft, type V, type Shape } from "./draft";
import { annex } from "./annex";
import { facade } from "./facade";
import { interior } from "./interior";
import { roof } from "./roof";
import { terraces } from "./terraces";
import { substances } from "./materials";
import { houses } from "./symbols";
import { budget, local, rotation, slot, sub } from "./mesh";
import type { House } from "./parameters";

/** @param p - Resolved controls. @param variation - Addressable decoration seed.
 * @param extended - False only for the original pinned 1.0 envelope.
 * @param level - Requested representation. @param reserve - Exact canopy stock envelope.
 * @param entryX - Signed ground-floor cut in metres for a measured open plate.
 * @returns One transient measured draft. */
export function survey(
  p: House,
  variation: number,
  level: number,
  extended = true,
  reserve?: HouseCanopyReserve,
  entryX = 0,
  interactive = false,
) {
  const d = new Draft(level, variation, interactive);
  terraces(d, p);
  annex(d, p);
  facade(d, p, entryX);
  roof(d, p);
  if (extended) frontage(d, p, reserve);
  if (p.interior && level === 0) interior(d, p);
  return d;
}
const identity: LocalPose["rotation"] = [0, 0, 0, 1];
const origin: V = [0, 0, 0];
const axes = [0, 1, 2] as const;

/** @param d - A single representation. @param min - Expanding minimum. @param max - Expanding maximum.
 * A rotated box has projection radius |R| times its half-sizes. This measures even
 * inclined rafters without allocating render buffers or sampling the room interior. */
function include(d: Draft, min: number[], max: number[]) {
  for (const s of d.shapes) {
    if (s.points) {
      for (const point of s.points)
        for (const i of axes) {
          min[i] = Math.min(min[i] ?? Infinity, point[i]);
          max[i] = Math.max(max[i] ?? -Infinity, point[i]);
        }
      continue;
    }
    const q = rotation(s.options);
    const a = rotateVector([s.size[0], 0, 0], q),
      b = rotateVector([0, s.size[1], 0], q),
      c = rotateVector([0, 0, s.size[2]], q);
    for (const i of axes) {
      const r = (Math.abs(a[i]) + Math.abs(b[i]) + Math.abs(c[i])) / 2;
      min[i] = Math.min(min[i] ?? Infinity, s.center[i] - r);
      max[i] = Math.max(max[i] ?? -Infinity, s.center[i] + r);
    }
  }
}

/** @param p - Native controls after admission. @param symbols - Exact edition.
 * @param entryX - The station used when the corresponding façade was cut.
 * @returns The same root-local port for SDK inventories and provider composition.
 * A folded leaf, not a bounding-box estimate, makes this port available. */
export function houseEntry(p: House, symbols = houses, entryX = 0): AttachmentPort {
  if (!p.interior) throw RangeError("A closed façade has no walkable entry");
  return {
    id: local("entrance"),
    part: local("house"),
    contract: symbols.key("entry"),
    version: 1,
    required: true,
    tolerance: 0.001,
    pose: { position: [entryX, p.plinth, p.depth / 2], rotation: identity },
    clearance: { min: [-p.doorWidth / 2, 0, -0.24], max: [p.doorWidth / 2, 2.25, 0.24] },
  };
}

/** @param s - Current physical member. @param p - Resolved recipe.
 * @param material - Same native substrate table for the current survey.
 * @param symbols - Pack edition. @returns Exact optical role without
 * constructing unrequested LODs or transient interior collider inventories. */
export function houseSlot(
  s: Shape,
  p: House,
  material: ReturnType<typeof substances>,
  symbols = houses,
): SurfaceSlot {
  return {
    id: slot(s),
    part: local(s.id),
    appearance: symbols.paint(s.finish),
    substance: symbols.key(material[s.finish]),
    optical:
      s.finish === "glass"
        ? { kind: "transmissive", transmittance: 0.79 - 0.48 * p.abandonment }
        : { kind: "opaque" },
  };
}

/** @param p - Complete normalized controls. @param variation - Feature-keyed variation.
 * @param extended - Use the same pinned frontage algorithm for every measured LOD.
 * @param symbols - Vocabulary of the pinned edition, including all optical and support contracts.
 * @param reserve - The same native canopy envelope for every visual tier and collider.
 * @returns A stable description shared by all residency levels. The survey records
 * possible optical targets and static stock once. No positions/normals/index streams
 * or renderer resources are built until the worker receives a specific demand. */
export function construction(
  p: House,
  variation: number,
  extended = true,
  symbols = houses,
  reserve?: HouseCanopyReserve,
): AssetConstruction {
  const { key } = symbols;
  const near = survey(p, variation, 0, extended, reserve);
  const material = substances(p);
  const parts: AssetPart[] = [
    { id: local("house"), type: key("House"), pose: { position: origin, rotation: identity } },
  ];
  const slots: SurfaceSlot[] = [],
    colliders: ColliderRecipe[] = [];
  const datums = new Map(near.groups);
  const seen = new Set<string>(),
    solidCount = new Map<string, number>();
  for (const s of near.shapes) {
    // A casing can have several lengths of stock. Anchor that one feature to
    // its first length, then express all its solids relative to that point.
    const parent = s.options.parent ?? "house";
    const datum = datums.get(s.id) ?? { type: s.type, position: s.center, parent };
    if (datum.type !== s.type || datum.parent !== parent)
      throw Error("Conflicting house part " + s.id);
    datums.set(s.id, datum);
    const id = slot(s);
    if (!seen.has(id)) {
      seen.add(id);
      slots.push(houseSlot(s, p, material, symbols));
    }
    if (s.options.solid) {
      const index = solidCount.get(s.id) ?? 0;
      solidCount.set(s.id, index + 1);
      colliders.push({
        id: local(index === 0 ? s.id : s.id + ".solid" + String(index)),
        part: local(s.id),
        response: "solid",
        pose: { position: sub(s.center, datum.position), rotation: rotation(s.options) },
        shape: { kind: "box", size: s.size },
      });
    }
  }
  for (const [id, datum] of datums) {
    const parent = datum.parent === "house" ? origin : datums.get(datum.parent)?.position;
    if (!parent) throw Error("Missing parent " + datum.parent + " of " + id);
    parts.push({
      id: local(id),
      parent: local(datum.parent),
      type: key(datum.type),
      pose: { position: sub(datum.position, parent), rotation: identity },
    });
  }
  // The datum load is a placement allowance (5 kN per square metre of storey),
  // not a structural calculation. The entrance contract reserves its clear throat
  // from the exterior to the interior plaster face at the finished floor elevation.
  const site = local("site"),
    door = local("entrance");
  const ports = p.interior ? [site, door] : [site];
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const lods = [0, 1, 2].map((level) => {
    const d = level === 0 ? near : survey(p, variation, level, extended, reserve);
    include(d, min, max);
    const exact = new Set<string>();
    for (const shape of d.shapes) {
      if (!seen.has(slot(shape))) throw Error("Unprepared house slot " + slot(shape));
      exact.add(shape.id);
    }
    // Upper bound for removed interior points is the diagonal of the envelope,
    // not a centimetre-scale assertion inferred from the outside trim alone.
    return {
      level,
      deviation: level === 0 ? 0 : Math.hypot(...sub(max, min)),
      ports,
      exactParts: Array.from(exact, local),
      ...budget(d),
    };
  });
  const bounds: AssetBounds = { min, max };
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds,
    parts,
    slots,
    colliders,
    lods,
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("fixedArchitecture") },
    supports: [
      {
        id: site,
        part: local("house"),
        pose: { position: origin, rotation: identity },
        contract: key("levelSite"),
        mode: "requiresSupport",
        loadNewtons:
          5000 *
          (p.width * p.depth * p.floors +
            (p.annex === "none" ? 0 : p.annexWidth * p.depth * p.annexDepth)),
        version: 1,
        tolerance: 0.001,
        required: true,
      },
    ],
    attachments: p.interior ? [houseEntry(p, symbols)] : [],
  };
}
