/** Geometry-only offline adaptation. See the builder README. Daniel (DanielAndersson), Star Wars:
 * Nebulon B Frigate, CC-BY-4.0 https://creativecommons.org/licenses/by/4.0/
 * https://sketchfab.com/3d-models/star-wars-nebulon-b-frigate-1986f7b0dee647b3b2374eb80dbd1faf
 * Changes: metric correction, semantic labels, finish partitions, reduced distant detail.
 * Only original coordinates, normals and triangle indices are read. No donor image or UV. */
import { simplify } from "./simplify";
import { palette, standard, type Tone } from "../paint";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { readPinnedGlb } from "../../../../../../packages/asset-runtime/glb-container";
import { GlbGeometryReader } from "../../../../../../packages/asset-runtime/glb-geometry";
import { glbRecord } from "../../../../../../packages/asset-runtime/glb-fields";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";

export const digest = "e96fc10a0dff5c8e869ec7ce687863c1dc4d38eda8236327492419b362c09151";
export type Detail = "near" | "mid" | "far";
type Tuple = [number, number, number];
type SourceNode = { name: string; matrix?: number[]; mesh?: number; children?: number[] };
type SourcePrimitive = {
  attributes: { POSITION: number; NORMAL: number };
  indices: number;
  material: number;
  mode: number;
};
type Source = {
  nodes: SourceNode[];
  meshes: { name: string; primitives: SourcePrimitive[] }[];
  images: { bufferView: number }[];
};
export function check(condition: unknown, msg: string): asserts condition {
  if (!condition) throw Error(msg);
}
function get<T>(a: ArrayLike<T>, i: number): T {
  const item = a[i];
  check(item !== undefined, "Missing element " + i);
  return item;
}
const parts = [
  "bow.aerials",
  "spar",
  "stern",
  "stern.backing",
  "stern.tower",
  "stern.windows",
  "engines",
  "engines.lights",
  "engines.liner",
  "bow",
  "bow.hangar",
  "bow.recesses",
  "bow.dorsal",
  "bow.dorsal.windows",
  "stern.detail",
  "stern.hardware",
  "stern.outlets",
  "stern.intake",
  "bow.detail",
  "bow.windows",
  "bow.hardware",
  "shell.plating",
  "keel",
  "keel.hardware",
  "keel.glass",
  "stern.vanes",
  "bridge.crown",
  "bridge.crown.mount",
  "bridge.crown.tip",
] as const;
const coats: readonly Tone[] = [
  "plate",
  "conduit",
  "shell",
  "cavity",
  "plate",
  "glass",
  "conduit",
  "light",
  "collar",
  "shell",
  "shield",
  "collar",
  "shell",
  "glass",
  "plate",
  "collar",
  "glass",
  "cavity",
  "plate",
  "glass",
  "collar",
  "shell",
  "shell",
  "conduit",
  "glass",
  "shell",
  "shell",
  "collar",
  "collar",
];
// Drop only complete unneeded trim groups. Keep appendages and every original primary hull.
const nearOnly = new Set([27, 28]);
const close = new Set([14, 15, 20, 26]);
// Small windows and the thin black spar stay at full topology even at distance.
// Geometry budgets follow projected area, independently per authored group.
// The four plating colours are partitioned before simplification so that
// retained stripes never jump to a new panel as the camera moves.
const midBudget = new Map([
  [0, 590],
  [4, 1100],
  [6, 1690],
  [8, 310],
  [9, 980],
  [12, 1280],
  [14, 2100],
  [15, 265],
  [20, 132],
  [22, 4500],
  [23, 480],
  [25, 640],
]);
const farBudget = new Map([
  [0, 225],
  [4, 280],
  [6, 565],
  [8, 145],
  [9, 565],
  [12, 380],
  [22, 1190],
  [23, 130],
  [25, 184],
]);
type Geo = Required<Pick<GalleryMesh, "positions" | "normals" | "indices">>;
/** Topology grouping compares positions without welding the actual buffers. This
 * preserves split source normals even on adjacent plates with the same paint. */
