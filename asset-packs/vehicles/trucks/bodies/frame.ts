import type { Truck, V, Paint, Pen } from "../mesh";
import type { bodyTypes } from "./controls";

type Kind = (typeof bodyTypes)[number];
/** Side names are part of the durable recipe. The signs are measured in the
 * truck frame, with positive X on the right when looking forward. */
export const sides = [-1, 1] as const;
/** @param x - Signed offset from the centre plane. @returns Deterministic side key. */
export const flank = (x: number) => (x < 0 ? "left" : "right");
/** @param m - Active pen. @param near - Number of segments at the tyre-side camera.
 * @returns The requested radial sampling with a hexagonal far silhouette minimum. */
export const samples = (m: Pen, near = 16) =>
  m.level === 0 ? near : Math.max(6, Math.round(near / (1 + 1.6 * m.level)));

/** The equipment drawing uses the rear hinge as its origin, with the loading
 * surface 140 mm above the chassis. This is a common artistic allowance for
 * longitudinals, welded crossmembers and a replaceable 40 mm deck skin.
 * @param t - Unit assembly supplied by the truck provider.
 * @returns Shared moving-frame transforms and part declaration helpers. */
export function bed(t: Truck) {
  const { d, p } = t,
    L = d.bodyLength,
    W = d.bodyWidth,
    X = W / 2,
    H = d.bodyHeight;
  const angle =
    ((d.bodyKind === "dump" ? p.dumpTilt : d.bodyKind === "tow" ? p.towTilt : 0) * Math.PI) / 180;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  /** @param xyz - Point on the moving deck in metres.
   * @returns Local unit coordinates. A positive tip raises the forward end
   * and moves the top of the headboard rearward, away from the cab. */
  function point([x, y, z]: V): V {
    return [x, d.deck + 0.14 + c * y + s * z, -d.length - s * y + c * z];
  }
  /** @param xyz - Direction in deck space. @returns Rotated direction without hinge translation. */
  function axis([x, y, z]: V): V {
    return [x, c * y + s * z, -s * y + c * z];
  }
  /** @param key - Body-relative dotted path. @param type - Recognizable feature.
   * @param at - Datum in the deck frame. @param finishes - All reachable slots.
   * @param draw - Callback executed only for visible occurrences. @param last - Coarsest visible level. */
  function add(
    key: string,
    type: Kind,
    at: V,
    finishes: readonly Paint[],
    draw: (m: Pen) => void,
    last = 2,
  ) {
    t.add("body." + key, type, point(at), finishes, draw, last);
  }
  /** @param key - New subtree. @param type - Logical assembly. @param at - Local datum.
   * No optical target is allocated until a physical child contributes triangles. */
  function group(key: string, type: Kind, at: V) {
    add(key, type, at, [], () => {}, -1);
  }
  /** A rotated box cannot be replaced by its enclosing AABB. Eight shared
   * corners keep the seams exactly aligned even with the ram extended.
   * @param m - Active representation. @param paint - Material binding.
   * @param at - Centre in bed space. @param size - Full lengths in bed space. */
  function block(m: Pen, paint: Paint, at: V, size: V) {
    if (!angle) {
      m.box(paint, point(at), size);
      return;
    }
    const [x, y, z] = at,
      [w, h, l] = size;
    /** @param i - Transverse sign. @param j - Height sign. @param k - Longitudinal sign.
     * @returns One corner of the stock in unit space. */
    const v = (i: number, j: number, k: number) =>
      point([x + (i * w) / 2, y + (j * h) / 2, z + (k * l) / 2]);
    for (const a of sides) {
      m.face(paint, [a, 0, 0], v(a, -1, -1), v(a, 1, -1), v(a, 1, 1), v(a, -1, 1));
      m.face(paint, axis([0, a, 0]), v(-1, a, -1), v(1, a, -1), v(1, a, 1), v(-1, a, 1));
      m.face(paint, axis([0, 0, a]), v(-1, -1, a), v(1, -1, a), v(1, 1, a), v(-1, 1, a));
    }
  }
  /** @param key - Stable address. @param type - Construction type. @param paint - Single slot.
   * @param at - Centre in bed metres. @param size - Full extents. @param last - Last visible level. */
  function box(key: string, type: Kind, paint: Paint, at: V, size: V, last = 2) {
    add(
      key,
      type,
      at,
      [paint],
      (m) => {
        block(m, paint, at, size);
      },
      last,
    );
  }
  /** @param key - Stable address. @param type - Construction type. @param paint - Single slot.
   * @param a - First endpoint. @param b - Second endpoint. @param r - Radius in metres.
   * @param last - Last visible level. @param n - Near angular resolution. */
  function rod(key: string, type: Kind, paint: Paint, a: V, b: V, r: number, last = 2, n = 14) {
    add(
      key,
      type,
      mid(a, b),
      [paint],
      (m) => {
        m.rod(paint, point(a), point(b), r, samples(m, n));
      },
      last,
    );
  }
  /** @param key - Stable address. @param type - Structural role. @param paint - Single slot.
   * @param a - First endpoint. @param b - Second endpoint. @param w - Crosswise thickness.
   * @param h - In-plane thickness. @param last - Last visible level. */
  function beam(key: string, type: Kind, paint: Paint, a: V, b: V, w: number, h: number, last = 2) {
    add(
      key,
      type,
      mid(a, b),
      [paint],
      (m) => {
        m.beam(paint, point(a), point(b), w, h);
      },
      last,
    );
  }
  return { t, d, p, L, W, X, H, point, axis, add, group, block, box, rod, beam };
}
/** Shared dimensions and drawing primitives of one mounted body. */
export type Bed = ReturnType<typeof bed>;
/** @param a - Start. @param b - End. @returns Centre independent of tessellation. */
export const mid = (a: V, b: V): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** Rear-mounted access ladder with constant rail clearances. Only rungs finer
 * than the far sampling distance are culled. @param b - Bed.
 * @param x - Lateral centre. @param y - Top landing. @param z - Face attachment. */
export function ladder(b: Bed, x: number, y: number, z: number) {
  const w = Math.min(0.42, 0.28 * b.W);
  b.group("ladder", "Ladder", [x, 0, z]);
  for (const i of sides) {
    const k = "ladder." + flank(i),
      u = x + (i * w) / 2;
    b.rod(k, "Rail", "steel", [u, 0, z - 0.095], [u, y, z - 0.095], 0.021);
    for (const j of [0.12, 0.88])
      b.rod(
        k + ".post" + String(Math.round(j * 100)),
        "Support",
        "steel",
        [u, y * j, z - 0.095],
        [u, y * j, z + 0.02],
        0.016,
        1,
      );
  }
  // Keep rung pitch near a shoe length while distributing end clearances equally.
  const n = Math.max(3, Math.round(y / 0.29));
  for (let i = 0; i < n; i++) {
    const v = (y * (i + 0.5)) / n;
    b.rod(
      "ladder.step" + String(i),
      "Rung",
      "chrome",
      [x - w / 2, v, z - 0.095],
      [x + w / 2, v, z - 0.095],
      0.016,
      i % 2 ? 1 : 2,
      10,
    );
  }
}
