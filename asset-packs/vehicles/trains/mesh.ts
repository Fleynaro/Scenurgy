import { PanelWriter, type Panel, type V } from "../fabrication/panels";
import type { Paint } from "./materials";
import type { TrainParameters, Kind } from "./parameters";
import type { Frame } from "./track";
export type { V, Paint };
export const Pen = PanelWriter<Paint>;
export type Pen = PanelWriter<Paint>;
/** All fitting points use metres in this rigid assembly's coordinates.
 * A swivelling bogie uses a separate frame with the same physical floor. */
export interface Dimensions extends Frame {
  readonly id: string;
  readonly kind: Kind;
  readonly index: number;
  readonly length: number;
  readonly width: number;
  readonly height: number;
  readonly deck: number;
  readonly cab: boolean;
  readonly reverse: boolean;
}
/** A seat, entrance, joint or rail contact may be required at every LOD even
 * if the metal or upholstery near that datum collapses into a simpler mesh. */
type Role = "seat" | "entry" | "mount" | "railContact" | "coupling" | "guideContact";
interface Marker {
  readonly id: string;
  readonly role: Role;
  readonly at: V;
  readonly suffix: string;
}
interface Proxy {
  readonly id: string;
  readonly at: V;
  readonly size: V;
  readonly suffix: string;
}
/** One short-lived worker plan. No renderer objects or typed buffers in
 * the durable construction. Parts stay distinct across merged paint runs. */
export class Car {
  readonly parts: Panel<Paint>[] = [];
  readonly ports: Marker[] = [];
  readonly proxies: Proxy[] = [];
  readonly p: TrainParameters & { readonly scale: number };
  /** @param p - Fully resolved local settings. @param d - Pose and stock envelope.
   * @param seed - Feature-addressed cosmetic variation. All stock dimensions
   * are already metres, so the shared chassis writer must not rescale them. */
  constructor(
    p: TrainParameters,
    readonly d: Dimensions,
    readonly seed = 0,
    readonly interactive = false,
  ) {
    this.p = { ...p, scale: 1 };
  }
  /** @param paint - Semantic finish. @returns Its car-local palette key. */
  finish(paint: Paint) {
    return paint;
  }
  /** @param id - Hierarchical owner path. @param type - Catalog type. @param at - Pivot.
   * @param paints - Possible slots. @param draw - Level-specific fabrication.
   * @param last - Last visible level, minus one for an organisational parent. */
  add(id: string, type: string, at: V, paints: readonly Paint[], draw: (m: Pen) => void, last = 2) {
    this.parts.push({ id, type, at, paints, draw, last });
  }
  /** @param id - Relative path. @param type - Catalog type. @param paint - Sole slot.
   * @param at - Box centre. @param size - Full XYZ extents. @param last - Coarsest visible level. */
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
  /** @param id - Owning component. @param role - Interface. @param at - Contact point.
   * @param suffix - Distinguishes multiple uses of a single panel. */
  port(id: string, role: Role, at: V, suffix = "port") {
    this.ports.push({ id, role, at, suffix });
  }
  /** @param id - Solid owner. @param at - Centre. @param size - Full lengths.
   * @param suffix - Stable key for a piece of a compound collider. */
  proxy(id: string, at: V, size: V, suffix = "proxy") {
    this.proxies.push({ id, at, size, suffix });
  }
}
