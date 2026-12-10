import { array, choice, finite, record, reject } from "./decode";
import { childPath } from "./fault";
import { normalizeQuantity } from "./units";

/** Right-handed world coordinate tuples in canonical metres. */
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** Ordered geometry values. A region boundary's order is not a set. */
export type RequestShape =
  | { readonly kind: "path" | "region"; readonly vertices: readonly Vec2[] }
  | { readonly kind: "point"; readonly position: Vec3 }
  | { readonly kind: "volume"; readonly min: Vec3; readonly max: Vec3 };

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

/**
 * Decode the first fixture's shape vocabulary; unsupported field/graph kinds
 * are not silently reduced to a box. Full geometric validity remains a specialist check.
 * @param input - Unknown shape.
 * @param path - Original shape pointer.
 * @returns Ordered canonical geometry value.
 */
export function decodeShape(input: unknown, path: string): RequestShape {
  const raw = record(input, path, ["kind"], ["vertices", "position", "min", "max"]);
  const kind = choice(raw.kind, ["path", "region", "point", "volume"], path + "/kind");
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
