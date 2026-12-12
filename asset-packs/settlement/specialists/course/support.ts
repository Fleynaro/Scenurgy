import type { SiteGeometry, SitePoint, SiteMaterial } from "../../builders/site/stream";
import { siteSurfaceBehavior } from "../../builders/site";
import type { SitePlan } from "../../site/model";
import type { RoadSectionProfile } from "../../site/road-profile";
import { ensure } from "../site/survey";
import { panels, type Panel } from "./panels";

/** Structural input: this package need not import a renderer or physics engine. */
interface Indexed {
  readonly positions: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
}
export interface CourseContact extends Indexed {
  readonly owner: string | null;
}
interface Face {
  readonly material: SiteMaterial;
  readonly part: string;
  readonly heights: readonly number[];
  /** Viewer and collision sources are counted independently, exactly once. */
  seen: number;
}

/** Exact horizontal addresses make a shifted parallel arm useless. A separate
 * altitude check catches an overlapping extra level instead of selecting whichever
 * triangle was seen first. Cyclic index permutations preserve winding, reversal
 * does not. Three 16-bit keys fit exactly in a 53-bit number.
 * @param a - First vertex. @param b - Second vertex. @param c - Third vertex.
 * @returns Unique directed key and offset by which to rotate the height data. */
function oriented(a: number, b: number, c: number) {
  if (b < a && b < c) return { key: (b * 65536 + c) * 65536 + a, turn: 1 };
  if (c < a && c < b) return { key: (c * 65536 + a) * 65536 + b, turn: 2 };
  return { key: (a * 65536 + b) * 65536 + c, turn: 0 };
}

/** One pass over each real indexed stream, never one scene scan per step. */
class RequiredFaces {
  private readonly address = new Map<number, Map<number, number>>();
  private readonly wanted = new Map<number, Face>();
  private count = 0;
  /** @param p - World metre corner. @returns Stable identity after binary32 storage. */
  private corner(p: SitePoint) {
    const x = Math.fround(p[0]),
      z = Math.fround(p[2]);
    const row = this.address.get(x) ?? new Map<number, number>();
    const id = row.get(z);
    if (id !== undefined) return id;
    ensure(this.count < 65536, "BudgetExceeded");
    this.address.set(x, row);
    row.set(z, this.count);
    return this.count++;
  }
  /** @param panel - One upward fan. Include every triangle, not just its centroid. */
  add(panel: Panel) {
    const p = panel.corners,
      a = p[0];
    ensure(a);
    for (let i = 2; i < p.length; i++) {
      const b = p[i - 1],
        c = p[i];
      ensure(b && c);
      const { key, turn } = oriented(this.corner(a), this.corner(b), this.corner(c));
      ensure(!this.wanted.has(key));
      const y = [a, b, c].map((v) => Math.fround(v[1]));
      this.wanted.set(key, {
        part: panel.part,
        material: panel.material,
        heights: [...y.slice(turn), ...y.slice(0, turn)],
        seen: 0,
      });
    }
  }
  /** @param stream - Final indexed arrays. @param first - First face.
   * @param end - Exclusive face end. @param material - Display-side attributed finish.
   * @param part - Display-side opaque running-surface tag, or absent for contacts. */
  read(
    { indices, positions }: Indexed,
    first: number,
    end: number,
    material?: SiteMaterial,
    part?: string,
  ) {
    const bit = material === undefined ? 2 : 1;
    const id = (j: number) => {
      const x = positions[j],
        z = positions[j + 2];
      ensure(
        x !== undefined &&
          z !== undefined &&
          Number.isFinite(x) &&
          Number.isFinite(positions[j + 1]) &&
          Number.isFinite(z),
      );
      return this.address.get(x)?.get(z);
    };
    for (let i = 3 * first; i < 3 * end; i += 3) {
      const ia = indices[i],
        ib = indices[i + 1],
        ic = indices[i + 2];
      ensure(ia !== undefined && ib !== undefined && ic !== undefined);
      const a = id(3 * ia),
        b = id(3 * ib),
        c = id(3 * ic);
      if (a === undefined || b === undefined || c === undefined) continue;
      const { key, turn } = oriented(a, b, c),
        face = this.wanted.get(key);
      if (!face) continue;
      ensure(!(face.seen & bit));
      if (bit === 1) ensure(face.material === material && face.part === part);
      for (let j = 0; j < 3; j++) {
        const vertex = indices[i + ((turn + j) % 3)];
        ensure(vertex !== undefined && positions[3 * vertex + 1] === face.heights[j]);
      }
      face.seen |= bit;
    }
  }
  /** @returns Number of distinct literal support triangles in each complete stream. */
  finish() {
    for (const face of this.wanted.values()) ensure(face.seen === 3, "RejectedAssignment");
    return this.wanted.size;
  }
}

/** @param stream - Bounded typed index buffers. @returns Number of triangles. */
function count(stream: Indexed) {
  ensure(
    stream.positions instanceof Float32Array &&
      stream.positions.length % 3 === 0 &&
      (stream.indices instanceof Uint16Array || stream.indices instanceof Uint32Array) &&
      stream.indices.length % 3 === 0,
  );
  return stream.indices.length / 3;
}

/** @param plan - Measured plan. @param route - Actual entrance-relative itinerary.
 * @param mesh - Complete near presentation. @param contact - Separate ground body.
 * @param profile - Running-surface edition selected by the installed stock.
 * @returns Triangle count verified in both final index streams. */
export function supportFaces(
  plan: SitePlan,
  route: readonly number[],
  mesh: SiteGeometry,
  contact: CourseContact,
  profile: RoadSectionProfile | undefined,
) {
  const { coverage: c } = mesh,
    owners = new Set(plan.placed.map((p) => p.id));
  ensure(
    mesh.detail === "near" &&
      mesh.nextSurface === undefined &&
      c.size === plan.size &&
      c.cellSize === plan.cellSize &&
      c.firstRow === 0 &&
      c.endRow === c.size,
  );
  ensure(
    mesh.owners.length === owners.size &&
      new Set(mesh.owners.map((o) => o.id)).size === owners.size &&
      mesh.owners.every((o) => owners.has(o.id)),
  );
  ensure(contact.owner === null);
  const solid = count(contact);
  ensure(mesh.batches.length <= 512 && solid <= 600_000, "BudgetExceeded");
  const required = new RequiredFaces();
  panels(plan, route, profile, (p) => {
    required.add(p);
  });
  let total = 0;
  for (const batch of mesh.batches) {
    const size = count(batch);
    total += size;
    ensure(total <= 600_000 && batch.parts.length <= size, "BudgetExceeded");
    ensure(
      batch.positions.buffer !== contact.positions.buffer &&
        batch.indices.buffer !== contact.indices.buffer,
    );
    let cursor = 0;
    for (const part of batch.parts) {
      ensure(part.owner === null || owners.has(part.owner));
      const end = cursor + part.faceCount;
      ensure(part.firstFace === cursor && Number.isSafeInteger(end) && end > cursor && end <= size);
      if (part.owner === null && (part.part === "path" || part.part === "bridge-deck")) {
        const { opaque, solid: rigid } = siteSurfaceBehavior(batch.material, part.part);
        ensure(opaque && rigid);
        required.read(batch, cursor, end, batch.material, part.part);
      }
      cursor = end;
    }
    ensure(cursor === size);
  }
  required.read(contact, 0, solid);
  return required.finish();
}
