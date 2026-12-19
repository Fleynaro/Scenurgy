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
import type { Draft, Finish, V, Shape } from "./houses/draft";
import { budget, local, slot, rotation, sub } from "./houses/mesh";
import { houses } from "./houses/symbols";
/** Architecture providers in distinct packs own their symbol namespaces.
 * Resolve at construction time so the same physical compiler can sign their
 * surfaces and site supports without silently borrowing Buildings pins. */
type Vocabulary = Pick<typeof houses, "key" | "paint"> & {
  readonly glazing?: (role: Finish) => boolean;
};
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

/** Static stock shared by multi-storey providers. Only the reference
 * survey contributes contacts and ports. No buffer enters durable state. */
export interface BuildingSurvey {
  /** Site-local, immutable after the survey is returned. */ readonly d: Draft;
  /** Public access positions in metres and yaw in radians. */
  readonly entries: readonly { readonly id: string; readonly position: V; readonly yaw: number }[];
  /** Gross usable floor area in square metres for nominal placement load. */ readonly area: number;
  /** Conservative contact strips, split before crossing vertical holes. */
  readonly bearings: readonly {
    readonly id: string;
    readonly center: V;
    readonly size: V;
    /** Optional stock orientation for pitched contacts. Horizontal strips keep identity. */
    readonly orientation?: LocalPose["rotation"];
  }[];
}

/** @param p - Admitted shell and its public opening width.
 * @param entry - Exact storey-local mouth after wing placement.
 * @param vocabulary - Owner of the entry contract.
 * @returns The same two folded leaves' clearance for SDK and embedded
 * stocks. Closed exterior editions must never advertise this capability. */
export function buildingEntry(
  p: {
    readonly interior: boolean;
    readonly doorWidth: number;
    readonly doorHeight?: number;
    readonly wallThickness: number;
  },
  { id, position, yaw }: BuildingSurvey["entries"][number],
  vocabulary: Vocabulary = houses,
): AttachmentPort {
  if (!p.interior) throw RangeError("Closed building has no access port");
  return {
    id: local(id),
    part: local("building"),
    version: 1,
    contract: vocabulary.key("entry"),
    required: true,
    tolerance: 0.001,
    pose: { position, rotation: rotation({ rotateY: yaw }) },
    clearance: {
      min: [-p.doorWidth / 2, 0, -p.wallThickness],
      max: [p.doorWidth / 2, p.doorHeight ?? 2.25, 0.12],
    },
  };
}

/** @param s - One emitted physical patch. @param p - Admitted optical wear.
 * @param material - Native finish-to-substance bindings.
 * @param vocabulary - Owning pack symbols (Buildings by default).
 * @returns The same slot in the three-tier SDK and the one-tier Site projection. */
export function buildingSlot(
  s: Shape,
  p: { readonly abandonment: number },
  material: Record<Finish, string>,
  vocabulary: Vocabulary = houses,
): SurfaceSlot {
  return {
    id: slot(s),
    part: local(s.id),
    appearance: vocabulary.paint(s.finish),
    substance: vocabulary.key(material[s.finish]),
    optical:
      (vocabulary.glazing?.(s.finish) ?? s.finish === "glass")
        ? { kind: "transmissive", transmittance: 0.81 - 0.53 * p.abandonment }
        : { kind: "opaque" },
  };
}

/** @param rootType - Registered local type of this complete building.
 * @param p - Physical access dimensions, in metres, plus condition parameters.
 * @param material - Per-role physical substances from the owning design.
 * @param sample - Generate stock for one requested LOD. Receives 0, 1 or 2.
 * @param vocabulary - Type, finish and support symbol owners for this pack.
 * @returns A stable hierarchy and contact set, plus per-level coverage and costs.
 * Keep all positions in the site frame until the parent datums are known. Coarser
 * schedules may delete surfaces but never introduce a new meaning for a slot. */
export function compileBuilding(
  rootType: string,
  p: {
    readonly interior: boolean;
    readonly doorWidth: number;
    /** Clear head height in metres. Existing folded portals use 2.25 m. */ readonly doorHeight?: number;
    readonly wallThickness: number;
    readonly abandonment: number;
  },
  material: Record<Finish, string>,
  sample: (level: number) => BuildingSurvey,
  vocabulary: Vocabulary = houses,
): AssetConstruction {
  const { key } = vocabulary;
  const { d: near, entries, area, bearings } = sample(0);
  const root = local("building");
  const parts: AssetPart[] = [
    { id: root, type: key(rootType), pose: { position: origin, rotation: identity } },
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
    if (!datum) throw Error("Unbound building collider " + id);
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
      throw Error("Conflicting building identity " + s.id);
    datums.set(s.id, datum);
    const id = slot(s);
    if (!seen.has(id)) {
      seen.add(id);
      slots.push(buildingSlot(s, p, material, vocabulary));
    }
    if (s.options.solid) solid(s.id, s.center, s.size, rotation(s.options));
  }
  for (const b of bearings) solid(b.id, b.center, b.size, b.orientation ?? identity);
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
    ? entries.map((entry) => buildingEntry(p, entry, vocabulary))
    : [];
  const ports = [site, ...attachments.map((a) => a.id)];
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const lods = [0, 1, 2].map((level) => {
    const d = level ? sample(level).d : near;
    include(d, min, max);
    const exact = new Set<string>();
    for (const s of d.shapes) {
      if (!seen.has(slot(s))) throw Error("Unprepared building slot " + slot(s));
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
