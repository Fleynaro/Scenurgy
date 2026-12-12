import { rotateVector } from "@scenurgy/asset-sdk";
import type {
  AssetBounds,
  AssetConstruction,
  AssetPart,
  ColliderRecipe,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { Draft, V } from "../houses/draft";
import { budget, local, slot, rotation, sub } from "../houses/mesh";
import { houses } from "../houses/symbols";
import { substances } from "./materials";
import type { Apartment } from "./parameters";
import { survey } from "./survey";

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

/** @param p - Checked recipe. @param variation - Feature-local root seed.
 * @param signal - Optional cancellation between floors or surveys.
 * @returns A single stable hierarchy, contact set and port inventory for all LODs.
 * Only the reference survey supplies contacts. The two cheaper schedules contribute
 * measured costs, coverage and the union of bounds, never GPU buffers. */
export function construction(
  p: Apartment,
  variation: number,
  signal?: AbortSignal,
): AssetConstruction {
  const { key, paint } = houses;
  const { d: near, entries, area, bearings } = survey(p, variation, 0, 0, signal);
  const material = substances(p);
  const root = local("building");
  const parts: AssetPart[] = [
    { id: root, type: key("ApartmentBuilding"), pose: { position: origin, rotation: identity } },
  ];
  const slots: SurfaceSlot[] = [],
    colliders: ColliderRecipe[] = [];
  const datums = new Map(near.groups);
  const seen = new Set<string>(),
    counts = new Map<string, number>();
  /** @param id - The same part may own a split wall or several discontinuous floor strips.
   * @param center - Asset-space box centre. @param size - Local full extents in metres.
   * @param orientation - Stock orientation in asset coordinates. Part axes remain
   * parallel to the asset axes, so offsets need only a translation here. */
  function solid(id: string, center: V, size: V, orientation: LocalPose["rotation"]) {
    const datum = datums.get(id);
    if (!datum) throw Error("Unbound apartment collider " + id);
    const index = counts.get(id) ?? 0;
    counts.set(id, index + 1);
    colliders.push({
      id: local(id + ".c" + String(index)),
      part: local(id),
      response: "solid",
      pose: { position: sub(center, datum.position), rotation: orientation },
      shape: { kind: "box", size },
    });
  }
  for (const s of near.shapes) {
    const parent = s.options.parent ?? "building";
    const datum = datums.get(s.id) ?? { type: s.type, parent, position: s.center };
    if (datum.type !== s.type || datum.parent !== parent)
      throw Error("Conflicting apartment identity " + s.id);
    datums.set(s.id, datum);
    const id = slot(s);
    if (!seen.has(id)) {
      seen.add(id);
      slots.push({
        id,
        part: local(s.id),
        appearance: paint(s.finish),
        substance: key(material[s.finish]),
        optical:
          s.finish === "glass"
            ? { kind: "transmissive", transmittance: 0.81 - 0.53 * p.abandonment }
            : { kind: "opaque" },
      });
    }
    if (s.options.solid) solid(s.id, s.center, s.size, rotation(s.options));
  }
  for (const b of bearings) solid(b.id, b.center, b.size, identity);
  for (const [id, g] of datums) {
    const at = g.parent === root ? origin : datums.get(g.parent)?.position;
    if (!at) throw Error("Missing owner " + g.parent + " of " + id);
    parts.push({
      id: local(id),
      type: key(g.type),
      parent: local(g.parent),
      pose: { position: sub(g.position, at), rotation: identity },
    });
  }
  const site = local("site");
  const attachments: AssetConstruction["attachments"] = p.interior
    ? entries.map(({ id, position, yaw }) => ({
        id: local(id),
        part: root,
        version: 1,
        contract: key("entry"),
        required: true,
        tolerance: 0.001,
        pose: { position, rotation: rotation({ rotateY: yaw }) },
        clearance: {
          min: [-p.doorWidth / 2, 0, -p.wallThickness],
          max: [p.doorWidth / 2, 2.25, 0.12],
        },
      }))
    : [];
  const ports = [site, ...attachments.map((a) => a.id)];
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const lods = [0, 1, 2].map((level) => {
    const d = level ? survey(p, variation, level, 0, signal).d : near;
    include(d, min, max);
    const exact = new Set<string>();
    for (const s of d.shapes) {
      if (!seen.has(slot(s))) throw Error("Unprepared apartment slot " + slot(s));
      exact.add(s.id);
    }
    return {
      level,
      ports,
      exactParts: Array.from(exact, local),
      deviation: level ? Math.hypot(...sub(max, min)) : 0,
      ...budget(d),
    };
  });
  const bounds: AssetBounds = { min, max };
  // Use the same nominal 5 kN/m² placement allowance as Houses. Charge each
  // actual inner polygon, including setbacks, instead of a bounding courtyard.
  return {
    schemaVersion: 1,
    bounds,
    accuracy: "conservative",
    parts,
    slots,
    colliders,
    attachments,
    lods,
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("fixedArchitecture") },
    supports: [
      {
        id: site,
        part: root,
        version: 1,
        contract: key("levelSite"),
        pose: { position: origin, rotation: identity },
        mode: "requiresSupport",
        required: true,
        tolerance: 0.001,
        loadNewtons: 5000 * area,
      },
    ],
  };
}
