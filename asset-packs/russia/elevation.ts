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

/** One vertical chart. Offset the origin before yaw so an annex can reuse
 * the same entrance, lancet or bell arch as the principal facade. */
export class Bay extends Elevation {
  /** @param d - Worker-local schedule. @param origin - World chart centre at floor level.
   * @param yaw - Outward azimuth in radians from +Z. */
  constructor(
    d: Draft,
    readonly origin: V,
    yaw = 0,
  ) {
    super(d, yaw, 0);
  }
  /** @param u - Lateral offset. @param y - Rise. @param z - Outward offset.
   * @returns Site coordinates in metres after rotating around the local origin. */
  override at(u: number, y: number, z = 0): V {
    const [x, base, t] = this.origin;
    return [x + this.nz * u + this.nx * z, base + y, t + this.nz * z - this.nx * u];
  }
  /** @param u - Offset along the current wall. @param y - Rise. @param z - Projection.
   * @returns A parallel chart with a new horizontal centre and spring datum. */
  offset(u: number, y: number, z = 0) {
    return new Bay(this.d, this.at(u, y, z), this.yaw);
  }
}
