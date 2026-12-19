import type { Draft, V } from "../mesh";
import { Face, ramp } from "../head/frame";
import { expressions } from "../head/expression";
import { cheekFur, whiskers } from "../head/coat";
import { hairstyle } from "../head/hair";
import { smooth, prefix, type Side, type Level } from "../body/frame";
import { type Binding, atlas, read } from "./atlas";
import { crown } from "../../species/crown";
import { groom } from "./groom";
import { Scalp } from "./attachment";
import { canine } from "./detail";
import type { Sculpt } from "./sculpt";

/** Adapt the existing groom chart and facial action vocabulary, never
 * its analytical skin. The two Studio heads sit forward of the old origin
 * and are a little taller. Only accessories call pos(), not skin vertices. */
export class Portrait extends Face {
  /** @param fit - Independent mapping of both native shapes. */
  constructor(readonly fit: Sculpt) {
    super(fit.p);
  }

  override pos([x, y, z]: V): V {
    return this.fit.head([
      x * (1.065 + 0.025 * this.fit.w),
      1760 + (y - 230) * 1.055,
      51 + 6 * this.fit.w + z * 1.095,
    ]);
  }

  /** @param v - Source ID and registration. @returns Sparse motion deltas
   * at the real skin, not at a separately drawn mouth or eyelid. */
  actions(v: Binding): Readonly<Record<string, V>> {
    const [x, y, z] = this.fit.reference(v);
    if (y < 1507 || y > 1700 || z < 36) return {};
    const w = this.fit.w;
    const dy = y - 1644 - w,
      u = Math.abs(x) - 33;
    const seam = y - 1571 - 2 * w;
    const latitude = dy > -37 ? 110 + dy : this.mouth + seam * 0.91;
    const lip = v.groups.includes(7) ? 1 : v.groups.includes(22) ? -1 : seam >= 0 ? 1 : -1;
    const squint =
      smooth(18, 5, Math.abs(dy)) *
      smooth(18, 11, Math.abs(u)) *
      smooth(119 + w * 5, 132 + w * 5, z);
    const seal = smooth(13, 3, Math.abs(seam)) * smooth(137, 153, z) * smooth(29, 22, Math.abs(x));
    return expressions(this, [x, latitude, z - 55], x, {
      ...(squint > 0
        ? { lid: dy >= 0 ? 1 : -1, lidWeight: squint, orbit: Math.min(1, Math.max(-1, u / 14)) }
        : {}),
      ...(seal > 0 ? { lip, seal } : {}),
    });
  }
}

/** Frontmost point on the actual deformed, selected LOD. Restrict
 * ray queries to brow triangles; do not project onto the eye inserts.
 * @param fit - Current sculpt. @param level - Selected draw.
 * @returns Triangle barycentric lookup in asset metres. */
function forehead(fit: Sculpt, level: Level) {
  const { bindings, faces } = atlas();
  const triangles = faces(level)
    .filter((t) => t.centre[1] > 1630 && t.centre[1] < 1710 && t.centre[2] > 76)
    .map((t) => t.corners.map((id) => fit.position(read(bindings, id))));
  return (x: number, y: number) => {
    let z = -Infinity;
    for (const tri of triangles) {
      const [ax, ay, az] = read(tri, 0),
        [bx, by, bz] = read(tri, 1),
        [cx, cy, cz] = read(tri, 2);
      const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(det) < 1e-14) continue;
      const b = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det;
      const c = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / det;
      if (b >= 0 && c >= 0 && b + c <= 1) z = Math.max(z, az + b * (bz - az) + c * (cz - az));
    }
    if (!Number.isFinite(z)) throw Error("Missed Studio brow registration");
    return z;
  };
}

/** @param d - Native surface draft. @param f - Registered portrait.
 * @param side - Anatomical side. Put a physical globe inside the inverted
 * socket. A radial cap, not a second eyeball, carries the mobile iris. */
