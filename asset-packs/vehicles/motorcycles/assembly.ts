import { curveSamples } from "../fabrication/curves";
import { type Panel } from "../fabrication/panels";
import { layout } from "./layout";
import {
  type Paint,
  type V,
  type Pen,
  type Ring,
  type Fold,
  mix,
  casework,
  cuts,
  loft,
} from "./forms";
import type { MotorcycleParameters } from "./parameters";
import type { Component, Socket } from "./catalog";

/** Per-job construction ledger. All points are unscaled asset metres.
 * Stable paths are declared at preparation, along with the last LOD
 * that can really return a hit. Only build invokes the drawing callbacks. */
export class Bike {
  /** One unrotated vehicle frame, including the optional rigid passenger pod. */
  readonly d: ReturnType<typeof layout>;
  /** Worker-private callbacks; never sent to a renderer or durable store. */
  readonly parts: Panel<Paint>[] = [];
  /** Coarse collision envelopes, independent of drawing detail. */
  readonly proxies: { id: string; at: V; size: V }[] = [];
  /** Attachment datums in the same coordinates as the panels. */
  readonly sockets: { id: string; role: Socket; at: V }[] = [];
  /** @param p - Fully checked controls. @param serial - Stable cosmetic seed. */
  constructor(
    readonly p: MotorcycleParameters,
    readonly serial: number,
  ) {
    this.d = layout(p);
  }
  /** @param paint - Registered swatch. @returns Itself; no livery override across sections. */
  finish(paint: Paint) {
    return paint;
  }
  /** @param id - Hierarchical owner path. @param type - Registered type.
   * @param at - Owner datum. @param paints - Exhaustive swatches on this part.
   * @param draw - Bounded drawing callback. @param last - Last visible level. */
  part(
    id: string,
    type: Component,
    at: V,
    paints: readonly Paint[],
    draw: (m: Pen) => void,
    last = 2,
  ) {
    this.parts.push({ id, type, at, paints, draw, last });
  }
  /** @param id - Logical assembly. @param type - Aggregate type. @param at - Datum.
   * No exactPart reference: an invisible grouping has no hittable triangles. */
  group(id: string, type: Component, at: V) {
    this.part(id, type, at, [], () => undefined, -1);
  }
  /** @param id - Part with cylindrical stock. @param type - Semantic type.
   * @param paint - Swatch. @param a - First end. @param b - Other end.
   * @param r - Radius in metres. @param last - Lowest visible detail.
   * @param centre - Keep the setup datum fixed when hidden ends shorten. */
  rod(
    id: string,
    type: Component,
    paint: Paint,
    a: V,
    b: V,
    r: number,
    last = 2,
    centre: V = mix(a, b),
  ) {
    this.part(
      id,
      type,
      centre,
      [paint],
      (m) => {
        // Turned stanchions and collars catch highlights along their axis.
        // Keep the end cuts flat; do not smooth arbitrary angular fasteners.
        const count =
          r >= 0.04
            ? curveSamples(m, [20, 32, 44, 56], [12, 16, 20, 24], 10)
            : curveSamples(m, [8, 12, 16, 20], [6, 8, 8, 10], 5);
        m.rod(paint, a, b, r, count, true, true);
      },
      last,
    );
  }
  /** @param id - Part path. @param type - Semantic type. @param paint - Colour role.
   * @param points - Path of the bent pipe. @param r - Radius. @param last - Last real LOD. */
  tube(
    id: string,
    type: Component,
    paint: Paint,
    points: readonly [V, V, ...V[]],
    r: number,
    last = 2,
  ) {
    this.part(
      id,
      type,
      points[0],
      [paint],
      (m) => {
        let prev = points[0];
        for (const point of points.slice(1)) {
          m.rod(paint, prev, point, r, cuts(m, 12, 8, 5));
          prev = point;
        }
      },
      last,
    );
  }
  /** @param id - Panel owner. @param type - Catalog token. @param paint - Stock.
   * @param at - Datum. @param rings - Increasing longitudinal formers.
   * @param exp - Cross-section exponent. @param sharp - Folded facets.
   * @param last - Last visible LOD. */
  shell(
    id: string,
    type: Component,
    paint: Paint,
    at: V,
    rings: readonly Ring[],
    exp = 0.72,
    sharp: Fold = false,
    last = 2,
  ) {
    this.part(
      id,
      type,
      at,
      [paint],
      (m) => {
        loft(m, paint, rings, exp, sharp);
      },
      last,
    );
  }
  /** @param id - Insert. @param type - Catalog token. @param paint - Swatch.
   * @param at - Centre. @param size - Full XYZ dimensions. @param last - Last LOD.
   * @param rounded - Pressed corners rather than square cut stock. */
  box(id: string, type: Component, paint: Paint, at: V, size: V, last = 2, rounded = false) {
    this.part(
      id,
      type,
      at,
      [paint],
      (m) => {
        if (rounded && m.level < 2) loft(m, paint, casework(at, size), 0.42);
        else m.box(paint, at, size);
      },
      last,
    );
  }
  /** @param id - Existing owner. @param at - Proxy centre. @param size - Full dimensions. */
  proxy(id: string, at: V, size: V) {
    this.proxies.push({ id, at, size });
  }
  /** @param id - Existing owner. @param role - Interface type. @param at - Socket centre. */
  port(id: string, role: Socket, at: V) {
    this.sockets.push({ id, role, at });
  }
}
