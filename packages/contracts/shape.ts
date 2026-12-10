import { array, bool, choice, finite, record, reject, text } from "./decode";
import { childPath } from "./fault";
import { parseLocalId } from "./identity";
import type { LocalId } from "./identity";
import { canonicalUnit, normalizeQuantity, unitDimension } from "./units";

/** Right-handed world coordinate tuples in canonical metres. */
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** Ordered geometry values. A region boundary's order is not a set. */
export type RequestShape =
  | { readonly kind: "path" | "region"; readonly vertices: readonly Vec2[] }
  | { readonly kind: "point"; readonly position: Vec3 }
  | { readonly kind: "volume"; readonly min: Vec3; readonly max: Vec3 }
  | SparseField
  | BoundedGraph;

/** A sparse sampled field; omitted cells are unknown, not zero. */
export interface SparseField {
  readonly kind: "field"; readonly channel: string; readonly unit: string;
  readonly origin: Vec2; readonly cellSize: number;
  readonly samples: readonly (readonly [number, number, number])[];
  readonly interpolation: "cellConstant"; readonly bounds: readonly [number, number, number, number];
}

/** Graph topology is independent of its future physical realization. */
export interface BoundedGraph {
  readonly kind: "graph"; readonly directed: boolean; readonly nodes: readonly LocalId[];
  readonly edges: readonly { readonly id: LocalId; readonly from: LocalId; readonly to: LocalId }[];
}

/** @param input - Unknown coordinates. @param path - Source pointer. @param unit - Coordinate length unit. @returns XYZ metres. */
export function vector3(input: unknown, path: string, unit = "m"): Vec3 {
  const values = array(input, path);
  if (values.length !== 3) reject("Expected XYZ tuple", path);
  return [
    normalizeQuantity(finite(values[0], path + "/0"), unit, "length", path + "/0").value,
    normalizeQuantity(finite(values[1], path + "/1"), unit, "length", path + "/1").value,
    normalizeQuantity(finite(values[2], path + "/2"), unit, "length", path + "/2").value,
  ];
}

/** @param input - Unknown coordinates. @param path - Source pointer. @returns XZ metres. */
function vector2(input: unknown, path: string): Vec2 {
  const values = array(input, path);
  if (values.length !== 2) reject("Expected XZ tuple", path);
  return [finite(values[0], path + "/0"), finite(values[1], path + "/1")];
}

/** @param min - Lower XYZ bound. @param max - Upper XYZ bound. @param path - Source pointer. */
export function validateBox(min: Vec3, max: Vec3, path: string): void {
  if (min[0] >= max[0] || min[1] >= max[1] || min[2] >= max[2]) reject("Bounds must have positive extent", path);
}

/** @param value - Untrusted grid index. @param path - Source pointer. @returns Safe integer. */
function cellIndex(value: unknown, path: string): number {
  const n = finite(value, path);
  if (!Number.isSafeInteger(n)) reject("Expected safe integer cell index", path);
  return n;
}

/**
 * Normalize sparse samples by cell identity, never filling missing cells or
 * allocating the full logical grid. The catalog validates the channel later.
 * @param input - Raw field record. @param path - Source pointer. @returns Sparse canonical field.
 */
