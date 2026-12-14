import { layout } from "./layout";
import type { AircraftParameters } from "./parameters";
import type { V, Pen, Paint, Part } from "./patches";
export { Pen, slot, type V, type Paint, type Part } from "./patches";

/** Port +Z is the actuator axis, entry direction or support normal. */
type Role = "hinge" | "mount" | "entry" | "support" | "slide";
/** The fabrication inventory is disposable. It never crosses a worker
 * boundary. The sealed recipe retains only values, poses and slot names. */
export class Aircraft {
  /** Parts in stable construction order. */ readonly parts: Part[] = [];
  /** All stations use one common analytic envelope. */ readonly d: ReturnType<typeof layout>;
  /** Absolute joint origins and axes prior to conversion to local space. */
  readonly joints: { id: string; at: V; axis: V; kind: Role }[] = [];
  /** Conservative proxy centres and full dimensions in asset metres. */
  readonly proxies: { id: string; at: V; size: V }[] = [];
  /** @param p - Canonical assignment. @param seed - Cosmetic variation only. */
  constructor(
    readonly p: AircraftParameters,
    readonly seed = 75,
  ) {
    this.d = layout(p);
  }
  /** @param id - Dotted semantic occurrence. @param type - Local vocabulary key.
   * @param at - Datum in asset metres. @param paints - Possible surface roles.
   * @param draw - Geometry closure. @param last - Last visible representation. */
  add(id: string, type: string, at: V, paints: readonly Paint[], draw: (m: Pen) => void, last = 2) {
    this.parts.push({ id, type, at, paints, draw, last });
  }
  /** @param id - Component. @param type - Kind. @param paint - Surface.
   * @param at - Centre. @param size - Full extents. @param last - Last visible LOD. */
  box(id: string, type: string, paint: Paint, at: V, size: V, last = 2) {
    this.add(
      id,
      type,
      at,
      [paint],
      (m) => {
        m.box(paint, at, size);
      },
      last,
    );
  }
  /** @param id - Owning part. @param at - Joint centre. @param axis - Nonzero direction.
   * @param kind - Mechanical interface. The emitted asset remains a static pose. */
  joint(id: string, at: V, axis: V, kind: Role = "hinge") {
    this.joints.push({ id, at, axis, kind });
  }
  /** @param id - Owner. @param at - Absolute centre. @param size - Full box dimensions. */
  collider(id: string, at: V, size: V) {
    this.proxies.push({ id, at, size });
  }
}
