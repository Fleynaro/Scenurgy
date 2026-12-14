import type { Vec3 } from "@scenurgy/contracts";
import { PanelWriter, add, sub, mul, cross } from "../panel-writer";
import type { TieControls } from "./parameters";
import type { Role, Finish } from "./identity";

export type Detail = 0 | 1 | 2;
/** One persistent semantic owner; the callback is used only for requested LODs.
 * Coordinates are in metres relative to the deck centre. Parentage is structural;
 * we derive the corresponding parent-relative poses in construction.ts. */
export interface Piece {
  readonly id: string;
  readonly role: Role;
  readonly parent: string | undefined;
  readonly at: Vec3;
  readonly coat: Finish;
  readonly through: Detail;
  readonly draw: (w: Writer) => void;
}
export type Put = (
  id: string,
  role: Role,
  parent: string | undefined,
  at: Vec3,
  coat: Finish,
  draw: Piece["draw"],
  through?: Detail,
) => void;
/** @param v - Nonzero axis. @returns Its unit direction. */
export const unit = (v: Vec3) => mul(v, 1 / Math.hypot(...v));
/** @param p - Admitted controls. @returns Frame shared by windows, shell, hatch,
 * pilot, floor and lights. The pod stays centred when parked: the bottom 65 mm
 * of each array becomes a replaceable runner instead of moving the eye. */
export function layout(p: TieControls) {
  const cy = p.height / 2,
    pod: Vec3 = [0, cy, 0],
    floor = cy - 0.92,
    seatY = floor + p.seatHeight,
    seatZ = -0.15 + p.slide;
  const hatchR = p.hatch / 2,
    roof = cy + Math.sqrt(p.radius ** 2 - hatchR ** 2),
    front = Math.sqrt(p.radius ** 2 - p.port ** 2);
  const eye: Vec3 = [0, seatY + 0.69, seatZ + 0.03],
    seat: Vec3 = [0, seatY, seatZ],
    mouth: Vec3 = [0, roof + 0.036, 0];
  // +Y is up, +Z is forward; a negative X rotation lifts the forward edge.
  const theta = (p.opening * Math.PI) / 180,
    lidUp: Vec3 = [0, Math.cos(theta), -Math.sin(theta)],
    lidFront: Vec3 = [0, Math.sin(theta), Math.cos(theta)];
  const hinge: Vec3 = [0, mouth[1], -hatchR - 0.038],
    lid = add(hinge, mul(lidFront, hatchR + 0.038));
  const grip = (side: number): Vec3 => [(side * p.gripSpan) / 2, cy - 0.18, p.yokeReach];
  const lights = (side: number): Vec3 => [side * 0.67, cy + 0.44, 0.12];
  return {
    cy,
    pod,
    floor,
    seat,
    seatY,
    seatZ,
    eye,
    mouth,
    hatchR,
    roof,
    front,
    hinge,
    lidUp,
    lidFront,
    lid,
    theta,
    grip,
    lights,
  };
}
export type Layout = ReturnType<typeof layout>;
/** Material-coalesced fabrication. Never allocate one Babylon mesh per indicator. */
export class Writer extends PanelWriter<TieControls, Finish> {
  protected coat: Finish = "hull";
  /** @param part - Planned physical occurrence. Hide the entire range when the
   * requested representation omits it. Never transfer placeholder geometry. */
  emit(part: Piece) {
    if (this.level > part.through) return;
    this.owner = part.id;
    this.coat = part.coat;
    part.draw(this);
  }
  /** A ruled beam from A to B. U and V are half-edge vectors, normally perpendicular.
   * End widths may taper independently, giving a true profile to pylon fairings.
   * Faces use exterior directions, so reflecting the span never reverses normals. */
  beam(a: Vec3, b: Vec3, u: Vec3, v: Vec3, t = u, h = v) {
    const axis = sub(b, a);
    const corner = (x: number, y: number, end = false) =>
      add(end ? b : a, add(mul(end ? t : u, x), mul(end ? h : v, y)));
    for (const k of [-1, 1]) {
      this.sheet(
        mul(axis, k),
        corner(-1, -1, k > 0),
        corner(1, -1, k > 0),
        corner(1, 1, k > 0),
        corner(-1, 1, k > 0),
      );
      this.sheet(mul(u, k), corner(k, -1), corner(k, 1), corner(k, 1, true), corner(k, -1, true));
      this.sheet(mul(v, k), corner(-1, k), corner(1, k), corner(1, k, true), corner(-1, k, true));
    }
  }
  /** A bar centred on an arbitrary line in a panel. The cross product gives
   * constant apparent width on sloping edges rather than world-X stretching. */
  bar(a: Vec3, b: Vec3, normal: Vec3, width: number, depth: number) {
    this.beam(a, b, mul(normal, depth / 2), mul(unit(cross(normal, sub(b, a))), width / 2));
  }
}
/** @param p - Physical controls. @param lod - Requested geometry level.
 * @param pieces - Detached drawing. @param signal - Worker cancellation fence. */
export function fabricate(
  p: TieControls,
  lod: number,
  pieces: readonly Piece[],
  signal?: AbortSignal,
) {
  return new Writer("pod", p, lod, 1).build((w) => {
    for (const piece of pieces) {
      signal?.throwIfAborted();
      w.emit(piece);
    }
  });
}
