import type { Bounds, Instance, ProjectedMesh, XZ } from "@scenurgy/generation-pack";
import { fuelContact } from "./fuel-contact";
import type { GroundPoint } from "./contact";
import { walkUpContact } from "./walk-up-contact";

/** One cell covers two 4 m terrain spans. All subsequent wheel/contact lookups
 * are local; the 3×3 foreground caps this dense table at 48×48 cells. */
export const pitch = 8;
const spacing = pitch / 2;
const EPS = 0.00005; // seam slack for two independently quantized local Float32 sockets
type Kind = GroundPoint["kind"] | "water";

/** Store a horizontal basis and planes, not mesh/normal/texture references.
 * JS numbers stay double precision even on the last signed world page. */
interface Face {
  ax: number;
  az: number;
  ay: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
  inv: number;
  gap: number;
  dx: number;
  dz: number;
  kind: Kind;
}

/** @param item - Native installed instance. @param mesh - Actual draw.
 * @returns Walkable stock only. Paint and bridging structure are not layers.
 * The open-air cave collar is part of the soil; no invisible lid over the hole. */
function layer(item: Instance, mesh: ProjectedMesh): Kind | undefined {
  if (item.classId === "terrain" || item.classId === "water") return item.classId;
  if (item.classId === "cave" && mesh.part === "bank") return "terrain";
  // A service slot carries more than one material. Keep the raised table
  // and side walk on pedestrian contact; only the asphalt receives road grip.
  // Do not call this routes:road: that would also seed traffic on a dead end.
  if (item.classId === "public-paving" && mesh.material === "estate-stall-lines") return;
  if (item.classId === "public-paving" &&
    (mesh.material === "service-lane" || mesh.material === "service-bay")) return "road";
  if (item.classId === "public-paving" || item.classId === "entry-apron") return "walk";
  if ((item.classId === "sports-court" || item.classId === "fitness-ground") &&
    mesh.material === "sports-floor") return "walk";
  if (mesh.material === "routes:road" || mesh.material === "routes:verge") return "road";
  if (mesh.material === "routes:walk" || mesh.material === "routes:roundapron" ||
      mesh.material === "routes:roundisland") return "walk";
  // An inlaid top has three adjacent strips; the two stone rims are
  // physical walking stock too. Legacy optical stripes must never become
  // a 2 mm step. The face filter below excludes the vertical kerb walls.
  if (mesh.material === "routes:kerb" &&
    mesh.surfaces?.some((s) => s.part.endsWith(".street-lip"))) return "walk";
  return;
}

/** Staging-only accumulator. A completed table is immutable to lookups. */
export class SurfaceGrid {
  readonly size: number;
  private readonly cells: Face[][];
  /** Two exact y = y0 + dx·x + dz·z planes per regular terrain square.
   * 3×3 pages require 432 KiB, not 18,432 heap faces and ~72,000 cell refs.
   * NaN is deliberate: a missing triangle is not an invitation to interpolate. */
  private readonly relief: Float64Array;
  readonly lanes: Array<XZ & { yaw: number }> = [];
  faces = 0;
  references = 0;
  /** @param bounds - Half-open native foreground only. */
  constructor(readonly bounds: Bounds) {
    this.size = (bounds.max.x - bounds.min.x) / pitch;
    this.relief = new Float64Array(6 * (this.size * 2) ** 2).fill(NaN);
    this.cells = Array.from({ length: this.size * this.size }, () => []);
  }

