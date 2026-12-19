import type { Provider, Resolve, ResolveRequest, Resolved } from "../contracts";
import { dice, LIMITS } from "../core/geometry";
import { charge } from "./cache";
import { rejection, assetResult } from "./assets";

/**
 * @param providers - Installed catalog, immutable for one request.
 * @param domain - Exterior planning enforces period safety. An isolated
 * gallery is deliberately allowed to inspect otherwise ineligible recipes.
 * @returns A resolver that only attempts compatible producers. Providers
 * neither see other offers nor mutate a shared provisional placement.
 *
 * Hash each provider independently (rendezvous ranking) instead of picking an
 * array index. Reordering imports or registering an unrelated class must not
 * reshuffle existing residents. An exact provider pin disables substitution.
 */
export function registry(providers: readonly Provider[], domain?: "exterior"): Resolve {
  const installed = new Set<string>(),
    byClass = new Map<string, Provider[]>();
  for (const provider of providers) {
    if (!provider.id || installed.has(provider.id))
      throw Error("Duplicate or empty provider: " + provider.id);
    installed.add(provider.id);
    for (const classId of new Set(provider.classes)) {
      const list = byClass.get(classId) ?? [];
      list.push(provider);
      byClass.set(classId, list);
    }
  }
  return async (request) => {
    if (request.signal?.aborted)
      return rejection(request, "cancelled", "Cancelled before selection");
    const rank = (p: Provider) => dice(request.seed, JSON.stringify([request.classId, p.id]));
    const offers = (byClass.get(request.classId) ?? []).filter(
      (p) => (request.providerId === undefined ? !p.pinnedOnly : p.id === request.providerId),
    );
    // A constrained regional registration is also an explicit positive
    // era declaration. Inspection outside an exterior world remains free.
    const era = request.context?.era;
    if (domain === "exterior" && era && era !== "medieval" && offers.length &&
        offers.every((p) => p.pinnedOnly && p.eras && !p.eras.includes(era)))
      return rejection(request, "conflict", "Pinned provider cannot occupy the requested era.");
    const restricted = domain === "exterior" && request.context?.era === "medieval";
    // Require positive capability *before* ranking or fallback. Unknown
    // offers remain unsupported, not falsely presented as conflicting stock.
    const candidates = offers
      .filter((p) => !restricted || p.eras?.includes("medieval"))
      .sort((a, b) => rank(b) - rank(a) || (a.id < b.id ? -1 : 1));
    if (restricted) {
      if (offers.length && !candidates.length)
        return rejection(
          request,
          "conflict",
          (request.providerId ?? request.classId) +
            " has no eligible medieval provider for " +
            request.classId +
            ".",
        );
      if (
        request.route?.tram?.length ||
        request.route?.links.some((s) => s.crossing || s.use || s.transitOnly)
      )
        return rejection(
          request,
          "conflict",
          "A motor interchange, marked crossing or tram cannot occupy a medieval street.",
        );
      // A style bias can neither admit a modern producer nor force an
      // electric component. Hard controls remain untouched for validation.
      request = { ...request, strictEra: "medieval", context: { ...request.context, scifi: 0 } };
    }
    let failure: Resolved | undefined;
    for (const provider of candidates) {
      const result =
        request.reserveLods && (provider.variableFootprint === true || provider.variableFootprint?.(request))
          ? await reserve(provider, request)
          : await attempt(provider, request);
      if (result.asset) return result;
      // A thrown implementation bug or incomplete evidence is not evidence of
      // physical incompatibility; don't let a backup hide a broken provider.
      if (result.issue.code !== "conflict" && result.issue.code !== "unsupported") return result;
      if (!failure || result.issue.code === "conflict") failure = result;
    }
    return (
      failure ??
      rejection(
        request,
        "unsupported",
        "No provider for " +
          request.classId +
          (request.providerId === undefined ? "" : " pinned to " + request.providerId),
      )
    );
  };
}

/**
 * @param provider - One identity whose silhouettes vary between tiers.
 * @param request - Canonical projection plus the need for placement bounds.
 * @returns Only the canonical mesh and pivot, but the union of the measured
 * local envelopes. The most detailed crown need not be the widest: a sparse
 * mid-distance spray can extend past both the near and far silhouettes.
 *
 * Project alternate tiers sequentially without admitting either to the LRU.
 * Charge all three against a single request ceiling, even if a builder happens
 * to share an atlas. Ordinary infill and render requests never pay this cost.
 */
