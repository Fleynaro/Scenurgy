import type { Draft, Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { Church } from "./parameters";

/** Per-job construction context. Zero and one are the distant drawings;
 * two through five are independent close inspection budgets. */
export interface Site {
  readonly p: Church;
  readonly d: Draft;
  readonly q: number;
  /** Public thresholds collected as actual portal bays are built. */
  readonly entries?: {id:string;position:V;yaw:number}[];
}
/** One vertical chart. Offset the origin before yaw so an annex can reuse
 * the same entrance, lancet or bell arch as the principal facade. */
export class Bay extends Elevation {
  constructor(
    d: Draft,
    readonly origin: V,
    yaw = 0,
  ) {
    super(d, yaw, 0);
  }
  override at(u: number, y: number, z = 0): V {
    const [x, base, t] = this.origin;
    return [x + this.nz * u + this.nx * z, base + y, t + this.nz * z - this.nx * u];
  }
  /** @returns A parallel chart with a new horizontal centre and spring datum. */
  offset(u: number, y: number, z = 0) {
    return new Bay(this.d, this.at(u, y, z), this.yaw);
  }
}
/** @param a - Yaw around the vertical axis; zero looks towards +Z.
 * @returns A station on a parallel of the turned stock. */
export function orbit(c: V, a: number, r: number, h: number): V {
  return [c[0] + r * Math.sin(a), c[1] + h, c[2] + r * Math.cos(a)];
}
/** A closed shell of revolution. Adjacent profiles share one occurrence and
 * one draw. Radial pleats scale homothetically to keep every quad planar.
 * @param contour - Ordered [rise,radius] pairs; equal heights form cornices.
 * @param sides - Wedges, even and divisible by the rib count when fluted.
 * @param ribs - Raised ridges; zero gives a plain surface.
 * @param openBottom - Omit the lower closure for a plain hanging bell.
 */
export function turn(
  d: Draft,
  parent: string,
  id: string,
  type: string,
  role: Finish,
  c: V,
  contour: readonly (readonly [number, number])[],
  sides: number,
  ribs = 0,
  openBottom = false,
) {
  const da = (2 * Math.PI) / sides;
  const rings = contour.map(([h, r]) =>
    Array.from({ length: sides }, (_, i) =>
      orbit(c, (i - 0.5) * da, r * (ribs && !(i % (sides / ribs)) ? 1.032 : 1), h),
    ),
  );
  const base = rings.at(0),
    top = rings.at(-1);
  if (!base || !top) throw Error("Missing turned profile");
  // The end plates must stay convex even on a fluted top. A centre fan
  // avoids spanning concavities and still uses the true rib boundary.
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides,
      angle = i * da;
    for (let k = 1; k < rings.length; k++) {
      const low = rings[k - 1],
        high = rings[k],
        a = low?.[i],
        b = low?.[j],
        e = high?.[j],
        f = high?.[i];
      if (!a || !b || !e || !f) throw Error("Incomplete metal gore");
      const vertical = a[1] === f[1];
      d.face(
        id,
        type,
        role,
        vertical
          ? [
              0,
              Math.hypot(a[0] - c[0], a[2] - c[2]) > Math.hypot(f[0] - c[0], f[2] - c[2]) ? 1 : -1,
              0,
            ]
          : [Math.sin(angle), 0, Math.cos(angle)],
        [a, b, e, f],
        { parent },
      );
    }
    if (ribs)
      for (const ring of [base, top]) {
        const a = ring[i],
          b = ring[j];
        if (!a || !b) throw Error("Invalid end");
        d.face(id, type, role, [0, ring === base ? -1 : 1, 0], [[c[0], a[1], c[2]], a, b], {
          parent,
        });
      }
  }
  if (!ribs) {
    if (!openBottom) d.face(id, type, role, [0, -1, 0], base, { parent });
    d.face(id, type, role, [0, 1, 0], top, { parent });
  }
}
/** @returns An opening with a circular spring and an optional raised apex.
 * Squeezing the horizontal coordinates near the apex sharpens the profile
 * without folding the jambs back past the supporting piers. */
