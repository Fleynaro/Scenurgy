import type { Instance, ProjectedMesh, XZ } from "../contracts";
import { PAGE_SIZE } from "../core";
import { PITCH } from "../terrain/fields";
import { offset, relative } from "./metric";

// These are optional shading coordinates, not new land. One crowded
// owner must never expend its render allowance remeshing every back garden.
const extraPageBytes = 16_384;
const limitFaces = 420;
const epsilon = 1e-6;
type Vertex = XZ & { index: number };
type SoilFace = readonly [Vertex, Vertex, Vertex];
type TurfFace = readonly [Vertex, Vertex, Vertex];
const cross = (a: XZ, b: XZ, p: XZ) =>
  (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);

/** Trim a convex turf outline to the cells of the already admitted soil
 * triangle. Keep counterclockwise (viewed from above) native turf winding. */
function intersect(outline: readonly XZ[], face: SoilFace) {
  let polygon = outline;
  const sign = Math.sign(cross(face[0], face[1], face[2]));
  for (let e = 0; e < 3; e += 1) {
    const a = face[e]!, b = face[(e + 1) % 3]!, next: XZ[] = [];
    let p = polygon.at(-1);
    if (!p) return [];
    let lead = sign * cross(a, b, p);
    for (const q of polygon) {
      const tail = sign * cross(a, b, q);
      if ((lead >= 0) !== (tail >= 0)) {
        const t = lead / (lead - tail);
        next.push({ x: p.x + t * (q.x - p.x), z: p.z + t * (q.z - p.z) });
      }
      if (tail >= 0) next.push(q);
      p = q;
      lead = tail;
    }
    polygon = next;
  }
  return polygon;
}

function taggedYard(item: Instance) {
  return item.classId === "public-paving" && item.providerId === "base.public-paving" &&
    item.params?.layout === "garden-home" && item.params.landing === 2.65 &&
    item.context?.region === "russia" &&
    (item.context.era === undefined || item.context.era === "modern") &&
    (item.context.urbanDetail ?? 1) > 0;
}

/** Cache only the triangles of this exact signed foreground owner's land.
 * Holes, distant fans and samples outside the crop never authorize lawn. */
function lookup(land: ProjectedMesh) {
  const p = land.positions, indices = land.indices, bins = new Map<number, SoilFace[]>();
  const span = PAGE_SIZE / PITCH;
  const keyOf = (x: number, z: number) => z * span + x;
  for (let i = 0; i < indices.length; i += 3) {
    const f = [0, 1, 2].map(j => {
      const index = Number(indices[i + j]);
      return { x: Number(p[index * 3]), z: Number(p[index * 3 + 2]), index };
    }) as [Vertex, Vertex, Vertex];
    const left = Math.min(...f.map(v => v.x)), right = Math.max(...f.map(v => v.x));
    const back = Math.min(...f.map(v => v.z)), front = Math.max(...f.map(v => v.z));
    if (left % PITCH !== 0 || back % PITCH !== 0 || right - left !== PITCH ||
      front - back !== PITCH || left < 0 || back < 0 || right > PAGE_SIZE || front > PAGE_SIZE ||
      Math.abs(cross(...f)) !== PITCH * PITCH) continue;
    const key = keyOf(left / PITCH, back / PITCH), list = bins.get(key) ?? [];
    list.push(f);
    bins.set(key, list);
  }
  return (x: number, z: number) => bins.get(keyOf(x, z)) ?? [];
}

/** Split the original lawn cap solely at colour/UV breaks. It may be flat
 * or already slightly graded. Intersect each signed lawn facet with the
 * native soil triangles, preserving both exact height fields at the join.
 * The original side, lower support and pick ID are not re-coloured. */
