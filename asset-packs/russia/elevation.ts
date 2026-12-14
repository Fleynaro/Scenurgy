import type { Draft, Finish, V } from "@scenurgy/buildings-pack/houses/draft";

/** Wall coordinates: u is horizontal looking from outside, y measured from grade,
 * z increases towards the observer. Positive rotations about +Y move the front
 * chart to the right return, then to the yard. Thus every pane's last face is
 * exactly the exterior quad expected by the common window shader. */
export class Elevation {
  readonly nx: number;
  readonly nz: number;
  constructor(
    readonly d: Draft,
    readonly yaw: number,
    private readonly distance: number,
  ) {
    this.nx = Math.sin(yaw);
    this.nz = Math.cos(yaw);
  }
  /** Convert one local point to site metres. */
  at(u: number, y: number, z = 0): V {
    return [
      this.nx * (this.distance + z) + this.nz * u,
      y,
      this.nz * (this.distance + z) - this.nx * u,
    ];
  }
  /** A positive-thickness fabrication member. Thin reveal rails are visual stock,
   * not extra collision proxies; the foundation and closed core carry the load. */
  box(
    parent: string,
    id: string,
    type: string,
    role: Finish,
    u: number,
    y: number,
    z: number,
    w: number,
    h: number,
    t: number,
    solid = false,
    pitch = 0,
  ) {
    this.d.box(id, type, role, this.at(u, y, z), [w, h, t], {
      parent,
      rotateY: this.yaw,
      rotateX: pitch,
      solid,
    });
  }
  /** A single outward quad; for simplified distant relief, never a collider. */
  face(
    parent: string,
    id: string,
    type: string,
    role: Finish,
    u: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ) {
    this.d.face(
      id,
      type,
      role,
      [this.nx, 0, this.nz],
      [
        this.at(u - w / 2, y - h / 2, z),
        this.at(u + w / 2, y - h / 2, z),
        this.at(u + w / 2, y + h / 2, z),
        this.at(u - w / 2, y + h / 2, z),
      ],
      { parent },
    );
  }
}