function arc(e: Bay, a: number, r: number, h: number, z: number, peak: number) {
  const y = Math.sin(a);
  return e.at(Math.cos(a) * r, h * y * (1 - peak * Math.abs(Math.cos(a)) * 0.54), z);
}
/** Front voussoir ribbon, circular oculus surround, or deep arcade.
 * @param e - Origin at the spring. @param inset - Extrude to a second parallel
 * wall; omit the core for an actual through arch. @param full - Complete ring. */
export function arch(
  { q }: Site,
  e: Bay,
  parent: string,
  id: string,
  type: string,
  role: Finish,
  r: number,
  h: number,
  z: number,
  t: number,
  peak = 0,
  inset = 0,
  full = false,
) {
  const n = (full ? 2 : 1) * (4 + q * 2);
  for (let i = 0; i < n; i++) {
    const a = ((full ? 2 : 1) * Math.PI * i) / n,
      b = ((full ? 2 : 1) * Math.PI * (i + 1)) / n,
      inner = arc(e, a, r, h, z, peak),
      next = arc(e, b, r, h, z, peak),
      outer = arc(e, a, r + t, h + t, z, peak),
      end = arc(e, b, r + t, h + t, z, peak);
    e.d.face(id, type, role, [e.nx, 0, e.nz], [inner, next, end, outer], { parent });
    if (inset > 0) {
      const inside = arc(e, a, r, h, z - inset, peak),
        rear = arc(e, b, r, h, z - inset, peak),
        back = arc(e, a, r + t, h + t, z - inset, peak),
        tip = arc(e, b, r + t, h + t, z - inset, peak),
        theta = (a + b) / 2,
        u = e.nz * Math.cos(theta),
        v = -e.nx * Math.cos(theta),
        y = Math.sin(theta);
      e.d.face(id, type, role, [-u, -y, -v], [inner, next, rear, inside], { parent });
      e.d.face(id, type, role, [u, y, v], [outer, end, tip, back], { parent });
      e.d.face(id, type, role, [-e.nx, 0, -e.nz], [inside, rear, tip, back], { parent });
    }
  }
}
/** @param full - True for a rosette, false for a half-round fanlight.
 * A fan of triangles also supports the mildly cusped onion-like arch. */
export function medallion(
  { q }: Site,
  e: Bay,
  parent: string,
  id: string,
  type: string,
  role: Finish,
  r: number,
  h: number,
  z: number,
  peak = 0,
  full = false,
) {
  const n = (full ? 2 : 1) * (4 + q * 2);
  for (let i = 0; i < n; i++) {
    const a = ((full ? 2 : 1) * Math.PI * i) / n,
      b = ((full ? 2 : 1) * Math.PI * (i + 1)) / n;
    e.d.face(
      id,
      type,
      role,
      [e.nx, 0, e.nz],
      [e.at(0, 0, z), arc(e, a, r, h, z, peak), arc(e, b, r, h, z, peak)],
      { parent },
    );
  }
}
/** @param origin - Centre at eaves. Two rectangular rings form a four-way
 * hipped roof rising to a flat lantern seat; the ridge is never degenerate. */
export function hip({ d, p }: Site, id: string, origin: V, w: number, l: number, rise: number) {
  const [x, y, z] = origin,
    dx = w / 2 + p.eaves,
    dz = l / 2 + p.eaves,
    setback = Math.min(dx, dz) * 0.79;
  const node = (i: number, t: number): V => [
    x + (i === 0 || i === 3 ? -1 : 1) * (dx - t * setback),
    y + t * rise,
    z + (i < 2 ? 1 : -1) * (dz - t * setback),
  ];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    d.face(
      id + ".roof",
      "RoofPlane",
      "roof",
      [0, 1, 0],
      [node(i, 0), node(j, 0), node(j, 1), node(i, 1)],
      { parent: id },
    );
  }
  d.face(
    id + ".roof",
    "RoofPlane",
    "roof",
    [0, 1, 0],
    [0, 1, 2, 3].map((i) => node(i, 1)),
    { parent: id },
  );
  d.box(id + ".coping", "Cornice", "light", [x, y - 0.105, z], [dx * 2, 0.21, dz * 2], {
    parent: id,
  });
}