function islands({ positions: q, indices: ix }: Geo) {
  const welded = new Map<string, number>(),
    head = new Int32Array(q.length / 3);
  for (let i = 0; i < head.length; i++) {
    const key = [0, 1, 2].map((k) => Math.round(get(q, 3 * i + k) * 1e4)).join("/");
    if (!welded.has(key)) welded.set(key, i);
    head[i] = welded.get(key) ?? i;
  }
  function root(i: number) {
    while (get(head, i) !== i) {
      head[i] = get(head, get(head, i));
      i = get(head, i);
    }
    return i;
  }
  for (let t = 0; t < ix.length; t += 3) {
    const r = root(get(ix, t));
    head[root(get(ix, t + 1))] = r;
    head[root(get(ix, t + 2))] = r;
  }
  const byIsland = new Map<number, number[]>();
  for (let t = 0; t < ix.length; t += 3) {
    const r = root(get(ix, t)),
      g = byIsland.get(r) ?? [];
    g.push(get(ix, t), get(ix, t + 1), get(ix, t + 2));
    byIsland.set(r, g);
  }
  return byIsland;
}
/** Changing stock must not allocate a whole extra hull per paint. */
function compact(source: Geo, set: number[]): Geo {
  const map = new Map<number, number>(),
    a: number[] = [],
    b: number[] = [];
  const indices = Uint32Array.from(set, (i) => {
    let to = map.get(i);
    if (to === undefined) {
      to = map.size;
      map.set(i, to);
      for (let k = 0; k < 3; k++) {
        a.push(get(source.positions, 3 * i + k));
        b.push(get(source.normals, 3 * i + k));
      }
    }
    return to;
  });
  return { positions: Float32Array.from(a), normals: Float32Array.from(b), indices };
}
// These IDs are *welded component roots* in the digest-pinned source,
// not offsets into a generated LOD. A single vertex-preserving collapse
// cannot retain a thin multi-part joint. Carry both complete contact
// chains and simplify only their surroundings, never add a proxy bridge.
const protectedRoots = new Map([
  // Roof shoe, diagonal column, brace, observation pod, cap, aerials.
  [4, [2631, 2585, 2164, 2678, 2537, 2240, 2312, 2384, 2456]],
  // Lower hull, transition, ledge, pad and the projecting keel tip.
  [22, [12283, 5792, 5678, 5726, 5750]],
]);
function reduce(source: Geo, budget: number, id: number): Geo {
  const keep = protectedRoots.get(id);
  if (!keep) return simplify(source, budget);
  const fixed: number[] = [],
    rest: number[] = [];
  const components = islands(source);
  check(
    keep.every((root) => components.has(root)),
    "Changed support ownership",
  );
  for (const [first, group] of components) {
    const bucket = keep.includes(first) ? fixed : rest;
    for (const index of group) bucket.push(index);
  }
  const stock = compact(source, fixed);
  const remainder = simplify(compact(source, rest), budget);
  const offset = stock.positions.length / 3;
  check(offset + remainder.positions.length / 3 <= 65535, "Support budget overflow");
  return {
    positions: Float32Array.from([...stock.positions, ...remainder.positions]),
    normals: Float32Array.from([...stock.normals, ...remainder.normals]),
    indices: Uint16Array.from([
      ...stock.indices,
      ...Array.from(remainder.indices, (i) => i + offset),
    ]),
  };
}
// Distant glazing is admitted with its original support. The little
// windows on the keel and spar have separate trim; dropping only the
// frame left a string of lights in empty space. Retain the two continuous
// broadside rows and their inset casings together, on both sides.
function distantWindows(source: Geo): Geo {
  const indices: number[] = [];
  for (const group of islands(source).values()) {
    if (
      group.every((i) => {
        const y = get(source.positions, i * 3 + 1),
          z = get(source.positions, i * 3 + 2);
        return y > -1 && y < 3 && z > 44 && z < 120;
      })
    )
      for (const index of group) indices.push(index);
  }
  check(indices.length > 0, "Lost broadside window assemblies");
  return compact(source, indices);
}
export async function modelFor(bytes: Uint8Array, level: Detail = "near", p = standard) {
  check(
    p.length >= 220 &&
      p.length <= 420 &&
      p.power >= 0 &&
      p.power <= 1 &&
      p.wear >= 0 &&
      p.wear <= 1,
    "Invalid settings",
  );
  const { metadata, binary } = await readPinnedGlb(bytes, digest, 3386716);
  const meta = glbRecord(metadata, "/");
  const doc = meta as unknown as Source;
  check(
    doc.nodes.length === 47 && doc.meshes.length === 29 && doc.images.length === 2,
    "Donor changed",
  );
  const reader = new GlbGeometryReader(meta, binary, { triangles: 63769, bytes: 2531652 });
  const scale = p.length / 598.65,
    coating = palette(p),
    meshes: GalleryMesh[] = [];

  const max: Tuple = [-Infinity, -Infinity, -Infinity],
    min: Tuple = [Infinity, Infinity, Infinity];
  let triangles = 0,
    rawTriangles = 0,
    sources = 0,
    lights = 0,
    keel = 0,
    plates = 0;
  function visit(n: number, base: Matrix) {
    const node = get(doc.nodes, n);
    const world = node.matrix ? Matrix.FromArray(node.matrix).multiply(base) : base;
    if (node.mesh !== undefined) {
      const id = node.mesh;
      if ((level !== "near" && nearOnly.has(id)) || (level === "far" && close.has(id))) return;
      const group = get(doc.meshes, id);
      check(group.name === node.name && group.primitives.length === 1, "Node changed");
      const prim = get(group.primitives, 0),
        { POSITION, NORMAL } = prim.attributes;
      const raw = reader.primitive({ ...prim, attributes: { POSITION, NORMAL } }, node.name);
      const { positions: q, normals: b, indices: ix } = raw;
      const inv = world.clone().invert().transpose(),
        v = new Vector3();
      for (let i = 0; i < q.length; i += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(
          get(q, i),
          get(q, i + 1),
          get(q, i + 2),
          world,
          v,
        );
        v.z -= 3.157; // Match the origin to the midway point between the extreme fore and aft vertices.
        v.scaleInPlace(scale).toArray(q, i);
        Vector3.TransformNormalFromFloatsToRef(get(b, i), get(b, i + 1), get(b, i + 2), inv, v)
          .normalize()
          .toArray(b, i);
      }
      const part = get(parts, id),
        coat = get(coats, id);
      sources++;
      rawTriangles += ix.length / 3;
      function put(name: string, tone: Tone, source: Geo) {
        const budget = (level === "mid" ? midBudget : farBudget).get(id);
        const target =
          id === 21
            ? level === "mid"
              ? Math.round(source.indices.length * 0.08)
              : tone === "accent"
                ? 118
                : 0
            : budget;
        if (level === "far" && target === 0) return;
        const g =
          level === "far" && (id === 18 || id === 19)
            ? distantWindows(source)
            : level === "near" || target === undefined
              ? source
              : reduce(source, target, id);
        triangles += g.indices.length / 3;
        if (id === 22) keel += g.indices.length / 3;
        for (let i = 0; i < g.positions.length; i += 3)
          for (const k of [0, 1, 2] as const) {
            const f = get(g.positions, i + k);
            max[k] = Math.max(max[k], f);
            min[k] = Math.min(min[k], f);
          }
        meshes.push({ ...g, ...coating[tone], part: name });
      }
      if (id === 7) {
        for (const group of islands(raw).values()) {
          check(group.length === 90, "Unexpected optical disk");
          put("drive." + lights++ + ".light", "light", compact(raw, group));
        }
      } else if (id === 21) {
        const byTone = new Map<Tone, number[]>();
        for (const [first, group] of islands(raw)) {
          const salt = Math.imul(first + 138, 0x9e3779b9) >>> 24;
          const tone: Tone =
            salt < 5 ? "accent" : salt < 34 ? "trim" : salt < 97 ? "plate" : "shell";
          const list = byTone.get(tone) ?? [];
          for (const i of group) list.push(i);
          byTone.set(tone, list);
          plates++;
        }
        for (const [tone, indices] of byTone) put(part + "." + tone, tone, compact(raw, indices));
      } else put(part, coat, { positions: q, normals: b, indices: ix });
    }
    for (const child of node.children ?? []) visit(child, world);
  }
  visit(0, Matrix.Identity());
  check(
    lights === 7 && (level === "near" ? keel === 12224 : keel > 100),
    "Missing lens or lower hull",
  );
  check(
    meshes.reduce((n, g) => n + g.indices.length, 0) === triangles * 3,
    "Partition dropped triangles",
  );
  const model: GalleryModel = {
    meshes,
    stage: { profile: "orbit" },
    presentation: "space",
    facts: {
      LOD: level,
      sourceTriangles: rawTriangles,
      triangles,
      source: "Daniel / DanielAndersson, CC-BY-4.0",
    },
  };
  return {
    model,
    report: { level, triangles, rawTriangles, sources, lights, keel, plates, min, max },
  };
}
