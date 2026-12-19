import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Bounds, XYZ, XZ } from "../../contracts";
import { boundsOf, pointInPolygon } from "../../core";
import { touches } from "../../core/spatial";
import { cut, offset } from "../metric";

export const add = (a: XZ, b: XZ, n = 1): XZ => ({ x: a.x + n * b.x, z: a.z + n * b.z });
export const delta = (a: XZ, b: XZ) => add(a, b, -1);
export const dot = (a: XZ, b: XZ) => a.x * b.x + a.z * b.z;
export const right = (a: XZ): XZ => ({ x: a.z, z: -a.x });
export const unit = (a: XZ): XZ => {
  const length = Math.hypot(a.x,a.z);
  return length ? { x: a.x / length, z: a.z / length } : { x: 0, z: 0 };
};

export type GroundFace = { readonly vertices: readonly [XYZ, XYZ, XYZ]; readonly bounds: Bounds };
export type Edge = readonly [XYZ, XYZ];

const determinant = (a: XZ,b: XZ,c: XZ) =>
  (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);

/** @param meshes - Already computed native stocks, never a plot inference.
 * @param at - Exact owner transform, relative mesh Y is added at projection.
 * @param yaw - Native heading in radians.
 * @param materials - Deliberate allowlist of either the hard or soft layer.
 * @returns Upward indexed sheets. Walls, toes and paint cannot become landings. */
export function walkFaces(meshes: readonly Pick<GalleryMesh, "material" | "positions" | "indices">[], at: XYZ, yaw: number, materials: readonly string[]) {
  const faces: GroundFace[] = [];
  for (const m of meshes) {
    if (!materials.includes(m.material)) continue;
    const p = (i: number): XYZ => {
      const a = Number(m.indices[i]) * 3;
      return { ...offset(at,yaw,Number(m.positions[a]),Number(m.positions[a+2])),
        y: at.y + Number(m.positions[a+1]) };
    };
    for (let i=0;i<m.indices.length;i+=3) {
      const a=p(i),b=p(i+1),c=p(i+2);
      if (determinant(a,b,c) < -1e-9) faces.push({ vertices:[a,b,c],bounds:boundsOf([a,b,c]) });
    }
  }
  return faces;
}

/** @param faces - Only genuine upward pavement in world space.
 * @param p - Observed point including the open edge of either sheet.
 * @returns The real contact level, or undefined if only soil/air is present. */
export function walkLevel(faces: readonly GroundFace[], p: XZ) {
  let height: number | undefined;
  for (const { vertices: [a,b,c], bounds } of faces) {
    if (p.x < bounds.min.x-1e-5 || p.x > bounds.max.x+1e-5 ||
        p.z < bounds.min.z-1e-5 || p.z > bounds.max.z+1e-5) continue;
    const area = determinant(a,b,c), t = determinant(a,p,c)/area, s = determinant(a,b,p)/area;
    if (t < -1e-5 || s < -1e-5 || t+s > 1.00001) continue;
    const y = a.y + t*(b.y-a.y)+s*(c.y-a.y);
    height = height === undefined ? y : Math.max(y,height);
  }
  return height;
}

/** @param faces - Complete hard-paving draw, already restricted to top stock.
 * @returns Physical outer edges only, removing triangulation diagonals. */
export function walkBoundary(faces: readonly GroundFace[]): readonly Edge[] {
  const pos = (p: XYZ) => [p.x,p.y,p.z].map(n => n.toFixed(5)).join(":");
  const found = new Map<string,{ edge: Edge; count: number }>();
  for (const { vertices: [a,b,c] } of faces) for (const [i,j] of [[a,b],[b,c],[c,a]] as const) {
    const pair = [pos(i),pos(j)].sort().join("|");
    const known = found.get(pair);
    if (known) known.count++;
    else found.set(pair,{ edge:[i,j],count:1 });
  }
  return [...found.values()].filter(v => v.count === 1).map(v => v.edge);
}

/** @param a - Arbitrary surveyed strip boundary. @param b - Protected polygon.
 * @returns True for an actual crossing or occupied interior. Mere AABB
 * overlap is not permission to invent a conflict on an oblique city block. */
export function overlap(a: readonly XZ[], b: readonly XZ[]) {
  return a.some(p => pointInPolygon(p,b)) || b.some(p => pointInPolygon(p,a)) ||
    a.some((p,i) => b.some((q,j) => {
      const u=a[(i+1)%a.length],v=b[(j+1)%b.length];
      return !!u && !!v && !!cut(p,u,q,v);
    }));
}

/** @param line - Proposed full-width occupied shape.
 * @param box - Same XZ bounding box. @param faces - Native blocked sheet.
 * @returns Geometric obstruction (terrain-free structural check). */
export function crossesSheet(line: readonly XZ[], box: Bounds, faces: readonly GroundFace[]) {
  return faces.some(f => touches(box,f.bounds) && overlap(line,f.vertices));
}
