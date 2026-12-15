import type { Area, Feature, Line, Pin, VectorMap, XZ } from "@scenurgy/generation-pack";

/** Camera in double-precision world metres. Span measures the shorter screen axis. */
export interface Frame extends XZ {
  readonly span: number;
}
export type Mode = VectorMap["mode"];
export type Tool = "select" | Feature["kind"];

/** One tool palette per coordinate frame. No builder IDs in the editor. */
export const palette: Record<
  Mode,
  {
    area: readonly Area["role"][];
    line: readonly Line["role"][];
    point: readonly Pin["role"][];
  }
> = {
  exterior: {
    area: [
      "city",
      "settlement",
      "district",
      "forest",
      "mountain",
      "field",
      "lake",
      "sea",
      "land",
      "cave",
      "context",
    ],
    line: ["road", "river", "tram"],
    point: ["object", "cave"],
  },
  interior: {
    area: ["room", "cave", "context"],
    line: ["corridor"],
    point: ["entry", "exit", "room", "object"],
  },
};

/** Stable visual channels describe requests, never inferred geography. */
export const ink: Record<Feature["role"], string> = {
  city: "#f5bb74",
  district: "#e48766",
  settlement: "#e7d48c",
  forest: "#6fd7a1",
  mountain: "#b1bfc4",
  field: "#c9d683",
  lake: "#50abdf",
  sea: "#348fbc",
  land: "#c1a776",
  tram: "#eaa45d",
  river: "#75d3fc",
  road: "#f4dbb1",
  object: "#ff947f",
  cave: "#dba6fa",
  context: "#b8a1eb",
  room: "#8bddc2",
  corridor: "#a6d6ee",
  entry: "#9ef07a",
  exit: "#ff8c82",
};

/** @param value - Technical role; only the view needs a capitalized label. */
export function label(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("-", " ");
}

/** @returns The object anchor or all of the open (implicit closure) vertices. */
export function vertices(feature: Feature): readonly XZ[] {
  return feature.kind === "point" ? [feature.at] : feature.points;
}

/** @returns Projected world extents. Empty documents look at one exterior survey or room group. */
export function frameFor(features: readonly Feature[], mode: Mode): Frame {
  if (!features.length) return { x: 64, z: 64, span: mode === "interior" ? 122 : 484 };
  let left = Infinity,
    right = -Infinity,
    top = -Infinity,
    bottom = Infinity;
  for (const feature of features)
    for (const p of vertices(feature)) {
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      top = Math.max(top, p.z);
      bottom = Math.min(bottom, p.z);
    }
  return {
    x: (left + right) / 2,
    z: (top + bottom) / 2,
    span: Math.max(mode === "interior" ? 48 : 128, (right - left) * 1.22, (top - bottom) * 1.22),
  };
}

/** @returns Screen / world isometry (+Z up). Only the last pointer conversion rounds to millimetres. */
export function project(frame: Frame, width: number, height: number) {
  const px = Math.min(width, height) / frame.span;
  const screen = (p: XZ) => ({
    x: width * 0.5 + (p.x - frame.x) * px,
    y: height * 0.5 - (p.z - frame.z) * px,
  });
  const world = (x: number, y: number) => ({
    x: frame.x + (x - width * 0.5) / px,
    z: frame.z - (y - height * 0.5) / px,
  });
  return { px, screen, world };
}

/** @returns Millimetre anchor, not the display coordinate. This also removes negative zero. */
export function mm(p: XZ): XZ {
  return { x: Math.round(p.x * 1000) / 1000 || 0, z: Math.round(p.z * 1000) / 1000 || 0 };
}

/** @returns New frame that leaves the pointer's world anchor stationary. */
export function magnify(frame: Frame, anchor: XZ, by: number): Frame {
  const span = Math.min(3_000_000, Math.max(4, frame.span * by));
  const t = span / frame.span;
  return { x: anchor.x + (frame.x - anchor.x) * t, z: anchor.z + (frame.z - anchor.z) * t, span };
}

/** @returns Grid in metres with a 1/2/5 scale, never used to snap requirements. */
export function spacing(px: number) {
  const desired = 72 / px,
    unit = 10 ** Math.floor(Math.log10(desired));
  return unit * (desired / unit < 2 ? 2 : desired / unit < 5 ? 5 : 10);
}

/** @returns Squared distance to the finite segment, not its infinite supporting line. */
function error(p: XZ, a: XZ, b: XZ): number {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)),
  );
  return (p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2;
}

/** Iterative Ramer–Douglas–Peucker in metres. Nearly closed loops need
 * the same endpoint during simplification, but not in the admitted polygon.
 * @param raw - One bounded freehand stroke, in order.
 * @param tolerance - Maximum centreline deviation in metres.
 * @param closed - Area gestures implicitly return to their starting vertex.
 * @returns Editable vertices; never modifies deliberately clicked corners. */
export function simplify(raw: readonly XZ[], tolerance: number, closed: boolean): XZ[] {
  const first = raw[0];
  if (!first) return [];
  const points = closed ? [...raw, first] : raw;
  const keep = new Set([0, points.length - 1]);
  const work: [number, number][] = [[0, points.length - 1]];
  for (let pair = work.pop(); pair; pair = work.pop()) {
    const [i, j] = pair,
      a = points[i],
      b = points[j];
    if (!a || !b) continue;
    let best = tolerance * tolerance,
      at = -1;
    for (let k = i + 1; k < j; k++) {
      const point = points[k];
      if (!point) continue;
      const d = error(point, a, b);
      if (d > best) {
        best = d;
        at = k;
      }
    }
    if (at > 0) {
      keep.add(at);
      work.push([i, at], [at, j]);
    }
  }
  return raw.filter((_, i) => keep.has(i)).map(mm);
}

/** @returns A sparse request. A shape without controls lets the generator choose them. */
export function createFeature(
  map: VectorMap,
  tool: Tool,
  role: Feature["role"],
  points: readonly XZ[],
  floor: number,
): Feature | undefined {
  if (tool === "select" || !palette[map.mode][tool].some((r) => r === role)) return;
  const ids = new Set(map.features.map((f) => f.id));
  let serial = 1;
  while (ids.has(`${String(role)}-${String(serial)}`)) serial++;
  const base = {
    id: `${String(role)}-${String(serial)}`,
    ...(map.mode === "interior" && { floor }),
  };
  if (tool === "area" && points.length >= 3)
    return { ...base, kind: tool, role: role as Area["role"], points };
  if (tool === "line" && points.length >= 2)
    return { ...base, kind: tool, role: role as Line["role"], points };
  const at = points[0];
  if (tool === "point" && at)
    return {
      ...base,
      kind: tool,
      role: role as Pin["role"],
      at,
      ...(role === "object" && { need: { classId: map.mode === "interior" ? "sofa" : "house" } }),
    };
  return undefined;
}

/** @returns A coordinate edit without discarding any physical or context controls. */
export function moveVertex(feature: Feature, index: number, p: XZ): Feature {
  return feature.kind === "point"
    ? { ...feature, at: mm(p) }
    : { ...feature, points: feature.points.map((v, i) => (i === index ? mm(p) : v)) };
}