async function reserve(provider: Provider, request: ResolveRequest): Promise<Resolved> {
  const first = await attempt(provider, request);
  if (first.issue) return first;
  const a = first.asset;
  const min = { ...a.min },
    max = { ...a.max };
  // If no explicit socket is supplied, preserve the placement pivot implied
  // by the original bounds. A wider branch must not move an existing trunk.
  const anchor = a.anchor ?? { x: (min.x + max.x) / 2, y: min.y, z: (min.z + max.z) / 2 };
  let cost = charge(a);
  const overflow = () =>
    rejection(request, "budget", provider.id + ": tier reservation exceeds the geometry budget");
  if (cost > LIMITS.pageBytes) return overflow();
  for (const lod of [0, 1, 2] as const) {
    if (lod === request.lod) continue;
    const projected = await attempt(provider, { ...request, lod });
    if (projected.issue) return projected;
    cost += charge(projected.asset);
    if (cost > LIMITS.pageBytes) return overflow();
    for (const key of ["x", "y", "z"] as const) {
      min[key] = Math.min(min[key], projected.asset.min[key]);
      max[key] = Math.max(max[key], projected.asset.max[key]);
    }
  }
  if (
    max.x - min.x > (request.maxWidth ?? Infinity) + 0.0001 ||
    max.z - min.z > (request.maxDepth ?? Infinity) + 0.0001
  )
    return rejection(
      request,
      "conflict",
      provider.id + ": combined tier footprint exceeds available space",
    );
  return { asset: { ...a, min, max, anchor } };
}

/** @param provider - Compatible class candidate. @param request - Hard constraints.
 * @returns Checked result; even a replacement cannot relabel itself or silently
 * change an authored physical property to make a model fit. */
async function attempt(provider: Provider, request: ResolveRequest): Promise<Resolved> {
  try {
    const result = await provider.build(request);
    if (request.signal?.aborted) return rejection(request, "cancelled", "Cancelled during build");
    if (result.issue) return result;
    const a = result.asset;
    if (a.classId !== request.classId || a.providerId !== provider.id || !a.meshes.length)
      return rejection(request, "failed", provider.id + ": provider identity or geometry mismatch");
    for (const [key, value] of Object.entries(request.params ?? {}))
      if (!Object.hasOwn(a.params, key) || a.params[key] !== value)
        return rejection(request, "unsupported", provider.id + ": cannot preserve " + key);
    if (
      a.bearingRadius !== undefined &&
      (!Number.isFinite(a.bearingRadius) ||
        a.bearingRadius <= 0 ||
        a.bearingRadius > 64 ||
        a.anchor === undefined)
    ) {
      return rejection(request, "failed", provider.id + ": invalid embedded bearing");
    }
    // A third-party summary is not proof. Require the published local extent
    // to contain every emitted vertex, allowing only Float32 export noise.
    const actual = assetResult(request, provider.id, a.params, a.meshes, a.frontYaw, a.anchor);
    if (actual.issue) return actual;
    for (const key of ["x", "y", "z"] as const) {
      if (
        !Number.isFinite(a.min[key]) ||
        !Number.isFinite(a.max[key]) ||
        a.min[key] > actual.asset.min[key] + 0.0001 ||
        a.max[key] < actual.asset.max[key] - 0.0001
      )
        return rejection(
          request,
          "failed",
          provider.id + ": declared envelope misses native geometry",
        );
    }
    if (
      a.max.x - a.min.x > (request.maxWidth ?? Infinity) + 0.0001 ||
      a.max.z - a.min.z > (request.maxDepth ?? Infinity) + 0.0001
    )
      return rejection(
        request,
        "conflict",
        provider.id + ": reserved footprint exceeds available space",
      );
    return result;
  } catch (error) {
    return rejection(
      request,
      request.signal?.aborted ? "cancelled" : "failed",
      provider.id + ": " + (error instanceof Error ? error.message : "native build failed"),
    );
  }
}
