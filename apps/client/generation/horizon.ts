import { LIMITS, owner } from "@scenurgy/generation-pack/authoring";
import type { Instance, Page, ProjectedMesh } from "@scenurgy/generation-pack";
import type { Packet, Stamp } from "./packet";
import { packetBytes } from "./packet";
import { pageKey } from "./window";

/** Zero keeps a fully native, isolated inspection; the outer survey is
 * observer-only. Never count it towards generated occurrences. */
export type HorizonRadius = 0 | 3 | 5;
export interface SurveyState {
  /** Only complete packets for the current revision, never projected subsets. */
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
export function displace(
  mesh: ProjectedMesh,
  native: ReadonlySet<string>,
): ProjectedMesh | undefined {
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
  horizonEntries?: true;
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
  // Keep the old sector namespace untouched; an opted-in response is never
  // served a legacy atlas-less cache entry at the same map revision.
  const edition = demand.horizonEntries ? ["entries-v1"] : [];
  const entries = demand.horizonEntries ? { horizonEntries: true as const } : {};
  const key = (p: Page) => [revision, "survey", pageKey(p), ...edition].join("/");
  // The coarse terrain is camera-centred, not a sector. Dispatch it in
  // the same lanes so it can overlap the nearest sector but never consume
  // a third Worker. It survives time/LOD edits, not a change of origin.
  const outer = [revision, "apron", radius, pageKey(center), ...edition].join("/");
  const jobs = addresses.map((page): [string, Stamp] => [
    key(page),
    { epoch, revision, page, lod: 2, horizon: true, ...entries },
  ]);
  jobs.unshift([outer, { epoch, revision, page: center, lod: 2, apron: radius, ...entries }]);
  let work = 0,
    hits = 0,
    bytes = 0,
    workerMs = 0;
  // Do not let optional presentation silently grow the foreground budget.
  const capacity = Math.min(demand.available, 24 * 1024 * 1024);
  const cells = new Set<string>();
  const visible = new Map<string, Instance[]>();
  const optional = new Map<string, number>();
  let frontier = jobs.length,
    finished = 0;

  // Full validated packets are a speed cache, not required scene content.
  // Under pressure retain the already resolved visible projection instead.
  // A partial packet must NEVER be a cache hit for a shifted window. Measure
  // actual reachable allocations, including the whole backing store of any
  // shared subarray; removing a cell does not imply its storage went away.
  function compact(id: string) {
    const full = optional.get(id);
    const packet = packets.get(id);
    const instances = visible.get(id);
    if (full === undefined || !packet || !instances) return;
    const shown = instances.length
      ? packetBytes({ ...packet, result: { ...packet.result, instances } })
      : 0;
    if (shown >= full) return;
    bytes -= full - shown;
    packets.delete(id);
  }

  function project(id: string, packet: Packet, size: number) {
    const instances: Instance[] = [];
    let extra = 0,
      changed = false;
    for (const item of packet.result.instances) {
      const page = owner(item.at);
      if (Math.max(Math.abs(page.x - center.x), Math.abs(page.z - center.z)) > radius) continue;
      const address = pageKey(page);
      if (demand.detail.has(address)) continue;
      if (cells.has(address)) throw Error("Duplicate horizon page " + address);
      cells.add(address);
      const meshes: ProjectedMesh[] = [];
      for (const mesh of item.meshes) {
        const admitted = displace(mesh, demand.native);
        if (!admitted) {
          changed = true;
          continue;
        }
        // Shared positions, maps and IDs are already charged with the packet.
        if (admitted !== mesh)
          extra += admitted.indices.byteLength + 256 + 128 * (admitted.surfaces?.length ?? 0);
        meshes.push(admitted);
      }
      instances.push(
        meshes.length === item.meshes.length && meshes.every((m, i) => item.meshes[i] === m)
          ? item
          : { ...item, meshes },
      );
    }
    visible.set(id, instances);
    bytes += extra;
    if (changed || extra || instances.length !== packet.result.instances.length)
      optional.set(id, size + extra);
  }

  async function lane() {
    for (let rank = work++; rank < jobs.length; rank = work++) {
      const job = jobs[rank];
      if (!job) break;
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
      const size = packetBytes(packet);
      bytes += size;
      packets.set(id, packet);
      if (stamp.horizon) project(id, packet, size);
      // Evict in reverse spatial order, not completion order. The frontier
      // only moves inwards; late arrivals beyond it follow the same rule.
      // Job 0 is the required terrain apron and is never evicted.
      if (rank >= frontier) compact(id);
      while (bytes > capacity && frontier > 1) {
        const prior = jobs[--frontier];
        if (prior) compact(prior[0]);
      }
      if (bytes > capacity)
        throw new RangeError("Survey exceeds the resident budget. Select a shorter horizon.");
      demand.progress("Surveying horizon " + String(++finished) + " of " + String(jobs.length));
    }
  }
  await Promise.all(Array.from({ length: Math.min(demand.workers, jobs.length) }, lane));
  signal.throwIfAborted();
  const instances = addresses.flatMap((p) => visible.get(key(p)) ?? []);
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
