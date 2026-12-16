import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Contact, Hull } from "./contacts";
import { nodeWidth, slot, type ContactShell } from "./contact-shell";

const tolerance = 1e-8;

/** World offset or velocity projected into one oriented hull's frame. */
function local(vector: Vector3, hull: Hull, out: Vector3) {
  const [x, y, z] = hull.axes;
  return out.set(Vector3.Dot(vector, x), Vector3.Dot(vector, y), Vector3.Dot(vector, z));
}

/** Within each angular slice, a compound cell translates through fixed
 * triangle stock. All thirteen separating axes keep their orientation. */
class BoxTriangle {
  private readonly a = Vector3.Zero();
  private readonly b = Vector3.Zero();
  private readonly c = Vector3.Zero();
  private readonly edge = Vector3.Zero();
  private readonly other = Vector3.Zero();
  private readonly normal = Vector3.Zero();
  private readonly axis = Vector3.Zero();
  private readonly entry = Vector3.Zero();
  private readonly overlap = Vector3.Zero();
  private readonly basis = [Vector3.Right(), Vector3.Up(), new Vector3(0, 0, 1)];
  private enter = 0;
  private exit = 0;
  private depth = 0;
  private readonly v: Vector3;
  private readonly axes: readonly [Vector3, Vector3, Vector3];
  private readonly center = Vector3.Zero();
  private readonly projected = Vector3.Zero();
  private readonly delta = Vector3.Zero();
  private half = Vector3.Zero();
  private contact: Contact | undefined;

  constructor(
    private readonly box: Hull,
    private readonly surface: Hull,
    private readonly reverse: boolean,
  ) {
    this.v = local(box.velocity.subtract(surface.velocity), box, Vector3.Zero());
    const [x, y, z] = box.axes;
    this.axes = [
      local(x, surface, Vector3.Zero()),
      local(y, surface, Vector3.Zero()),
      local(z, surface, Vector3.Zero()),
    ];
  }

  /** Intersect one unit-axis interval; stationary separation rejects immediately. */
  private interval(n: Vector3) {
    const r =
      this.half.x * Math.abs(n.x) + this.half.y * Math.abs(n.y) + this.half.z * Math.abs(n.z);
    const a = Vector3.Dot(this.a, n);
    const b = Vector3.Dot(this.b, n);
    const c = Vector3.Dot(this.c, n);
    const low = Math.min(a, b, c) - r;
    const high = Math.max(a, b, c) + r;
    const v = Vector3.Dot(this.v, n);
    const depth = Math.min(-low, high);
    if (depth < this.depth) {
      this.depth = depth;
      n.scaleToRef(-low < high || (-low === high && v >= 0) ? 1 : -1, this.overlap);
    }
    if (Math.abs(v) < tolerance) return depth >= 0;
    const from = (v > 0 ? low : high) / v;
    if (from > this.enter) {
      this.enter = from;
      n.scaleToRef(v > 0 ? 1 : -1, this.entry);
    }
    this.exit = Math.min(this.exit, (v > 0 ? high : low) / v);
    return this.enter <= this.exit && this.exit >= 0;
  }

  private edges(edge: Vector3) {
    for (const n of this.basis) {
      Vector3.CrossToRef(edge, n, this.axis);
      if (this.axis.lengthSquared() > tolerance ** 2 && !this.interval(this.axis.normalize()))
        return false;
    }
    return true;
  }

  private vertex(data: Float32Array, i: number, out: Vector3) {
    const [x, y, z] = this.axes;
    const d = this.delta.set(
      slot(data, i) - this.center.x,
      slot(data, i + 1) - this.center.y,
      slot(data, i + 2) - this.center.z,
    );
    out.set(Vector3.Dot(x, d), Vector3.Dot(y, d), Vector3.Dot(z, d));
  }