function eye(d: Draft, f: Portrait, side: Side) {
  const { p, fit } = f,
    s = prefix(side),
    w = fit.w;
  const centre = 33 + 6 * (p.eyeSpacing - 0.5);
  // Expand the visible iris and eye socket together. No global eye size
  // or iris pigment is inferred from a real person's complexion.
  const orbit = fit.traits?.largeEyes ?? 0,
    slit = fit.traits?.slit ?? 0;
  const radius = 12.45 * (1 + 0.14 * (p.eyeSize - 0.5) + 0.24 * orbit);
  const y = 1644 + w,
    z = 124.1 + 5.4 * w - 2.3 * orbit;
  const at = fit.head([side * centre, y, z]);
  const a = fit.head([side * centre + radius, y + radius, z + radius]);
  const r: V = [a[0] - at[0], a[1] - at[1], a[2] - at[2]];
  d.part(s + "Eye", "eye", "head", at, "sclera", 2, (m, l) => {
    m.ellipsoid(at, r, ([24, 16, 10] as const)[l], ([14, 10, 7] as const)[l]);
  });
  for (const pupil of [false, true]) {
    const key = pupil ? "pupil" : "iris";
    d.part(s + (pupil ? "Pupil" : "Iris"), key, s + "Eye", at, key, 2, (m, l) => {
      const rings = ([5, 3, 2] as const)[l];
      const sections = ([32, 18, 10] as const)[l];
      const extent =
        Math.min(radius * 0.74, (5.8 + 2.15 * p.irisSize) * (1 + 0.57 * orbit)) *
        (pupil ? 0.44 : 1);
      m.grid(
        sections,
        rings,
        (a, b) => {
          const t = a * 2 * Math.PI,
            dx = extent * (1 - b) * Math.cos(t) * (pupil ? 1 - 0.72 * slit : 1),
            dy = extent * (1 - b) * Math.sin(t) * (pupil ? 1 + 0.59 * slit : 1);
          const dz = Math.sqrt(radius * radius - dx * dx - dy * dy) + (pupil ? 0.36 : 0.19);
          const pos = fit.head([side * centre + dx, y + dy, z + dz]);
          const tone = pupil
            ? 1
            : 0.39 + 0.2 * Math.sin(23 * t) * (1 - b) + 0.8 * Math.sin(b * Math.PI);
          const targets: Record<string, V> = {};
          // Sample gaze on the same globe at the four cardinal endpoints.
          // Blend tucks the disk into a convex surface; compensate that small
          // chord loss without moving the socket or the head.
          for (const [action, u, v] of [
            ["In", -side * 3.4, 0],
            ["Out", side * 3.4, 0],
            ["Up", 0, 2.8],
            ["Down", 0, -2.8],
          ] as const) {
            const depth = Math.sqrt(Math.max(0, radius ** 2 - (dx + u) ** 2 - (dy + v) ** 2));
            targets["eyeLook" + action + (side > 0 ? "Left" : "Right")] = [
              (u * r[0]) / radius,
              (v * r[1]) / radius,
              ((depth - dz + 0.62) * r[2]) / radius,
            ];
          }
          return m.weld(pos, "head", targets, [tone, tone, tone]);
        },
        true,
      );
    });
  }
  d.part(
    s + "Brow",
    "eyebrow",
    "head",
    fit.head([side * centre, 1664, 144]),
    "brows",
    2,
    (m, l) => {
      const surface = forehead(fit, l);
      m.grid(
        ([29, 18, 9] as const)[l],
        ([5, 3, 2] as const)[l],
        (u, v) => {
          const x = side * (centre - 18 + 39 * u);
          const height =
            (3 + 6 * p.browThickness) *
            (1 - 0.6 * u * u) *
            (0.35 + 0.65 * ramp(u * 8) * ramp((1 - u) * 6));
          const y =
            1661 +
            2 * w +
            (p.browHeight - 0.5) * 9 +
            (3 + 4 * p.browArch) * Math.sin(u * Math.PI) -
            3 * u * u +
            (v - 0.5) * height;
          const [px, py] = fit.head([x, y, 0]);
          const point: V = [px, py, surface(px, py) + fit.scale * (l === 2 ? 1.35 : 0.68)];
          const tone = 0.85 + 0.36 * Math.sin(51 * u - 2 * v) + 0.58 * Math.abs(v - 0.5);
          return m.vertex(point, "head", expressions(f, [x, y - 1537, 82], x), [tone, tone, tone]);
        },
        false,
        side < 0,
      );
    },
  );
}

