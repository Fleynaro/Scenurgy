import type { LocalId } from "../values/identity";

/** Right-handed world coordinate tuples in canonical metres. */
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** Ordered geometry values. A region boundary's order is not a set. */
export type RequestShape =
  | { readonly kind: "path" | "region"; readonly vertices: readonly Vec2[] }
  | { readonly kind: "point"; readonly position: Vec3 }
  | { readonly kind: "volume"; readonly min: Vec3; readonly max: Vec3 }
  | BoundedGraph;

/** Graph topology is independent of its future physical realization. */
export interface BoundedGraph {
  readonly kind: "graph";
  readonly directed: boolean;
  readonly nodes: readonly LocalId[];
  readonly edges: readonly { readonly id: LocalId; readonly from: LocalId; readonly to: LocalId }[];
}
