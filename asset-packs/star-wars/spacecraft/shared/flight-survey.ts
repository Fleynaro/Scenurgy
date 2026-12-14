import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { FlightDrawing } from "./flight-contract";
/** Axis-aligned half extents and box centre in the unshifted ship frame. */
export interface FlightBounds {
  readonly center: Vec3;
  readonly half: Vec3;
}
/** Reject corrupt geometry rather than manufacturing a point at the origin. */
function value(buffer: ArrayLike<number>, i: number) {
  const x = buffer[i];
  if (x === undefined) throw RangeError("Bad hull coordinate");
  return x;
}
class Bounds {
  x0 = Infinity;
  y0 = Infinity;
  z0 = Infinity;
  x1 = -Infinity;
  y1 = -Infinity;
  z1 = -Infinity;
  /** An indexed corner, never a declared pivot or unused buffer padding. */
  add(x: number, y: number, z: number) {
    this.x0 = Math.min(this.x0, x);
    this.x1 = Math.max(this.x1, x);
    this.y0 = Math.min(this.y0, y);
    this.y1 = Math.max(this.y1, y);
    this.z0 = Math.min(this.z0, z);
    this.z1 = Math.max(this.z1, z);
  }
  get used() {
    return Number.isFinite(this.x0 + this.x1 + this.y0 + this.y1 + this.z0 + this.z1);
  }
  /** Keep planar optical stock bounded by a millimetre rather than zero. */
  box(): FlightBounds {
    if (!this.used) throw Error("Empty or invalid airframe");
    return {
      center: [(this.x0 + this.x1) / 2, (this.y0 + this.y1) / 2, (this.z0 + this.z1) / 2],
      half: [
        Math.max(0.001, (this.x1 - this.x0) / 2),
        Math.max(0.001, (this.y1 - this.y0) / 2),
        Math.max(0.001, (this.z1 - this.z0) / 2),
      ],
    };
  }
}

/** @param meshes - The admitted, non-animated optical representation.
 * @param cabin - Exact retained seat and footwell names owned by its kit.
 * @returns A bounded survey performed in the assembly worker, not every
 * frame. Ignore unreferenced vertices. Whole triangles follow their centres
 * so no region can omit the tip of a sloping wing across a cell boundary. */
export function surveyFlight(meshes: readonly GalleryMesh[], cabin?: FlightDrawing["cabin"]) {
  const full = new Bounds(),
    base = new Bounds(),
    front = new Bounds();
  let occupied = false;
  for (const m of meshes) {
    if (m.background) continue;
    const p = m.positions;
    for (const i of m.indices) full.add(value(p, 3 * i), value(p, 3 * i + 1), value(p, 3 * i + 2));
    if (!cabin) continue;
    const read = (id: string, first: number, count: number) => {
      if (id === cabin.cushion && count > 0) occupied = true;
      const floor = id === cabin.floor?.part,
        stop = id === cabin.front?.part;
      if (!floor && !stop) return;
      for (let j = first; j < first + count; j++) {
        const i = 3 * value(m.indices, j);
        if (floor) base.add(value(p, i), value(p, i + 1), value(p, i + 2));
        if (stop) front.add(value(p, i), value(p, i + 1), value(p, i + 2));
      }
    };
    if (m.surfaces?.length)
      for (const s of m.surfaces) read(s.sourcePart ?? s.part, s.firstIndex, s.indexCount);
    else read(m.part, 0, m.indices.length);
  }
  const envelope = full.box(),
    cells = Array.from({ length: 16 }, () => new Bounds());
  const bin = (sum: number, min: number, half: number) =>
    Math.max(0, Math.min(3, Math.floor(((sum / 3 - min) * 2) / half)));
  for (const m of meshes) {
    if (m.background) continue;
    const p = m.positions,
      ix = m.indices;
    for (let j = 0; j < ix.length; j += 3) {
      const a = 3 * value(ix, j),
        b = 3 * value(ix, j + 1),
        c = 3 * value(ix, j + 2);
      const i = bin(value(p, a) + value(p, b) + value(p, c), full.x0, envelope.half[0]);
      const k = bin(value(p, a + 2) + value(p, b + 2) + value(p, c + 2), full.z0, envelope.half[2]);
      const cell = cells[4 * k + i];
      if (!cell) throw Error("Invalid cell");
      cell.add(value(p, a), value(p, a + 1), value(p, a + 2));
      cell.add(value(p, b), value(p, b + 1), value(p, b + 2));
      cell.add(value(p, c), value(p, c + 1), value(p, c + 2));
    }
  }
  return {
    ...envelope,
    hits: cells.filter((s) => s.used).map((s) => s.box()),
    occupied,
    floor: base.used ? (cabin?.floor?.edge === "min" ? base.y0 : base.y1) : undefined,
    toeStop: front.used ? (cabin?.front?.edge === "min" ? front.z0 : front.z1) : undefined,
  };
}