// Follicles in profile order, mirrored by correspondence, not by ID
// arithmetic. Cheek sets stop short of both the socket and the lower lip.
const follicles = {
  ruffLeft: [7898, 7595, 7665, 7668, 7584, 7567, 7174, 7179, 7183],
  whiskerLeft: [6884, 6889, 6946, 6771, 6928],
  ruffRight: [2764, 2461, 2531, 2534, 2450, 2433, 2041, 2046, 2050],
  whiskerRight: [1751, 1756, 1813, 1638, 1795],
} as const;

/** @param d - Shared body and appendage graph. @param f - Actual face.
 * @param side - Anatomical side. Fit the same fibre and ribbon sweeps
 * as Species to native cheek vertices, preserving expression ownership. */
function coat(d: Draft, f: Portrait, side: Side) {
  const t = f.fit.traits;
  if (!t || Math.max(t.fur, t.feline) < 0.005) return;
  const chart = new Scalp(f.fit);
  const root = (ids: readonly number[]) => (i: number) => {
    const v = read(atlas().bindings, read(ids, i));
    return { root: chart.local(f.fit.position(v)), offsets: f.actions(v) };
  };
  if (t.fur >= 0.005)
    cheekFur(d, chart, side, t.fur, root(side === 1 ? follicles.ruffLeft : follicles.ruffRight));
  if (t.feline >= 0.005)
    whiskers(
      d,
      chart,
      side,
      t.feline,
      root(side === 1 ? follicles.whiskerLeft : follicles.whiskerRight),
    );
}

/** @param d - Draw inventory with welded native mouth and inverted socket.
 * @param f - Motion chart for hair, eyes and oral accessories only. */
export function portrait(d: Draft, f: Portrait) {
  for (const side of [1, -1] as const) {
    eye(d, f, side);
    coat(d, f, side);
    canine(d, f, side, f.fit.traits?.tusks ?? 0);
  }
  const t = f.fit.traits;
  if (t && (t.horns || t.tendrils || t.antennae || t.crest || t.spikes || t.barbels)) {
    const chart = new Scalp(f.fit);
    crown(d, f.p, { ...t, tusks: 0 }, chart, (side, outer) => {
      // The shared sweep carries the actual expression displacement of
      // the reference skin, not the one from the analytical portrait.
      const v = read(
        atlas().bindings,
        outer ? (side === 1 ? 7598 : 2464) : side === 1 ? 6942 : 1809,
      );
      return { root: chart.local(f.fit.position(v)), offsets: f.actions(v) };
    });
  }
  hairstyle(d, f);
  groom(d, f);
  const { fit } = f;
  const centre = fit.head([0, 1559, 118 + fit.w * 7 + 30 * (fit.traits?.muzzle ?? 0)]);
  d.part("tongue", "tongue", "oralCavity", centre, "tongue", 2, (m, l) => {
    const s = fit.scale * fit.headScale;
    m.ellipsoid(
      centre,
      [17 * s, 5 * s, 22 * s],
      ([16, 12, 8] as const)[l],
      ([9, 6, 4] as const)[l],
      "head",
      ([, y, z]) =>
        expressions(f, [0, (y - centre[1]) / s + 34, (z - centre[2]) / s + 62], 0, {
          jaw: 1,
          tongue: ramp(((z - centre[2]) / s + 18) / 40),
        }),
    );
  });
}
