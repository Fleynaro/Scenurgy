import { sweepShell } from "./contact-sweep";
import type { ContactShell } from "./contact-shell";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { SpaceBody, Vec3 } from "./formation";
import { maxCells } from "./formation";

const epsilon = 1e-8;

/** @param p - Structural value, never an owned mutable vector.
 * @returns A finite, owned vector for one body. */
export function vector(p: Vec3): Vector3 {
  if (
    ![p.x, p.y, p.z].every(Number.isFinite) ||
    Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 1e9
  )
    throw RangeError("Invalid space coordinate");
  return new Vector3(p.x, p.y, p.z);
}

/** @param half - Positive half-sizes in body axes. @returns Validated extents. */
function dimensions(half: Vec3): Vector3 {
  const h = vector(half);
  if (Math.min(h.x, h.y, h.z) <= 0) throw RangeError("Invalid space hull dimensions");
  return h;
}

/** Every cell shares its body's axes. Cache its rotated offset once per orientation. */
interface Cell {
  readonly local: Vector3;
  readonly offset: Vector3;
  readonly half: Vector3;
  readonly radius: number;
}
type Axes = [Vector3, Vector3, Vector3];

/** Measured oriented boxes in one rigid frame, not a triangle soup in the hot path. */
export class Hull {
  readonly contactShell: ContactShell | undefined;
  readonly cells: Cell[];
  readonly axes: Axes = [Vector3.Right(), Vector3.Up(), new Vector3(0, 0, 1)];
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly rotation: Quaternion;
  readonly radius: number;
  readonly half: Vector3;

  /** @param body - One builder occurrence. Reject invalid data before any tick. */
  constructor(body: SpaceBody) {
    this.contactShell = body.contactShell;
    this.position = vector(body.position);
    this.velocity = body.velocity ? vector(body.velocity) : Vector3.Zero();
    const q = body.rotation;
    this.rotation = q ? new Quaternion(q.x, q.y, q.z, q.w) : Quaternion.Identity();
    const length = this.rotation.lengthSquared();
    if (!Number.isFinite(length) || length < epsilon) throw RangeError("Invalid space rotation");
    this.rotation.normalize();
    this.half = dimensions(body.half);
    const cells = body.hits ?? [{ center: Vector3.Zero(), half: body.half }];
    if (cells.length < 1 || cells.length > maxCells)
      throw RangeError("Invalid space hull cell count");
    this.cells = cells.map((c) => {
      const half = dimensions(c.half);
      const local = vector(c.center);
      return { local, offset: Vector3.Zero(), half, radius: half.length() };
    });
    this.radius = Math.max(
      this.half.length(),
      ...this.cells.map((c) => c.radius + c.local.length()),
    );
    this.orient();
  }

  /** Refresh axes and offsets after changing orientation, never per contact pair. */
  orient() {
    const [x, y, z] = this.axes;
    x.set(1, 0, 0).applyRotationQuaternionToRef(this.rotation, x);
    y.set(0, 1, 0).applyRotationQuaternionToRef(this.rotation, y);
    z.set(0, 0, 1).applyRotationQuaternionToRef(this.rotation, z);
    for (const cell of this.cells)
      cell.local.applyRotationQuaternionToRef(this.rotation, cell.offset);
  }
}

/** An earliest contact against the two moving hulls. Normal points from a to b. */
export interface Contact {
  readonly time: number;
  readonly depth: number;
  readonly normal: Vector3;
  readonly at: Vector3;
}

/** @param h - Cell half-size. @param axes - Orthonormal cell frame.
 * @param n - Unit separating direction. @returns Cell half span along n. */
function extent(h: Vector3, axes: Axes, n: Vector3): number {
  return (
    h.x * Math.abs(Vector3.Dot(n, axes[0])) +
    h.y * Math.abs(Vector3.Dot(n, axes[1])) +
    h.z * Math.abs(Vector3.Dot(n, axes[2]))
  );
}

/** @param a - First hull. @param b - Second hull. @param seconds - Remaining translation.
 * @returns First simultaneous interval on 15 box/box or 13 box/face axes.
 * Each orientation is constant within one substep.
 * Cells of the same body share the candidate directions. */