function pigmentTop(pad: Instance, source: ProjectedMesh, owner: Instance, ground: ProjectedMesh,
    cells: ReturnType<typeof lookup>, allowance: number) {
  const colours = ground.colors, stock = ground.surfaceMap;
  const ranges = source.surfaces;
  if (!colours || !stock || !source.colors || source.surfaceMap || source.skin || source.flow ||
    source.indices.length < 36 || source.indices.length > limitFaces * 3 || !ranges?.length || ranges.some(s => s.part !== source.part)) return;
  const p = source.positions, horizontal = [Infinity, -Infinity, Infinity, -Infinity];
  let lowY = Infinity, highY = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = Number(p[i]), z = Number(p[i + 2]);
    horizontal[0] = Math.min(horizontal[0]!, x);
    horizontal[1] = Math.max(horizontal[1]!, x);
    horizontal[2] = Math.min(horizontal[2]!, z);
    horizontal[3] = Math.max(horizontal[3]!, z);
    highY = Math.max(highY, Number(p[i + 1]));
  }
  const [a,b,c,d] = horizontal as [number, number, number, number];
  const expected = (b - a) * (d - c);
  let witnessArea = 0;
  const skirt: number[] = [], facets: TurfFace[] = [];
  const toPage = (x: number, z: number) => {
    const q = offset(pad.at, pad.yaw, x, z);
    return { x: q.x - owner.at.x, z: q.z - owner.at.z };
  };
  for (let i = 0; i < source.indices.length; i += 3) {
    const keys = [Number(source.indices[i]), Number(source.indices[i + 1]), Number(source.indices[i + 2])];
    const f = keys.map(k => ({ x: Number(p[k * 3]), z: Number(p[k * 3 + 2]), index: k })) as [Vertex, Vertex, Vertex];
    const area = -cross(...f) * .5;
    if (area > epsilon) {
      witnessArea += area;
      facets.push(f.map(q => ({ ...toPage(q.x, q.z), index: q.index })) as [Vertex, Vertex, Vertex]);
      for (const k of keys) lowY = Math.min(lowY, Number(p[k * 3 + 1]));
    } else skirt.push(...keys);
  }
  const flat = highY - lowY < epsilon;
  if (facets.length < 2 || !skirt.length || expected < 35 ||
      Math.abs(witnessArea - expected) > .001 || (!flat && !source.normals)) return;
  const outline = [toPage(a,c), toPage(a,d), toPage(b,d), toPage(b,c)];
  const left = Math.min(...outline.map(v => v.x)), right = Math.max(...outline.map(v => v.x));
  const back = Math.min(...outline.map(v => v.z)), front = Math.max(...outline.map(v => v.z));
  if (left < 0 || right > PAGE_SIZE || back < 0 || front > PAGE_SIZE ||
      (right - left) * (front - back) > 1600) return;

  const coords: number[] = [], normals: number[] = [], rgb: number[] = [], uv: number[] = [], indices: number[] = [];
  const points = new Map<string, number>();
  const point = (q: XZ, f: SoilFace, det: number, shape?: TurfFace) => {
    let y = highY, nx = 0, ny = 1, nz = 0;
    if (shape && source.normals) {
      const [a, b, c] = shape, detShape = cross(a, b, c);
      const i = cross(b, c, q) / detShape, j = cross(c, a, q) / detShape;
      const t = 1 - i - j;
      const barycentric = (data: ArrayLike<number>, k: number) => i * Number(data[a.index * 3 + k]) +
        j * Number(data[b.index * 3 + k]) + t * Number(data[c.index * 3 + k]);
      y = barycentric(p, 1);
      nx = barycentric(source.normals, 0);
      ny = barycentric(source.normals, 1);
      nz = barycentric(source.normals, 2);
    }
    const key = Math.round(q.x * 1e6) + ":" + Math.round(q.z * 1e6) + ":" + Math.round(y * 1e6);
    const existing = points.get(key);
    if (existing !== undefined) return existing;
    const k = coords.length / 3;
    points.set(key, k);
    const local = relative(pad.at, pad.yaw, { x: q.x + owner.at.x, z: q.z + owner.at.z });
    coords.push(local.x, y, local.z);
    normals.push(nx, ny, nz);
    const w = cross(f[1], f[2], q) / det, v = cross(f[2], f[0], q) / det, t = 1 - w - v;
    const interpolate = (stream: ArrayLike<number>, stride: number, slot: number) =>
      w * Number(stream[f[0].index * stride + slot]) +
      v * Number(stream[f[1].index * stride + slot]) +
      t * Number(stream[f[2].index * stride + slot]);
    rgb.push(interpolate(colours, 4, 0), interpolate(colours, 4, 1), interpolate(colours, 4, 2), 1);
    uv.push(interpolate(stock.uv, 2, 0), interpolate(stock.uv, 2, 1));
    return k;
  };
  let covered = 0;
  const fragments = (polygon: readonly XZ[], shape?: TurfFace) => {
    const left = Math.min(...polygon.map(u => u.x)), right = Math.max(...polygon.map(u => u.x));
    const back = Math.min(...polygon.map(u => u.z)), front = Math.max(...polygon.map(u => u.z));
    for (let z = Math.floor(back / PITCH); z < Math.ceil(front / PITCH); z++) {
      for (let x = Math.floor(left / PITCH); x < Math.ceil(right / PITCH); x++) {
        for (const f of cells(x,z)) {
          const clipped = intersect(polygon, f), origin = clipped[0];
          if (!origin) continue;
          const det = cross(...f);
          for (let j = 1; j + 1 < clipped.length; j++) {
            const u = clipped[j]!, v = clipped[j + 1]!;
            const area = -cross(origin,u,v) * .5;
            if (area < epsilon) continue;
            covered += area;
            indices.push(point(origin,f,det,shape),point(u,f,det,shape),point(v,f,det,shape));
          }
          if (indices.length > limitFaces * 3 || 16 * coords.length + 2 * indices.length > allowance) return false;
        }
      }
    }
    return true;
  };
  if (flat) {
    if (!fragments(outline)) return;
  } else {
    // The surveyed rear grade subdivides the whole rectangular cap for
    // indexed continuity, but all inboard rows are still one level plane.
    // Reuse that plane's corners for pigment instead of repeatedly crossing
    // its harmless interior grid. The sloping triangles stay independent.
    const plate = facets.filter(f => source.normals && f.every(({ index }) =>
      Math.abs(Number(p[index * 3 + 1]) - highY) < epsilon &&
      Math.abs(Number(source.normals?.[index * 3])) < epsilon &&
      Math.abs(Number(source.normals?.[index * 3 + 1]) - 1) < epsilon &&
      Math.abs(Number(source.normals?.[index * 3 + 2])) < epsilon));
    const patches = new Set<TurfFace>();
    if (plate.length) {
      const points = plate.flat();
      const x = points.map(q => Number(p[q.index * 3]));
      const z = points.map(q => Number(p[q.index * 3 + 2]));
      const minX = Math.min(...x), maxX = Math.max(...x), minZ = Math.min(...z), maxZ = Math.max(...z);
      const area = plate.reduce((n,f)=>n - cross(...f) / 2, 0);
      if (Math.abs(area - (maxX - minX) * (maxZ - minZ)) < .001) {
        if (!fragments([toPage(minX,minZ),toPage(minX,maxZ),toPage(maxX,maxZ),toPage(maxX,minZ)])) return;
        for (const f of plate) patches.add(f);
      }
    }
    for (const f of facets) if (!patches.has(f) && !fragments(f, f)) return;
  }
  if (Math.abs(covered - expected) > .002 || indices.length < 9 || indices.length > limitFaces * 3) return;
  const cost = 4 * (coords.length + normals.length + rgb.length + uv.length) + 2 * indices.length;
  if (cost > allowance) return;
  const face = ranges[0]!;
  const lower: ProjectedMesh = { ...source, indices: new Uint16Array(skirt),
    surfaces: [{ ...face, firstIndex: 0, indexCount: skirt.length }] };
  const top: ProjectedMesh = {
    ...source, color: ground.color, groundProfile: "soil", positions: new Float32Array(coords),
    normals: new Float32Array(normals), colors: new Float32Array(rgb), indices: new Uint16Array(indices),
    surfaces: [{ ...face, firstIndex: 0, indexCount: indices.length }],
    surfaceMap: { ...stock, uv: new Float32Array(uv) },
  };
  return { lower, top, cost };
}

