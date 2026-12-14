import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { LIMITS, owner } from "@scenurgy/generation-pack/authoring";
import type { Instance, Page } from "@scenurgy/generation-pack";
import type { Packet, Stamp } from "./packet";
import { packetBytes } from "./packet";
import { pageKey } from "./window";

/** Zero keeps a fully native, isolated inspection; the outer survey is
 * observer-only. Never count it towards generated occurrences. */
export type HorizonRadius = 0 | 3 | 5;
export interface SurveyState {
  /** The complete admitted cache for this revision and nobody else's. */
  packets: Map<string, Packet>;
  instances: Instance[];
  apron?: Instance;
  stats: {
    cells: number;
    sectors: number;
    hits: number;
    bytes: number;
    workerMs: number;
    wallMs: number;
  };
}

/** @param center - Native window in signed page coordinates.
 * @param radius - Number of visible pages on either side.
 * @returns Aligned 2×2 lower corners, closest sectors first. Floor division
 * matters on negative quadrants. A radius of five covers at most 36 jobs. */
export function sectors(center: Page, radius: HorizonRadius) {
  if (![0, 3, 5].includes(radius)) throw RangeError("Invalid horizon radius.");
  const lower = (n: number) => Math.max(-LIMITS.pageIndex, Math.floor((n - radius) / 2) * 2);
  const upper = (n: number) => Math.min(LIMITS.pageIndex, n + radius);
  const pages: Page[] = [];
  if (radius)
    for (let x = lower(center.x); x <= upper(center.x); x += 2)
      for (let z = lower(center.z); z <= upper(center.z); z += 2) pages.push({ x, z });
  const dist = (p: Page) => (p.x + 0.5 - center.x) ** 2 + (p.z + 0.5 - center.z) ** 2;
  return pages.sort((a, b) => dist(a) - dist(b) || a.x - b.x || a.z - b.z);
}

/** @param mesh - Survey draw with original occurrence IDs.
 * @param native - Already clipped foreground including external owners.
 * @returns A draw with no duplicate ownership. Only affected index runs
 * change; arrays shared with the retained packet remain immutable. */
export function displace(mesh: GalleryMesh, native: ReadonlySet<string>): GalleryMesh | undefined {
  const ranges = mesh.surfaces;
  if (!ranges?.some((r) => native.has(r.part))) return mesh;
  const keep = ranges.filter((r) => !native.has(r.part));
  if (!keep.length) return;
  const count = keep.reduce((n, r) => n + r.indexCount, 0);
  const indices =
    mesh.indices instanceof Uint32Array ? new Uint32Array(count) : new Uint16Array(count);
  let cursor = 0;
  const surfaces = keep.map((r) => {
    const firstIndex = cursor;
    indices.set(mesh.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), firstIndex);
    cursor += r.indexCount;
    return { ...r, firstIndex };
  });
  return { ...mesh, indices, surfaces };
}

interface SurveyDemand {
  epoch: number;
  revision: number;
  center: Page;
  detail: ReadonlySet<string>;
  native: ReadonlySet<string>;
  radius: 3 | 5;
  signal: AbortSignal;
  available: number;
  workers: number;
  cache: ReadonlyMap<string, Packet>;
  progress: (message: string) => void;
  load: (stamp: Stamp, key: string) => Promise<Packet>;
}

/** @param demand - Same pool, epoch, revision, cancellation and remaining
 * CPU budget as the native frame. @returns Fully staged ring, spatially
 * sorted. On any error the caller retains the previous complete frame. */
export async function survey(demand: SurveyDemand): Promise<SurveyState> {
  const { epoch, revision, center, signal, radius } = demand;
  const start = performance.now();
  const addresses = sectors(center, radius);
  const packets = new Map<string, Packet>();
  const key = (p: Page) => [revision, "survey", pageKey(p)].join("/");
  // The coarse terrain is camera-centred, not a sector. Dispatch it in
  // the same lanes so it can overlap the nearest sector but never consume
  // a third Worker. It survives time/LOD edits, not a change of origin.
  const outer = [revision, "apron", radius, pageKey(center)].join("/");
  const jobs = addresses.map((page): [string, Stamp] => [
    key(page),
    { epoch, revision, page, lod: 2, horizon: true },
  ]);
  jobs.unshift([outer, { epoch, revision, page: center, lod: 2, apron: radius }]);
  let work = 0,
    hits = 0,
    bytes = 0,
    workerMs = 0;
  // Do not let optional presentation silently grow the foreground budget.
  const capacity = Math.min(demand.available, 24 * 1024 * 1024);
  const charge = (size: number) => {
    bytes += size;
    if (bytes > capacity)
      throw new RangeError("Survey exceeds the resident budget. Select a shorter horizon.");
  };
  async function lane() {
    for (let job = jobs[work++]; job; job = jobs[work++]) {
      signal.throwIfAborted();
      const [id, stamp] = job;
      let packet = demand.cache.get(id);
      if (packet) {
        if (stamp.horizon) hits++;
      } else {
        packet = await demand.load(stamp, id);
        signal.throwIfAborted();
        if (packet.result.issues.length)
          throw Error(packet.result.issues.map((i) => i.message).join(" · "));
        workerMs += packet.elapsedMs;
      }
      charge(packetBytes(packet));
      packets.set(id, packet);
      demand.progress("Surveying horizon " + String(packets.size) + " of " + String(jobs.length));
    }
  }
  await Promise.all(Array.from({ length: Math.min(demand.workers, jobs.length) }, lane));
  signal.throwIfAborted();
  const instances: Instance[] = [];
  const cells = new Set<string>();
  for (const p of addresses)
    for (const item of packets.get(key(p))?.result.instances ?? []) {
      const page = owner(item.at);
      if (Math.max(Math.abs(page.x - center.x), Math.abs(page.z - center.z)) > radius) continue;
      const address = pageKey(page);
      if (demand.detail.has(address)) continue;
      if (cells.has(address)) throw Error("Duplicate horizon page " + address);
      cells.add(address);
      const meshes: GalleryMesh[] = [];
      for (const mesh of item.meshes) {
        const admitted = displace(mesh, demand.native);
        if (!admitted) continue;
        // Shared positions, maps and IDs are already charged with the packet.
        if (admitted !== mesh)
          charge(admitted.indices.byteLength + 256 + 128 * (admitted.surfaces?.length ?? 0));
        meshes.push(admitted);
      }
      instances.push(
        meshes.length === item.meshes.length && meshes.every((m, i) => item.meshes[i] === m)
          ? item
          : { ...item, meshes },
      );
    }
  const apron = packets.get(outer)?.result.instances[0];
  return {
    ...(apron && { apron }),
    packets,
    instances,
    stats: {
      cells: cells.size,
      sectors: addresses.length,
      hits,
      bytes,
      workerMs,
      wallMs: performance.now() - start,
    },
  };
}
