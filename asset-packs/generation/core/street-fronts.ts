import { ContractFault } from "@scenurgy/contracts";
import type { Asset, Instance, PageInput, PageResult, ResolveRequest } from "../contracts";
import { assetResult } from "../resolver/assets";
import { shareCourses } from "../urban/courses-share";
import { dice } from "./geometry";

const provider = "russia.brezhnevka";
// Small fixed work envelope even if an edited city is full of slab blocks.
// Both the canonical and the new meshes exist while the optional phase runs.
const maxTemplates = 8,
  maxStaging = 4 * 1024 * 1024,
  reserve = 24 * 1024,
  minHeadroom = 1024;
type Measurement = (instances: readonly Instance[]) => number;
type Offer = Readonly<{
  item: Instance;
  request: ResolveRequest;
  native: Asset;
  seed: number;
}>;

/** @param a - Canonical resolved bounds and placement anchor. @param b - New visual mesh evidence.
 * @returns Whether replacing presentation preserves the exact rotated placement lease. */
function sameEnvelope(a: Asset, b: Asset) {
  return (
    [a.min, a.max, a.anchor].every((v, i) => {
      const w = [b.min, b.max, b.anchor][i];
      return v === undefined
        ? w === undefined
        : w !== undefined && v.x === w.x && v.y === w.y && v.z === w.z;
    }) &&
    a.frontYaw === b.frontYaw &&
    a.providerId === b.providerId &&
    a.classId === b.classId
  );
}

/** @param after - Native candidate stream. @param before - Unpacked original.
 * @param published - Matching original stream, possibly shared in this page.
 * @returns The existing allocation only if the visible bytes are exactly equal. */
function reuseStream<T extends Float32Array | Uint16Array | Uint32Array>(
  after: T,
  before: T | undefined,
  published: T | undefined,
): T {
  if (
    !published ||
    !before ||
    before.constructor !== after.constructor ||
    before.byteLength !== after.byteLength
  )
    return after;
  const wanted = new Uint8Array(after.buffer, after.byteOffset, after.byteLength);
  const old = new Uint8Array(before.buffer, before.byteOffset, before.byteLength);
  for (let k = 0; k < wanted.length; k++) if (wanted[k] !== old[k]) return after;
  return published;
}

/** @param next - Measured detail with native material grouping.
 * @param old - Unpacked original builder result. @param visible - Already interleaved page stock.
 * @returns Candidate arrays with any identical published course/position retained.
 * Reusing original views is important: an equivalent raw Gallery buffer
 * could otherwise undo the page's ordinary signed prefix sharing. */
function shareUnchanged(next: Asset, old: Asset, visible: Instance) {
  return next.meshes.map((mesh) => {
    const index = old.meshes.findIndex((m) => m.part === mesh.part && m.material === mesh.material);
    const original = old.meshes[index],
      published = visible.meshes[index];
    if (
      !original ||
      !published ||
      published.part !== mesh.part ||
      published.material !== mesh.material
    )
      return mesh;
    return {
      ...mesh,
      positions: reuseStream(mesh.positions, original.positions, published.positions),
      indices: reuseStream(mesh.indices, original.indices, published.indices),
      ...(mesh.normals && {
        normals: reuseStream(mesh.normals, original.normals, published.normals),
      }),
      ...(mesh.colors && { colors: reuseStream(mesh.colors, original.colors, published.colors) }),
    };
  });
}

/** @returns One disposable per-page presentation observer. The original
 * resolver, reservations, shape fitting, collision support and authored inputs
 * execute first. An optional mesh cannot spend budgets needed by canonical stock. */
export function streetFronts() {
  const offers = new Map<string, Offer>();
  const nominate: NonNullable<PageInput["streetFrontDetail"]> = (item, request, native) => {
    const frontage = request.frontage;
    if (
      item.providerId !== provider ||
      item.classId !== "apartment" ||
      native.providerId !== provider ||
      request.lod === 2 ||
      (frontage !== "private" && frontage !== "retail" && frontage !== "lobby") ||
      request.context?.region !== "russia" ||
      (request.context.era !== undefined && request.context.era !== "modern")
    )
      return;
    if (Number(native.params.sections) * 2 * Number(native.params.bays) > 12) return;
    // The exact same variation implementation as the regional stock builder.
    const seed = 1 + Math.floor(dice(request.seed, "building-variation") * 99999);
    offers.set(item.id, { item, request, native, seed });
  };

  /** @param page - Closed canonical page, including its original issues.
   * @param bytes - The actual packet backing-allocation counter.
   * @param cap - Existing page transfer ceiling, never raised for extra detail.
   * @param signal - Shared page cancellation.
   * @returns Exact original stock if the optional phase cannot fit.
   * Only build a bounded number of templates, in final signed ID order. */
  async function apply(
    page: PageResult,
    bytes: Measurement,
    cap: number,
    signal?: AbortSignal,
  ): Promise<PageResult> {
    if (!offers.size || page.issues.length || signal?.aborted) return page;
    const sourceBytes = bytes(page.instances);
    if (sourceBytes + minHeadroom > cap) return page;
    const { buildBrezhnevkaStreet } = await import("@scenurgy/russia-pack/urban");
    const variants = new Map<Asset["meshes"], Asset | null>();
    const polished = page.instances.slice();
    let staged = 0,
      changed = false;
    for (const [index, item] of page.instances.entries()) {
      if (signal?.aborted) return page;
      const offer = offers.get(item.id);
      // A late fit may discard/rewrite the nominated occurrence. The
      // ordinary signed compactor rewrites views but not their positions.
      if (
        !offer ||
        item.at !== offer.item.at ||
        item.yaw !== offer.item.yaw ||
        item.meshes.length !== offer.item.meshes.length ||
        !item.meshes.every((m, i) => m.positions === offer.item.meshes[i]?.positions)
      )
        continue;
      const { native, request, seed } = offer;
      let variant = variants.get(native.meshes);
      if (variant === undefined) {
        const normalBytes = bytes([{ ...item, meshes: native.meshes }]);
        if (variants.size >= maxTemplates || staged + normalBytes + reserve > maxStaging) continue;
        variant = null;
        try {
          const { meshes } = await buildBrezhnevkaStreet(native.params, seed);
          const resolved = assetResult(
            request,
            provider,
            native.params,
            meshes,
            native.frontYaw,
            native.anchor,
          );
          if (resolved.asset && sameEnvelope(native, resolved.asset)) {
            const rawBytes = bytes([{ ...item, meshes }]),
              extra = rawBytes - normalBytes;
            // Compare matching raw representations for the per-template
            // construction bound, then use an exact page transfer counter
            // below with the original canonical allocation sharing intact.
            if (extra > 0 && extra <= reserve && staged + rawBytes <= maxStaging) {
              variant = resolved.asset;
              staged += rawBytes;
            }
          }
        } catch (error) {
          if (!(error instanceof ContractFault && error.code === "BudgetExceeded")) throw error;
          // Rendering detail is optional; the original admitted native
          // surface remains valid when an asset-specific ceiling rejects it.
        }
        variants.set(native.meshes, variant);
      }
      if (!variant) continue;
      polished[index] = { ...item, meshes: shareUnchanged(variant, native, item) };
      changed = true;
    }
    // Edited batches lose some of the original shared course prefixes.
    // Repack the candidate using the same bit-exact sharing as the native
    // producer, while the unrevised packet is still available for fallback.
    if (!changed || signal?.aborted) return page;
    const shared = shareCourses(polished);
    return bytes(shared) > cap ? page : { ...page, instances: shared };
  }
  return { nominate, apply };
}
