import { parseSymbol, type LocalId, type Vec3 } from "@scenurgy/contracts";
import type {
  AssetConstruction,
  AssetLod,
  AssetPart,
  GalleryValues,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { Article } from "./design";
import { at, local } from "./forge";
import { materialId, response, type Finish } from "./materials";

/** @param id - Stable physical part. @param material - Native draw finish.
 * @returns The same material/optical binding for a single streamed tier
 * and the full SDK inventory. Neither host needs the other tiers to derive it. */
export function homewareSlot(id: LocalId, material: Finish): SurfaceSlot {
  const [substance, , , , , opacity] = response(material);
  return {
    id,
    part: id,
    substance: parseSymbol("homeware:" + substance, "/homewares"),
    appearance: parseSymbol("homeware:" + material, "/homewares"),
    optical:
      opacity === undefined
        ? { kind: "opaque" }
        : { kind: "transmissive", transmittance: 1 - opacity },
  };
}

/** Optional preparation path. Gallery can ask directly for a coarse level
 * without paying for the others. A persistent host can instead pin budgets,
 * optically resolved slots and the common contact envelope before building. */
export function construct(article: Article, values: GalleryValues): AssetConstruction {
  const key = (id: string) => parseSymbol("homeware:" + id, "/homewares");
  const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
  const root = local("object");
  const parts: AssetPart[] = [{ id: root, pose, type: key(article.id) }];
  const slots = new Map<LocalId, SurfaceSlot>();
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const lods: AssetLod[] = [];
  for (const level of [0, 1, 2] as const) {
    const { geometry, model } = article.render(values, level);
    const exact = new Set<LocalId>();
    let maxBytes = 0;
    for (const [i, g] of geometry.entries()) {
      const m = materialId(at(model.meshes, i));

      for (const range of g.surfaces) {
        const id = range.slot;
        if (!slots.has(id)) {
          if (level > 0) throw Error("LOD invented a new semantic part: " + id);
          parts.push({ id, parent: root, pose, type: key(article.id + "." + id) });
          slots.set(id, homewareSlot(id, m));
        }
        if (slots.get(id)?.appearance !== key(m)) throw Error("LOD changed physical finish: " + id);
        exact.add(id);
      }
      for (let j = 0; j < g.positions.length; j += 3)
        for (const axis of [0, 1, 2] as const) {
          const v = atBuffer(g.positions, j + axis);
          min[axis] = Math.min(min[axis], v);
          max[axis] = Math.max(max[axis], v);
        }
      maxBytes += g.positions.byteLength + g.indices.byteLength + g.normals.byteLength;
    }
    // Conservative default: an omitted feature cannot move outside the envelope.
    // This is intentionally not a claim of measured pixel error or a fitted hull.
    const deviation =
      level === 0 ? 0 : Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    lods.push({
      level,
      maxBytes,
      maxTriangles: model.facts.Triangles,
      exactParts: [...exact],
      ports: [],
      deviation,
    });
  }
  const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const centre: Vec3 = [min[0] + size[0] / 2, min[1] + size[1] / 2, min[2] + size[2] / 2];
  return {
    schemaVersion: 1,
    parts,
    slots: [...slots.values()],
    attachments: [],
    supports: [],
    bounds: { min, max },
    accuracy: "conservative",
    colliders: [
      {
        id: local("envelope"),
        part: root,
        response: "solid",
        pose: { ...pose, position: centre },
        shape: { kind: "box", size },
      },
    ],
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("static-display") },
    lods,
  };
}
function atBuffer(array: Float32Array, i: number) {
  const value = array[i];
  if (value === undefined || !Number.isFinite(value)) throw Error("Invalid homeware coordinate");
  return value;
}