export function sweep(a: Hull, b: Hull, seconds: number): Contact | undefined {
  // Most formation pairs are always outside contact. Reject them before
  // allocating the two relative vectors and candidate axes.
  const travel = Vector3.Distance(a.velocity, b.velocity) * seconds;
  if (Vector3.DistanceSquared(a.position, b.position) > (a.radius + b.radius + travel) ** 2) return;
  // Sweep actual stock over the entire remaining interval, not a time
  // guessed from a false envelope. Similar-scale pairs stay compound.
  if (b.contactShell && b.half.lengthSquared() >= 16 * a.half.lengthSquared())
    return sweepShell(a, b, b.contactShell, seconds, false);
  if (a.contactShell && a.half.lengthSquared() >= 16 * b.half.lengthSquared())
    return sweepShell(b, a, a.contactShell, seconds, true);
  const delta = b.position.subtract(a.position);
  const dv = b.velocity.subtract(a.velocity);
  const axes = [...a.axes, ...b.axes];
  for (const x of a.axes)
    for (const y of b.axes) {
      const axis = Vector3.Cross(x, y);
      if (axis.lengthSquared() > epsilon ** 2) axes.push(axis.normalize());
    }
  const d = Vector3.Zero();
  let first: Contact | undefined;
  for (const ca of a.cells) {
    pairs: for (const cb of b.cells) {
      delta.addToRef(cb.offset, d);
      d.subtractInPlace(ca.offset);
      if (d.lengthSquared() > (ca.radius + cb.radius + travel) ** 2) continue;
      let enter = -Infinity,
        exit = first?.time ?? seconds;
      let depth = Infinity;
      let entryAxis: Vector3 | undefined, overlapAxis: Vector3 | undefined;
      for (const axis of axes) {
        const r = extent(ca.half, a.axes, axis) + extent(cb.half, b.axes, axis);
        const x = Vector3.Dot(d, axis),
          v = Vector3.Dot(dv, axis);
        const gap = r - Math.abs(x);
        if (gap < depth) {
          depth = gap;
          overlapAxis = axis;
        }
        if (Math.abs(v) < epsilon) {
          if (gap < 0) continue pairs;
          continue;
        }
        const t0 = (-r - x) / v,
          t1 = (r - x) / v;
        if (Math.min(t0, t1) > enter) {
          enter = Math.min(t0, t1);
          entryAxis = axis;
        }
        exit = Math.min(exit, Math.max(t0, t1));
        if (enter > exit || exit < 0) continue pairs;
      }
      // A pre-existing overlap needs the shortest translation, not the
      // first crossing in the remote past. Touching while separating is free.
      const axis = depth >= 0 ? overlapAxis : entryAxis;
      const time = Math.max(0, enter);
      if (!axis || (first && first.time <= time)) continue;
      const normal = axis.clone();
      dv.scaleAndAddToRef(time, d);
      if (Vector3.Dot(d, normal) < 0) normal.negateInPlace();
      if (depth <= epsilon && Vector3.Dot(dv, normal) >= 0) continue;
      const ra = extent(ca.half, a.axes, normal),
        rb = extent(cb.half, b.axes, normal);
      // A single representative contact rather than a costly manifold.
      // Bias the point towards the smaller cell in grazing encounters.
      const at = a.position.add(ca.offset);
      a.velocity.scaleAndAddToRef(time, at);
      d.scaleAndAddToRef(ra / (ra + rb), at);
      first = { time, normal, at, depth: Math.max(0, depth) };
    }
  }
  return first;
}

/** @param hull - One visual occurrence. @param from - World cue origin.
 * @param axis - Unit visual direction. @param length - Maximum visible extent.
 * @returns Nearest occupied point and outward normal. Empty space between
 * authored cells stays transparent. No trajectories, guidance or aim assist. */
export function clipFlash(hull: Hull, from: Vector3, axis: Vector3, length: number) {
  const offset = from.subtract(hull.position);
  let hit: { depth: number; normal: Vector3 } | undefined;
  const d = Vector3.Zero();
  cells: for (const cell of hull.cells) {
    offset.subtractToRef(cell.offset, d);
    let start = 0,
      end = hit?.depth ?? length;
    let face: Vector3 | undefined;
    for (const n of hull.axes) {
      const x = Vector3.Dot(d, n),
        v = Vector3.Dot(axis, n);
      const r = n === hull.axes[0] ? cell.half.x : n === hull.axes[1] ? cell.half.y : cell.half.z;
      if (Math.abs(v) < epsilon) {
        if (Math.abs(x) > r) continue cells;
        continue;
      }
      const t0 = (-r - x) / v,
        t1 = (r - x) / v;
      if (Math.min(t0, t1) > start) {
        start = Math.min(t0, t1);
        face = n;
      }
      end = Math.min(end, Math.max(t0, t1));
      if (start > end) continue cells;
    }
    const normal = face?.clone() ?? axis.clone();
    if (Vector3.Dot(normal, axis) > 0) normal.negateInPlace();
    hit = { depth: start, normal };
  }
  return hit;
}