/** Far foreground only: share the existing material. Shape, support,
 * courtyards, entries and all Near/Mid meshes are owned by the original
 * programme. Unrelated authored paving never receives this refinement. */
export function farGardenPigment(
  instances: readonly Instance[], native: readonly Instance[], terrain: Instance,
): readonly Instance[] {
  const ground = terrain.meshes.find(m => m.part === "terrain" && m.material === "soil");
  if (!ground?.surfaceMap || !ground.colors || ground.groundProfile !== "soil" ||
      terrain.yaw !== 0 || terrain.at.y !== 0) return instances;
  const signed = new Set(native.filter(taggedYard).map(i => i.id));
  if (!signed.size) return instances;
  const cells = lookup(ground);
  let available = extraPageBytes;
  const result = instances.map(item => {
    if (!signed.has(item.id) || available <= 0) return item;
    const r = item.meshes.findIndex(m => m.part === "lawn0" && m.material === "garden-soil");
    const original = item.meshes[r];
    if (!original) return item;
    const replacement = pigmentTop(item, original, terrain, ground, cells, available);
    if (!replacement) return item;
    available -= replacement.cost;
    return { ...item, meshes: item.meshes.flatMap((m,i) => i === r
      ? [replacement.lower, replacement.top] : [m]) };
  });
  return available === extraPageBytes ? instances : result;
}