  /** @param item - Aliased source occurrence. @param mesh - One draw.
   * Yields between small fixed groups, never a terrain build on every tick. */
  *add(item: Instance, mesh: ProjectedMesh): Generator<void> {
    const floor = fuelContact(item)?.slab;
    const pad = floor?.mesh === mesh ? floor : undefined;
    const layerKind = pad ? "road" : layer(item, mesh);
    const tread = !layerKind && item.classId === "apartment"
      ? (yield* walkUpContact(item))?.byMesh.get(mesh) : undefined;
    const kind = layerKind || (tread && "walk");
    if (!kind) return;
    const { positions: p, indices: i } = mesh;
    const c = Math.cos(item.yaw),
      s = Math.sin(item.yaw);
    const x = (j: number) => Number(p[j]) * c + Number(p[j + 2]) * s;
    const z = (j: number) => Number(p[j + 2]) * c - Number(p[j]) * s;
    const { min, max } = this.bounds;
    // Route draws duplicate vertices between adjacent triangles, so compare
    // the packed corners, not just their indices.
    const same = (a: number, b: number) =>
      p[a] === p[b] && p[a + 1] === p[b + 1] && p[a + 2] === p[b + 2];
    const ranges = tread ?? [pad ?? { start: 0, end: i.length }];
    for (const { start, end } of ranges) for (let k = start; k < end; k += 3) {
      if (k > start && (k - start) % 384 === 0) yield;
      const a = 3 * Number(i[k]),
        b = 3 * Number(i[k + 1]),
        h = 3 * Number(i[k + 2]);
      const x0 = x(a),
        z0 = z(a),
        y0 = Number(p[a + 1]);
      const ax = item.at.x + x0,
        az = item.at.z + z0,
        ay = item.at.y + y0;
      const ux = x(b) - x0,
        uz = z(b) - z0,
        uy = Number(p[b + 1]) - y0;
      const vx = x(h) - x0,
        vz = z(h) - z0,
        vy = Number(p[h + 1]) - y0;
      const area = uz * vx - ux * vz;
      // The generator emits a right-handed upward winding. In particular
      // the bottom of an elevated apron never becomes support underneath it.
      if (!(area > 1e-9)) continue;
      const inv = 1 / area,
        dx = (vy * uz - uy * vz) * inv,
        dz = (uy * vx - vy * ux) * inv;
      if (!Number.isFinite(ax + az + ay + dx + dz) || dx * dx + dz * dz > 4) continue;
      if (++this.faces > 80_000) throw RangeError("Drive face budget exceeded.");
      // Recognise the actual projected halves, never assume that a page
      // called "terrain" is flat, complete, or even a regular lattice.
      // The second half starts from C in the (A,B,C), (C,B,D) zipper.
      const upper = ux === -spacing && uz === spacing && vx === 0 && vz === spacing;
      const lower = ux === 0 && uz === spacing && vx === spacing && vz === 0;
      if (kind === "terrain" && (upper || lower)) {
        const col = (ax - min.x) / spacing - (upper ? 1 : 0),
          row = (az - min.z) / spacing;
        if (Number.isInteger(col) && Number.isInteger(row)) {
          if (col < 0 || row < 0 || col >= 2 * this.size || row >= 2 * this.size) continue;
          const index = (row * 2 * this.size + col) * 6 + (upper ? 3 : 0);
          if (Number.isNaN(this.relief[index])) {
            this.relief[index] = ay - (upper ? spacing * dx : 0);
            this.relief[index + 1] = dx;
            this.relief[index + 2] = dz;
            continue;
          }
        }
      }
      const xMin = ax + Math.min(0, ux, vx) - EPS,
        xMax = ax + Math.max(0, ux, vx) + EPS;
      const zMin = az + Math.min(0, uz, vz) - EPS,
        zMax = az + Math.max(0, uz, vz) + EPS;
      // An off-window owner can deliver a whole bridge or junction. Clip the
      // grid range, not the triangles: clipped faces would change at handoff.
      if (xMin >= max.x || xMax < min.x || zMin >= max.z || zMax < min.z) continue;
      const west = Math.max(0, Math.floor((xMin - min.x) / pitch));
      const east = Math.min(this.size - 1, Math.floor((xMax - min.x) / pitch));
      const south = Math.max(0, Math.floor((zMin - min.z) / pitch));
      const north = Math.min(this.size - 1, Math.floor((zMax - min.z) / pitch));
      this.references += (east - west + 1) * (north - south + 1);
      if (this.references > 320_000) throw RangeError("Drive surface budget exceeded.");
      const gap = Math.min(0.001, EPS * (xMax - xMin + zMax - zMin) * inv);
      const face = { ax, az, ay, ux, uz, vx, vz, dx, dz, inv, gap, kind };
      for (let row = south; row <= north; row++)
        for (let col = west; col <= east; col++) {
          const cell = this.cells[row * this.size + col];
          if (!cell || cell.length >= 512) throw RangeError("Drive cell budget exceeded.");
          cell.push(face);
        }
      // Native carriageway quads are laid A→B along the direction of travel,
      // then C across. AC is the diagonal, hence its midpoint sits in-lane.
      // Only store paired faces; never treat the hub fan as a direction sign.
      if (
        mesh.material === "routes:road" &&
        same(a, 3 * Number(i[k + 3])) &&
        same(h, 3 * Number(i[k + 4]))
      ) {
        this.lanes.push({ x: ax + vx / 2, z: az + vz / 2, yaw: Math.atan2(ux, uz) });
      }
    }
  }

  /** @param x - Global X. @param z - Global Z.
   * @param referenceY - Last tyre level, never the camera.
   * @returns Highest dry, reachable face in the one owning cell.
   * Restrict step-up, not step-down: a lower deck must not become a ceiling. */
  sample(x: number, z: number, referenceY?: number): GroundPoint | undefined {
    const { min, max } = this.bounds;
    if (!(x >= min.x && x < max.x && z >= min.z && z < max.z)) return;
    const col = Math.floor((x - min.x) / pitch),
      row = Math.floor((z - min.z) / pitch);
    const layer = this.cells[row * this.size + col];
    if (!layer) return;
    let y = -Infinity,
      water = -Infinity,
      chosen: Face | undefined;
    const reachable = referenceY === undefined ? Infinity : referenceY + 0.55;
    const right = (x - min.x) / spacing,
      along = (z - min.z) / spacing;
    const ix = Math.floor(right),
      iz = Math.floor(along);
    const u = right - ix,
      v = along - iz;
    const index = (iz * 2 * this.size + ix) * 6 + (u + v > 1 ? 3 : 0);
    const base = Number(this.relief[index]);
    let dx = 0,
      dz = 0;
    if (Number.isFinite(base)) {
      dx = Number(this.relief[index + 1]);
      dz = Number(this.relief[index + 2]);
      const level = base + (u * dx + v * dz) * spacing;
      if (level <= reachable) y = level;
    }
    for (const face of layer) {
      const u = x - face.ax,
        v = z - face.az;
      const a = (v * face.vx - u * face.vz) * face.inv;
      if (a < -face.gap || a > 1 + face.gap) continue;
      const b = (u * face.uz - v * face.ux) * face.inv;
      if (b < -face.gap || a + b > 1 + face.gap) continue;
      const height = face.ay + face.dx * u + face.dz * v;
      if (face.kind === "water") {
        water = Math.max(water, height);
        continue;
      }
      if (height > reachable || height < y) continue;
      if (height === y && chosen?.kind === "road") continue;
      chosen = face;
      y = height;
    }
    if (!Number.isFinite(y) || chosen?.kind === "water" || water >= y - 1e-5) return;
    if (chosen) {
      dx = chosen.dx;
      dz = chosen.dz;
    }
    const ny = 1 / Math.sqrt(1 + dx ** 2 + dz ** 2);
    return { x, z, y, nx: -dx * ny, ny, nz: -dz * ny, kind: chosen?.kind ?? "terrain" };
  }
}
