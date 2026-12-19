import { ContractFault } from "@scenurgy/contracts";
import type { Asset, Instance, PageInput, PageResult } from "../contracts";
import { assetResult } from "../resolver/assets";
import { dice } from "./geometry";

const provider = "russia.khrushchyovka";
const steel = "russia:finish.rail";
const guardedPost = /^front\.s\d+\.f[1-3]\.(?:left|right)\d+\.balcony\.leftPost$/;
const maxAttempts = 4;
const maxTriangles = 672;
const maxDrawBytes = 40 * 1024;
type Offer = {
  item: Instance;
  native: Asset;
  request: Parameters<NonNullable<PageInput["streetFrontDetail"]>>[1];
};

/** @returns One job-local observer. Only the already placed, private primary
 * front can have a lower rail; a pinned or subsidiary house never nominates.
 * Read the existing open posts before requesting another native survey. */
export function streetGuards() {
  const offers = new Map<string, Offer>(),
    eligible = new WeakMap<Asset["meshes"], boolean>();
  const nominate: NonNullable<PageInput["streetFrontDetail"]> = (item, request, native) => {
    if (
      item.providerId !== provider ||
      native.providerId !== provider ||
      item.classId !== "apartment" ||
      request.lod === 2 ||
      request.frontage !== "private" ||
      request.context?.region !== "russia" ||
      (request.context.era !== undefined && request.context.era !== "modern")
    )
      return;
    let known = eligible.get(native.meshes);
    if (known === undefined) {
      known = native.meshes.some(
        (draw) =>
          draw.material === steel && draw.surfaces?.some((range) => guardedPost.test(range.part)),
      );
      eligible.set(native.meshes, known);
    }
    if (known) offers.set(item.id, { item, native, request });
  };

  /** @param page - Finish the preceding window lease before offering guards.
   * @param bytes - Exact unique backing accounting, including shared soil.
   * @param cap - Existing carrier budget, not a second rail allocation.
   * @param admit - Complete wire admission against both pre- and post-window stock.
   * @param signal - Existing World job token. @returns The same page unchanged
   * unless one complete occurrence is accepted, in the canonical signed ID order.
   * No copied/repacked stock batches even on a successful addition. */
  async function apply(
    page: PageResult,
    bytes: (items: readonly Instance[]) => number,
    cap: number,
    admit: (candidate: PageResult) => boolean,
    signal?: AbortSignal,
  ): Promise<PageResult> {
    if (!offers.size || page.issues.length || signal?.aborted) return page;
    const free = cap - bytes(page.instances);
    if (free < 1024) return page;
    const { buildWalkUpGuardOverlay } = await import("@scenurgy/russia-pack/urban");
    const variants = new WeakMap<
      Asset["meshes"],
      Awaited<ReturnType<typeof buildWalkUpGuardOverlay>>
    >();
    let attempts = 0;
    for (const [index, item] of page.instances.entries()) {
      if (signal?.aborted) return page;
      const offer = offers.get(item.id);
      if (
        !offer ||
        item.at !== offer.item.at ||
        item.yaw !== offer.item.yaw ||
        item.meshes.length !== offer.item.meshes.length ||
        !item.meshes.every((part, i) => part.positions === offer.item.meshes[i]?.positions)
      )
        continue;
      const { native, request } = offer;
      let extra = variants.get(native.meshes);
      if (!extra) {
        if (attempts++ >= maxAttempts) break;
        try {
          const seed = 1 + Math.floor(dice(request.seed, "building-variation") * 99999);
          extra = await buildWalkUpGuardOverlay(native.params, seed);
        } catch (error) {
          if (!(error instanceof ContractFault && error.code === "BudgetExceeded")) throw error;
          extra = [];
        }
        variants.set(native.meshes, extra);
      }
      const draw = extra[0];
      if (
        !draw ||
        extra.length !== 1 ||
        draw.part !== "street-guard" ||
        draw.material !== steel ||
        draw.indices.length > maxTriangles * 3 ||
        !draw.surfaces?.length ||
        !draw.surfaces.every(
          (range) =>
            range.part.includes(".worldGuard.") &&
            range.windowRoom === undefined &&
            range.windowOpening === undefined,
        )
      )
        continue;
      if (bytes([{ ...item, meshes: extra }]) > Math.min(free, maxDrawBytes)) continue;
      const { asset } = assetResult(request, provider, native.params, extra);
      if (
        !asset ||
        asset.min.x < native.min.x ||
        asset.min.y < native.min.y ||
        asset.min.z < native.min.z ||
        asset.max.x > native.max.x ||
        asset.max.y > native.max.y ||
        asset.max.z > native.max.z
      )
        continue;
      if (signal?.aborted) return page;
      const instances = page.instances.slice();
      instances[index] = { ...item, meshes: [...item.meshes, draw] };
      const candidate = { ...page, instances };
      if (admit(candidate)) return candidate;
    }
    return page;
  }
  return { nominate, apply };
}
