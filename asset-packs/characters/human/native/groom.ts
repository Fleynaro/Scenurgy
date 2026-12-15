import { facialHair } from "../head/beard";
import { facePaint, type BrushCorner } from "../head/paint";
import type { Level } from "../head/frame";
import type { Draft, V } from "../mesh";
import { atlas, read } from "./atlas";
import { Scalp } from "./attachment";
import type { Portrait } from "./portrait";

type Triple<T> = readonly [T, T, T];
type Patch = { readonly corners: Triple<number>; readonly source: Triple<V> };
type Delta = [number, number, number];
const patches = new Map<Level, readonly Patch[]>();

/** @param level - Chosen skin topology.
 * @returns The outer face in its original chart. The collapsed Mid/Far
 * triangles have different corners. Never drape those cuts on a Near
 * proxy, or their dyes can float as far as a whole triangle off skin. */
function skin(level: Level) {
  const found = patches.get(level);
  if (found) return found;
  const { faces, bindings } = atlas(),
    points: Patch[] = [];
  const at = (id: number) => read(bindings, id).male;
  for (const {
    corners,
    centre: [, y, z],
    group,
  } of faces(level)) {
    if ((group !== 17 && group !== 22) || z < 40 || y < 1500 || y > 1730) continue;
    points.push({ corners, source: [at(corners[0]), at(corners[1]), at(corners[2])] });
  }
  patches.set(level, points);
  return points;
}

/** @param level - Actual draw. @param height - Neutral height in mm.
 * @param x - Origin relative to the sagittal plane. @param angle -
 * Yaw in radians. Along the jaw, turn the radial probe toward the ear.
 * @returns The outermost source triangle and local interpolation. The
 * probe is made in the neutral chart: no hair slides from one follicle
 * to another when a slider moves the skin. */
function locate(level: Level, height: number, x: number, angle: number) {
  const s = Math.sin(angle),
    c = Math.cos(angle);
  let best = -Infinity,
    result: { corners: Triple<number>; weights: V } | undefined;
  for (const {
    corners,
    source: [a, b, d],
  } of skin(level)) {
    if (height < Math.min(a[1], b[1], d[1]) || height > Math.max(a[1], b[1], d[1])) continue;
    // Rotate into a plane perpendicular to the probe. Its Z origin lies
    // behind the visible cheek, inside both chins even on a sparse draw.
    const ax = (a[0] - x) * c - (a[2] - 55) * s,
      ay = a[1] - height;
    const bx = (b[0] - a[0]) * c - (b[2] - a[2]) * s,
      by = b[1] - a[1];
    const dx = (d[0] - a[0]) * c - (d[2] - a[2]) * s,
      dy = d[1] - a[1];
    const det = bx * dy - dx * by;
    if (Math.abs(det) < 1e-10) continue;
    const u = (ay * dx - ax * dy) / det,
      v = (ax * by - ay * bx) / det,
      w = 1 - u - v;
    if (Math.min(u, v, w) < -1e-8) continue;
    const depth =
      (w * a[0] + u * b[0] + v * d[0] - x) * s + (w * a[2] + u * b[2] + v * d[2] - 55) * c;
    if (depth > best) {
      best = depth;
      result = { corners, weights: [w, u, v] };
    }
  }
  if (!result)
    throw Error("Missing Studio hair or paint attachment: " + [level, height, x, angle].join(", "));
  return result;
}

/** @param d - Current inventory. @param f - Fitted native face. Attach
 * the common haircut sweeps and brush patterns to the actual mesh. Index
 * only vertices touched by an active style. These caches expire at build. */
export function groom(d: Draft, f: Portrait) {
  const p = f.p;
  const hair = p.beard !== "none" || (p.moustache !== "none" && p.moustache !== "auto");
  if (!hair && p.facePaint === "none") return;
  const chart = new Scalp(f.fit);
  const points = new Map<number, BrushCorner>();
  const corner = (id: number): BrushCorner => {
    const old = points.get(id);
    if (old) return old;
    const v = read(atlas().bindings, id);
    const data: BrushCorner = {
      uv: [v.male[0] / 0.94, v.male[1] - 1536],
      at: f.fit.position(v),
      motion: f.actions(v),
    };
    points.set(id, data);
    return data;
  };
  // The neutral skin and its sparse expression deltas share exactly the
  // same barycentric coefficients. Motion is measured in metres; only
  // the haircut's local growth is interpreted in sculpt millimetres.
  const bind = ({ corners, weights }: ReturnType<typeof locate>) => {
    const at: Delta = [0, 0, 0],
      motion: Record<string, Delta> = {};
    for (const i of [0, 1, 2] as const) {
      const root = corner(corners[i]),
        w = weights[i];
      for (const k of [0, 1, 2] as const) at[k] += w * root.at[k];
      for (const [name, vector] of Object.entries(root.motion)) {
        const edit = (motion[name] ??= [0, 0, 0]);
        for (const k of [0, 1, 2] as const) edit[k] += w * vector[k];
      }
    }
    return { at, motion };
  };
  if (hair)
    facialHair(d, chart, (u, y, level) => {
      // The source lip fissure sits at y≈1571. Keep every slider's root
      // on that curve and follow the widening mandible to the sideburn.
      const t = u / 70;
      const sample = bind(
        locate(level, 1571 + (y - chart.mouth) * 0.965, 0, t * (0.79 + 0.61 * t * t)),
      );
      return { at: chart.local(sample.at), motion: sample.motion };
    });
  if (p.facePaint === "none") return;
  const layers = new Map<Level, Triple<BrushCorner>[]>();
  facePaint(d, f, {
    centre: ([u, y]) => bind(locate(0, y + 1536, u * 0.94, 0)).at,
    triangles(level) {
      const cached = layers.get(level);
      if (cached) return cached;
      const rows: Triple<BrushCorner>[] = [];
      for (const {
        source: [a, b, c],
        corners,
      } of skin(level)) {
        if (Math.max(a[1], b[1], c[1]) < 1596 || Math.min(a[1], b[1], c[1]) > 1702) continue;
        if (Math.min(a[2], b[2], c[2]) < 56) continue;
        if ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) <= 0) continue;
        rows.push([corner(corners[0]), corner(corners[1]), corner(corners[2])]);
      }
      layers.set(level, rows);
      return rows;
    },
  });
}
