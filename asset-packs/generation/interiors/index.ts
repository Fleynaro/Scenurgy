import { ContextConflict } from "../core/prepare";
import type { Bounds, Instance, Page, PageInput, Parts, Reservation, XZ } from "../contracts";
import { boundsOf, inBounds, LIMITS, owner } from "../core";
import { furnish } from "./fitout";
import { fail, InteriorFault, points, xz } from "./geometry";
import { InteriorLayout } from "./layout";
import { centre, chamber, passage } from "./shell";
import { materialize } from "./stock";

export { interiorProviders } from "./providers";
export { indoorLimits } from "./geometry";

function padded(pts: readonly XZ[], radius: number): Bounds {
  const { min, max } = boundsOf(pts);
  return {
    min: { x: min.x - radius, z: min.z - radius },
    max: { x: max.x + radius, z: max.z + radius },
  };
}

/** @param job - One page of a bounded interior. Expects the whole admitted
 * interior document, never its page-clipped subset. @returns Only assets
 * owned by this page; neighbours can request their off-screen owners. The
 * graph and coarse fit are independent of LOD, worker and load order. */
export async function buildInterior(job: PageInput): Promise<Parts> {
  const { bounds, signal } = job;
  const instances: Instance[] = [],
    reservations: Reservation[] = [];
  const dependencies = new Map<string, Page>();
  let bytes = 0;
  const buffers = new Set<ArrayBufferLike>();
  function append(item: Instance) {
    signal?.throwIfAborted();
    for (const mesh of item.meshes)
      for (const v of Object.values(mesh)) {
        if (!ArrayBuffer.isView(v) || buffers.has(v.buffer)) continue;
        buffers.add(v.buffer);
        bytes += v.buffer.byteLength;
      }
    if (bytes > LIMITS.pageBytes)
      fail(item.source ?? item.id, "Interior exceeds page memory budget", "budget");
    instances.push(item);
  }
  function own(id: string, p: XZ, b: Bounds, floor?: number) {
    if (
      b.max.x < bounds.min.x ||
      b.max.z < bounds.min.z ||
      b.min.x >= bounds.max.x ||
      b.min.z >= bounds.max.z
    )
      return false;
    if (inBounds(bounds, p)) {
      reservations.push({ id, bounds: b, ...(floor !== undefined ? { floor } : {}) });
      return true;
    }
    const neighbour = owner(p);
    dependencies.set(String(neighbour.x) + ":" + String(neighbour.z), neighbour);
    return false;
  }
  try {
    signal?.throwIfAborted();
    const { rooms, links } = new InteriorLayout(job).fit();
    const cells = rooms.filter((r) =>
      own("cell/" + r.id, r.point, padded(points(r.cell.outline), 0.55), r.floor),
    );
    const passages = links.filter(({ run }) =>
      own(
        "link/" + run.id,
        centre(run),
        padded([xz(run.a.at), xz(run.b.at)], run.a.width / 2 + 0.55),
      ),
    );
    if (cells.length || passages.length || dependencies.size) {
      // Prove hard content first, so an invalid pin cannot become a plausible,
      // but incomplete, walk-through. Only the owner pays for the requested tier.
      const contents = await furnish(job, rooms);
      for (const r of cells) append(await chamber(job, r));
      for (const p of passages) append(await passage(job, p));
      for (const item of contents) {
        if (!own(item.id, item.point, boundsOf(points(item.footprint)))) continue;
        for (const asset of await materialize(job, item.unit, item)) append(asset);
      }
    }
    return { instances, reservations, issues: [], dependencies: [...dependencies.values()] };
  } catch (error) {
    const issue = signal?.aborted
      ? { code: "cancelled" as const, message: "Interior request cancelled" }
      : error instanceof InteriorFault || error instanceof ContextConflict
        ? error.issue
        : {
            code: "failed" as const,
            message: error instanceof Error ? error.message : "Interior construction failed",
          };
    return { instances: [], reservations: [], dependencies: [], issues: [issue] };
  }
}