  /** Only keep the first confirmed face. Existing overlap resolves along
   * minimum translation, but mere separating contact does not bounce. */
  private face(data: Float32Array, i: number, seconds: number, offset: Vector3) {
    this.enter = -Infinity;
    this.exit = this.contact?.time ?? seconds;
    this.depth = Infinity;
    this.vertex(data, i, this.a);
    this.vertex(data, i + 3, this.b);
    this.vertex(data, i + 6, this.c);
    for (const n of this.basis) if (!this.interval(n)) return;
    this.b.subtractToRef(this.a, this.edge);
    this.c.subtractToRef(this.a, this.other);
    Vector3.CrossToRef(this.edge, this.other, this.normal);
    if (this.normal.lengthSquared() <= tolerance ** 2 || !this.interval(this.normal.normalize()))
      return;
    if (!this.edges(this.edge) || !this.edges(this.other)) return;
    this.c.subtractToRef(this.b, this.edge);
    if (!this.edges(this.edge)) return;
    const time = Math.max(0, this.enter);
    if (this.contact && this.contact.time <= time) return;
    const normalInCell = this.depth >= 0 ? this.overlap : this.entry;
    if (this.depth <= tolerance && Vector3.Dot(this.v, normalInCell) <= 0) return;
    // Anchor torque at the actual surface instead of the old hull-centre guess.
    this.v.scaleToRef(time, this.delta);
    Vector3.ProjectOnTriangleToRef(this.delta, this.a, this.b, this.c, this.projected);
    const at = this.projected.applyRotationQuaternion(this.box.rotation);
    at.addInPlace(this.box.position).addInPlace(offset);
    this.surface.velocity.scaleAndAddToRef(time, at);
    const normal = normalInCell.applyRotationQuaternion(this.box.rotation);
    if (this.reverse) normal.negateInPlace();
    this.contact = { time, normal, at, depth: Math.max(0, this.depth) };
  }

  sweep({ nodes, triangles }: ContactShell, seconds: number) {
    const relative = this.box.position.subtract(this.surface.position);
    const drift = local(this.box.velocity.subtract(this.surface.velocity), this.surface, Vector3.Zero())
      .scaleInPlace(seconds);
    const [x, y, z] = this.axes;
    for (const { offset, half } of this.box.cells) {
      this.half = half;
      relative.addToRef(offset, this.delta);
      const p = local(this.delta, this.surface, this.center);
      // Swept bounds in shell space; only surviving leaves pay for SAT.
      const rx = Math.abs(x.x) * half.x + Math.abs(y.x) * half.y + Math.abs(z.x) * half.z + tolerance;
      const ry = Math.abs(x.y) * half.x + Math.abs(y.y) * half.y + Math.abs(z.y) * half.z + tolerance;
      const rz = Math.abs(x.z) * half.x + Math.abs(y.z) * half.y + Math.abs(z.z) * half.z + tolerance;
      const x0 = p.x - rx + Math.min(0, drift.x), x1 = p.x + rx + Math.max(0, drift.x);
      const y0 = p.y - ry + Math.min(0, drift.y), y1 = p.y + ry + Math.max(0, drift.y);
      const z0 = p.z - rz + Math.min(0, drift.z), z1 = p.z + rz + Math.max(0, drift.z);
      let node = 0;
      while (node < nodes.length) {
        if (
          slot(nodes, node) > x1 || slot(nodes, node + 1) > y1 || slot(nodes, node + 2) > z1 ||
          slot(nodes, node + 3) < x0 || slot(nodes, node + 4) < y0 || slot(nodes, node + 5) < z0
        ) {
          node = slot(nodes, node + 6);
          continue;
        }
        const end = slot(nodes, node + 8);
        for (let t = slot(nodes, node + 7); t < end; t++) {
          this.face(triangles, t * 9, seconds, offset);
          if (this.contact?.time === 0) return this.contact;
        }
        node += nodeWidth;
      }
    }
    return this.contact;
  }
}

/** Small compound hull against exact large Far stock. No coarse fallback. */
export function sweepShell(box: Hull, surface: Hull, shell: ContactShell, seconds: number, reverse: boolean) {
  return new BoxTriangle(box, surface, reverse).sweep(shell, seconds);
}
