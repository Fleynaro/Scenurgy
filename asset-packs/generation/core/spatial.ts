import type { Bounds, Feature, XZ } from "../contracts";
import { boundsOf } from "./geometry";

export type Entry<T> = Readonly<{ bounds: Bounds; value: T }>;
type Node<T> =
  | { bounds: Bounds; leaves: readonly Entry<T>[] }
  | { bounds: Bounds; children: readonly [Node<T>, Node<T>] };

export function expand(bounds: Bounds, by: number): Bounds {
  return {
    min: { x: bounds.min.x - by, z: bounds.min.z - by },
    max: { x: bounds.max.x + by, z: bounds.max.z + by },
  };
}

export function touches(a: Bounds, b: Bounds): boolean {
  return a.min.x <= b.max.x && b.min.x <= a.max.x && a.min.z <= b.max.z && b.min.z <= a.max.z;
}

function union(bounds: readonly Bounds[]): Bounds {
  return boundsOf(bounds.flatMap((b) => [b.min, b.max]));
}

// Balanced bounding hierarchy: a long feature occupies one leaf, not a row
// per covered page. Query order is unspecified; users sort real identities.
export function spatialIndex<T>(entries: readonly Entry<T>[]): (query: Bounds) => T[] {
  function build(leaves: readonly Entry<T>[]): Node<T> {
    const bounds = union(leaves.map((e) => e.bounds));
    if (leaves.length <= 8) return { bounds, leaves };
    const axis = bounds.max.x - bounds.min.x >= bounds.max.z - bounds.min.z ? "x" : "z";
    const ordered = [...leaves].sort(
      (a, b) => a.bounds.min[axis] + a.bounds.max[axis] - b.bounds.min[axis] - b.bounds.max[axis],
    );
    const half = ordered.length >> 1;
    return { bounds, children: [build(ordered.slice(0, half)), build(ordered.slice(half))] };
  }
  const root = entries.length ? build(entries) : undefined;
  return (query) => {
    const values: T[] = [];
    function visit(n: Node<T>): void {
      if (!touches(n.bounds, query)) return;
      if ("leaves" in n) {
        for (const e of n.leaves) if (touches(e.bounds, query)) values.push(e.value);
      } else {
        visit(n.children[0]);
        visit(n.children[1]);
      }
    }
    if (root) visit(root);
    return values;
  };
}

/** @param feature - An admitted line. @returns Its specified envelope or
 * the role's consistent authoring default, in metres. */
export function featureWidth(feature: Extract<Feature, { kind: "line" }>): number {
  return (
    feature.width ??
    (feature.role === "river"
      ? 18
      : feature.role === "road"
        ? 7
        : feature.role === "tram"
          ? feature.height
            ? 20
            : 12
          : 2.6)
  );
}

export function featureBounds(feature: Feature): Bounds {
  if (feature.kind === "point") return { min: feature.at, max: feature.at };
  const spatial = boundsOf(feature.points);
  if (feature.kind !== "line") return spatial;
  return expand(spatial, featureWidth(feature) / 2);
}

export const pointBounds = (p: XZ): Bounds => ({ min: p, max: p });
export const compareId = (a: { id: string }, b: { id: string }): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