function field(input: unknown, path: string): SparseField {
  const raw = record(input, path, ["kind", "channel", "unit", "origin", "cellSize", "samples", "interpolation", "bounds"]);
  const dimension = unitDimension(raw.unit, path + "/unit");
  const unit = canonicalUnit(dimension);
  const origin = vector2(raw.origin, path + "/origin");
  const cellSize = finite(raw.cellSize, path + "/cellSize");
  if (cellSize <= 0) reject("Cell size must be positive", path + "/cellSize");
  const b = array(raw.bounds, path + "/bounds");
  if (b.length !== 4) reject("Expected half-open XZ cell bounds", path + "/bounds");
  const bounds = [cellIndex(b[0], path + "/bounds/0"), cellIndex(b[1], path + "/bounds/1"),
    cellIndex(b[2], path + "/bounds/2"), cellIndex(b[3], path + "/bounds/3")] as const;
  if (bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) reject("Field bounds must have positive extent", path + "/bounds");
  const seen = new Set<string>();
  const samples = array(raw.samples, path + "/samples").map((entry, index) => {
    const source = path + "/samples/" + String(index);
    const tuple = array(entry, source);
    if (tuple.length !== 3) reject("Expected cell XZ and value", source);
    const x = cellIndex(tuple[0], source + "/0");
    const z = cellIndex(tuple[1], source + "/1");
    if (x < bounds[0] || x >= bounds[2] || z < bounds[1] || z >= bounds[3]) reject("Cell outside field bounds", source);
    const key = String(x) + ":" + String(z);
    if (seen.has(key)) reject("Duplicate field cell", source);
    seen.add(key);
    const value = normalizeQuantity(finite(tuple[2], source + "/2"), raw.unit, dimension, source).value;
    return [x, z, value] as const;
  }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { kind: "field", channel: text(raw.channel, path + "/channel"), unit, origin, cellSize, samples,
    interpolation: choice(raw.interpolation, ["cellConstant"], path + "/interpolation"), bounds };
}

/**
 * Decode a finite graph without claiming physical connectivity. Edge IDs are
 * stable; distinct edges may join the same nodes (e.g. two separate corridors).
 * @param input - Raw graph. @param path - Source pointer. @returns Canonical topology.
 */
function graph(input: unknown, path: string): BoundedGraph {
  const raw = record(input, path, ["kind", "directed", "nodes", "edges"]);
  const directed = bool(raw.directed, path + "/directed");
  const nodes = array(raw.nodes, path + "/nodes").map((value, index) => parseLocalId(value, path + "/nodes/" + String(index)));
  const nodeSet = new Set<string>();
  for (const [index, node] of nodes.entries()) {
    if (nodeSet.has(node)) reject("Duplicate graph node", path + "/nodes/" + String(index));
    nodeSet.add(node);
  }
  const edgeSet = new Set<string>();
  const edges = array(raw.edges, path + "/edges").map((entry, index) => {
    const source = path + "/edges/" + String(index);
    const item = record(entry, source, ["id", "from", "to"]);
    const id = parseLocalId(item.id, source + "/id");
    const from = parseLocalId(item.from, source + "/from");
    const to = parseLocalId(item.to, source + "/to");
    if (edgeSet.has(id)) reject("Duplicate graph edge", source + "/id");
    edgeSet.add(id);
    if (!nodeSet.has(from)) reject("Unknown graph endpoint", source + "/from");
    if (!nodeSet.has(to)) reject("Unknown graph endpoint", source + "/to");
    // Undirected endpoint ordering has no semantics. Directed ordering does.
    return !directed && to < from ? { id, from: to, to: from } : { id, from, to };
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { kind: "graph", directed, nodes: nodes.sort(), edges };
}

/**
 * Decode shape/topology/field vocabulary without materializing geometry.
 * Full geometric and physical realization validity remains a specialist check.
 * @param input - Unknown shape.
 * @param path - Original shape pointer.
 * @returns Ordered canonical geometry value.
 */
export function decodeShape(input: unknown, path: string): RequestShape {
  const raw = record(input, path, ["kind"], ["vertices", "position", "min", "max", "channel", "unit", "origin", "cellSize", "samples", "interpolation", "bounds", "directed", "nodes", "edges"]);
  const kind = choice(raw.kind, ["path", "region", "point", "volume", "field", "graph"], path + "/kind");
  if (kind === "field") return field(input, path);
  if (kind === "graph") return graph(input, path);
  if (kind === "point") {
    const value = record(input, path, ["kind", "position"]);
    return { kind, position: vector3(value.position, path + "/position") };
  }
  if (kind === "volume") {
    const value = record(input, path, ["kind", "min", "max"]);
    const min = vector3(value.min, path + "/min");
    const max = vector3(value.max, path + "/max");
    validateBox(min, max, path);
    return { kind, min, max };
  }
  const value = record(input, path, ["kind", "vertices"]);
  const vertices = array(value.vertices, path + "/vertices").map((vertex, index) => vector2(vertex, childPath(path + "/vertices", String(index))));
  if (vertices.length < (kind === "path" ? 2 : 3)) reject("Insufficient vertices", path + "/vertices");
  // A repeated consecutive vertex creates a zero-length edge. For a polygon,
  // the closing edge is implicit; do not accept a duplicate closing vertex.
  for (let index = 1; index < vertices.length; index++) {
    const a = vertices[index - 1];
    const b = vertices[index];
    if (a !== undefined && b !== undefined && a[0] === b[0] && a[1] === b[1]) reject("Degenerate edge", path + "/vertices/" + String(index));
  }
  if (kind === "region") {
    let area = 0;
    for (const [index, a] of vertices.entries()) {
      const b = vertices[(index + 1) % vertices.length];
      if (b === undefined) reject("Invalid region", path);
      if (a[0] === b[0] && a[1] === b[1]) reject("Degenerate region edge", path);
      area += a[0] * b[1] - a[1] * b[0];
    }
    if (!Number.isFinite(area) || area === 0) reject("Region has no finite signed area", path);
  }
  return { kind, vertices };
}
