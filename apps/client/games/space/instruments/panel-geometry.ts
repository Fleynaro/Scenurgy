import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { sliceDrawRanges } from "../../../gallery/interactions/partition";

export const screenKinds = ["radar", "target", "energy", "systems"] as const;
export type ScreenKind = (typeof screenKinds)[number];
export type LampKind = "boost" | "threat" | "damage" | "brake" | "fire" | "power" | "contact";
export type Binding = `screen.${ScreenKind}` | `lamp.${LampKind}` | "stick" | "throttle";

const names = new Set<string>([
  "stick",
  "throttle",
  ...screenKinds.map((k) => "screen." + k),
  "lamp.boost",
  "lamp.threat",
  "lamp.damage",
  "lamp.brake",
  "lamp.fire",
  "lamp.power",
  "lamp.contact",
]);
/** Resolve only deliberate owner labels. Geometry of a gauge bezel must not
 * move or light up just because it has the same material as an instrument. */
export function panelOwner(part: string): Binding | undefined {
  const m =
    /(?:^|[.:/])live\.(screen\.(?:radar|target|energy|systems)|lamp\.(?:boost|threat|damage|brake|fire|power|contact)|stick|throttle)(?:[.:/]|$)/u.exec(
      part,
    );
  const owner = m?.[1];
  return owner && names.has(owner) ? (owner as Binding) : undefined;
}
/** Face styling is authored by the asset, independently of the model id. */
export function roundReceiver(mesh: GalleryMesh) {
  const pattern = /(?:^|[.:/])live\.screen\.target\.round(?:[.:/]|$)/u;
  return (
    pattern.test(mesh.part) ||
    mesh.surfaces?.some((s) => pattern.test(s.sourcePart ?? s.part)) === true
  );
}
export interface PanelDraw {
  readonly mesh: GalleryMesh;
  readonly binding?: Binding;
}
/** Partition merged stock into fixed remainder and draw groups with the same
 * transform/display. Keep construction ranges and all per-vertex streams. */
export function panelDraws(mesh: GalleryMesh): readonly PanelDraw[] {
  if (!mesh.surfaces?.length) {
    const binding = panelOwner(mesh.part);
    return [binding ? { mesh, binding } : { mesh }];
  }
  const groups = new Map<Binding | undefined, (typeof mesh.surfaces)[number][]>();
  for (const span of mesh.surfaces) {
    const key = panelOwner(span.sourcePart ?? span.part);
    const bucket = groups.get(key) ?? [];
    bucket.push(span);
    groups.set(key, bucket);
  }
  return [...groups].map(([binding, ranges]) => {
    const piece = groups.size === 1 ? mesh : sliceDrawRanges(mesh, ranges, mesh.part);
    return binding ? { mesh: piece, binding } : { mesh: piece };
  });
}
type V = readonly [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: V): V => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
/** Local plane in arbitrary orientation. Orient towards actual pilot, with
 * projected ship-up at top. Supports duplicated triangle vertices/two-sided glass. */
export function panelUV(mesh: GalleryMesh, eye: V): Float32Array | undefined {
  const { positions: p, indices: i } = mesh;
  const point = (k: number): V => [Number(p[k * 3]), Number(p[k * 3 + 1]), Number(p[k * 3 + 2])];
  if (i.length < 3) return;
  const a = point(Number(i[0])),
    b = point(Number(i[1])),
    c = point(Number(i[2]));
  let normal = cross(sub(b, a), sub(c, a));
  if (Math.hypot(...normal) < 1e-10) return;
  if (dot(normal, sub(eye, a)) < 0) normal = [-normal[0], -normal[1], -normal[2]];
  normal = unit(normal);
  const right = unit(Math.abs(normal[1]) < 0.98 ? cross([0, 1, 0], normal) : [-1, 0, 0]);
  const up = unit(cross(normal, right));
  const uv = new Float32Array((p.length / 3) * 2);
  let xmin = Infinity,
    xmax = -Infinity,
    ymin = Infinity,
    ymax = -Infinity;
  for (let v = 0; v < p.length / 3; v++) {
    const k = point(v),
      x = dot(k, right),
      y = dot(k, up);
    uv[2 * v] = x;
    uv[2 * v + 1] = y;
    xmin = Math.min(xmin, x);
    xmax = Math.max(xmax, x);
    ymin = Math.min(ymin, y);
    ymax = Math.max(ymax, y);
  }
  if (xmax - xmin < 1e-6 || ymax - ymin < 1e-6) return;
  for (let v = 0; v < uv.length; v += 2) {
    uv[v] = Math.max(0, Math.min(1, (Number(uv[v]) - xmin) / (xmax - xmin)));
    uv[v + 1] = Math.max(0, Math.min(1, (Number(uv[v + 1]) - ymin) / (ymax - ymin)));
  }
  return uv;
}
