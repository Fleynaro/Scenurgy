import type { TruckParameters } from "./parameters";
import type { Unit } from "./layout";
import type { Paint } from "./materials";
import { PanelWriter, type Panel, type V } from "../fabrication/panels";
export { slot, type V } from "../fabrication/panels";
export type { Paint } from "./materials";
/** Bind the shared writer to this family's independently pinned swatches. */
export const Pen = PanelWriter<Paint>;
export type Pen = PanelWriter<Paint>;
export type Part = Panel<Paint>;
/** Short-lived assembly plan shared by geometry and the logical inventory. */
export class Truck {
  readonly parts: Part[] = [];

  /** @param p - Canonical dimensions, finish and equipment. @param d - Resolved unit frame. @param seed - Deterministic plate serial. */
  constructor(
    readonly p: TruckParameters,
    readonly d: Unit,
    readonly seed = 75,
  ) {}
  /** @param paint - Requested module finish. @returns Independent trailer
   * livery without fragmenting the shared draws for steel and rubber. */
  finish(paint: Paint): Paint {
    return this.d.index > 0 && paint === "body"
      ? this.d.index === 1
        ? "trailer"
        : "second"
      : paint;
  }
  /** @param id - Stable path. @param type - Catalog type. @param paint - Sole finish.
   * @param at - Centre in unit space. @param size - Full dimensions.
   * @param last - Last representation that contains the part. */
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
  /** @param id - Stable hierarchical address. @param type - Registered type.
   * @param at - Absolute asset datum, converted to parent space by construction.
   * @param paints - Possible finishes on this instance. @param draw - Fabricator.
   * @param last - Last level with real surfaces. A group uses minus one. */
  add(id: string, type: string, at: V, paints: readonly Paint[], draw: (m: Pen) => void, last = 2) {
    this.parts.push({ id, type, at, paints, draw, last });
  }
}
