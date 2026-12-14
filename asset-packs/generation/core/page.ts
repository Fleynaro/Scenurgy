import type {
  Bounds,
  Instance,
  Issue,
  Lod,
  Page,
  PageJob,
  PageResult,
  Provider,
  XZ,
} from "../contracts";
import { registry } from "../resolver/registry";
import { surfaceFor, surfaceMeshes } from "../terrain";
import { LIMITS, owner, pageBounds } from "./geometry";
import { placeRequired, projectRequired } from "./placements";
import { prepareMap } from "./prepare";
import { compareId } from "./spatial";

type PageOptions = Readonly<{ providers?: readonly Provider[] }>;
type LocalJob = Readonly<{ page: Page; lod: Lod }>;
const flatBounds: Bounds = { min: { x: 0, z: 0 }, max: { x: 0, z: 0 } };

function bad(page: Page, bounds: Bounds, issues: readonly Issue[]): PageResult {
  return { version: 1, page, bounds, instances: [], dependencies: [], issues };
}

function assertValidAddress(raw: LocalJob): boolean {
  const { page } = raw;
  const lod: number = raw.lod;
  return (
    Number.isSafeInteger(page.x) &&
    Number.isSafeInteger(page.z) &&
    Math.abs(page.x) <= LIMITS.pageIndex &&
    Math.abs(page.z) <= LIMITS.pageIndex &&
    (lod === 0 || lod === 1 || lod === 2)
  );
}

function bytes(instances: readonly Instance[]): number {
  // Account the backing allocation, not the number of views onto it. Meshes
  // remain worker-owned; transport must copy or transfer only cold buffers.
  const buffers = new Set<ArrayBufferLike>();
  function visit(value: unknown): void {
    if (ArrayBuffer.isView(value)) {
      buffers.add(value.buffer);
    } else if (value && typeof value === "object") {
      for (const member of Object.values(value)) visit(member);
    }
  }
  for (const i of instances) for (const m of i.meshes) visit(m);
  let total = 0;
  for (const b of buffers) total += b.byteLength;
  return total;
}

export type PageGeneration = Readonly<{
  page: (job: LocalJob, signal?: AbortSignal) => Promise<PageResult>;
}>;

/**
 * One immutable map per revision. Each page independently reads the same
 * absolute source state. Required placements are immutable after a successful
 * prepass; a cancelled first caller cannot install a partial plan.
 */
export function openVectorGeneration(map: unknown, options: PageOptions = {}): PageGeneration {
  const { issues, prepared } = prepareMap(map);
  const resolve = registry(options.providers ?? []);
  let prepass: ReturnType<typeof placeRequired> | undefined;
  async function plan(signal?: AbortSignal) {
    if (prepass) return prepass;
    if (!prepared) return { placements: [], failures: [] };
    const sampler = prepared;
    const cache = new Map<string, ReturnType<typeof surfaceFor>>();
    function siteFor(p: XZ) {
      const page = owner(p);
      const key = `${page.x}:${page.z}`;
      let surface = cache.get(key);
      if (!surface) {
        surface = surfaceFor(sampler.forPage(page));
        const oldest = cache.keys().next().value;
        if (cache.size >= 12 && oldest !== undefined) cache.delete(oldest);
        cache.set(key, surface);
      }
      return { surface, blocked: [] };
    }
    const work = placeRequired(prepared, siteFor, resolve, signal);
    prepass = work;
    try {
      const result = await work;
      if (result.failures.some((f) => f.issue.code === "cancelled") || signal?.aborted)
        prepass = undefined;
      return result;
    } catch (error) {
      prepass = undefined;
      throw error;
    }
  }
  return {
    async page(job, signal) {
      if (!assertValidAddress(job))
        return bad({ x: 0, z: 0 }, flatBounds, [
          { code: "invalid", message: "Invalid signed page or detail tier." },
        ]);
      const address = job.page;
      const bounds = pageBounds(address);
      const stop = () =>
        bad(address, bounds, [{ code: "cancelled", message: "Page request was cancelled." }]);
      if (signal?.aborted) return stop();
      if (!prepared) return bad(address, bounds, issues);
      if (prepared.map.mode === "interior")
        return bad(address, bounds, [
          {
            code: "unsupported",
            message: "The native interior generator is not connected in this checkpoint.",
          },
        ]);
      try {
        const map = prepared.forPage(address);
        const surface = surfaceFor(map);
        const required = await projectRequired(
          await plan(signal),
          address,
          bounds,
          job.lod,
          resolve,
          signal,
        );
        if (signal?.aborted) return stop();
        const instances = [
          ...surfaceMeshes(bounds, surface, () => false, signal),
          ...required.instances,
        ].sort(compareId);
        const explicitPending: Issue[] = map.features.flatMap((f) =>
          !f.id.startsWith("~auto:") &&
          (f.role === "city" ||
            f.role === "settlement" ||
            f.role === "district" ||
            f.role === "road" ||
            f.role === "cave" ||
            f.role === "forest")
            ? [
                {
                  source: f.id,
                  code: "unsupported" as const,
                  message:
                    "This authoring role is accepted, but its native geometry is not connected in this checkpoint.",
                },
              ]
            : [],
        );
        if (signal?.aborted) return stop();
        if (
          instances.length > LIMITS.instancesPerPage ||
          bytes(instances) > LIMITS.pageBytes ||
          required.dependencies.length > LIMITS.dependencyPages
        )
          return bad(address, bounds, [
            {
              code: "budget",
              message: "Page geometry or owner dependency budget exceeded.",
              bounds,
            },
          ]);
        return {
          version: 1,
          page: address,
          bounds,
          instances,
          dependencies: required.dependencies,
          issues: [...required.issues, ...explicitPending],
        };
      } catch (error) {
        if (signal?.aborted) return stop();
        return bad(address, bounds, [
          {
            code: "failed",
            message: error instanceof Error ? error.message : "Asset construction failed.",
            bounds,
          },
        ]);
      }
    },
  };
}

export async function generatePage(job: PageJob, signal?: AbortSignal): Promise<PageResult> {
  return openVectorGeneration(job.map).page(job, signal);
}
