import { validatePreparedAsset, validateProjectedAssetBindings } from "@scenurgy/asset-sdk";
import type { DetailSource } from "../rendering/detail-stream";
import { canonicalHash, canonicalJson, parseLocalId } from "@scenurgy/contracts";
import type { DurableId, LocalId, QualifiedSymbol } from "@scenurgy/contracts";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { WorldFault } from "@scenurgy/world";
import type { AssetBinding, WorldJournal } from "@scenurgy/world";
import { previewByteLimit } from "../assets/preview/asset-preview-protocol";
import type { AssetPreviewReply } from "../assets/preview/asset-preview-protocol";
import { decodeAssetViewReply } from "../assets/committed/asset-view-protocol";
import type { AssetViewInput, AssetViewWork } from "../assets/committed/asset-view-protocol";
import type { ComputePool } from "../compute/compute-pool";
import type { WorkerManifest } from "../assets/committed/worker-catalog";

/** CPU-owned data ready for the exact preview scene after demand validation. */
export interface WorldAssetView {
  /** Original World-owned pose, owner and recipe. */ readonly binding: AssetBinding;
  /** Checked render buffers and stable surface identities. */ readonly geometry: AssetPreviewReply;
  /** Exact level selected by this receiver, not a provider annotation. */ readonly level: number;
}

/** Retained catalog and representation parameters chosen by the trusted host. */
export interface WorldAssetViewDemand {
  /** Live owner requested by the viewer. */ readonly owner: DurableId;
  /** Exact bound type the viewer can request from the retained provider. */ readonly type: QualifiedSymbol;
  /** Exact historical setting from which the provider remains eligible. */ readonly setting: QualifiedSymbol;
  /** Verified manifest byte source for the original recipe lock. */ readonly manifests: readonly WorkerManifest[];
  /** Desired provider level. */ readonly level: number;
}

/**
 * Materialize existing World facts under an independent readiness fence.
 * A late result cannot create a new entity, replace a different binding or
 * reintroduce a destroyed owner's geometry.
 * @param journal - Renderer-independent authoritative World.
 * @param demand - Authorized owner, exact historical artifacts and desired representation.
 * @param pool - Existing persistent client compute worker.
 * @param telemetry - Browser-side diagnostic scope.
 * @param signal - Lifetime of the active view.
 * @param parent - Trace linking this demand to its authorized request if present.
 * @returns Owned CPU render buffers and the verified initial placement.
 */
export async function materializeWorldAssetView(
  journal: WorldJournal,
  demand: WorldAssetViewDemand,
  pool: Pick<ComputePool, "submit">,
  telemetry: Telemetry,
  signal: AbortSignal,
  parent?: TraceCarrier,
): Promise<WorldAssetView> {
  const span = telemetry.start(
    "world.asset.view",
    {},
    parent === undefined ? undefined : telemetry.extract(parent),
  );
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    const { head, view } = journal.snapshot();
    const owner = view.entity(demand.owner);
    const binding = view.asset(demand.owner);
    if (owner?.status !== "live" || binding === undefined || !owner.types.includes(demand.type))
      throw new WorldFault("InvalidProposal", "Visual demand requires a committed live asset");
    const input: AssetViewInput = {
      type: demand.type,
      setting: demand.setting,
      manifests: demand.manifests,
      recipe: binding.recipe,
      level: demand.level,
      token: {
        world: head.world,
        timeline: head.timeline,
        revision: head.revision,
        writerEpoch: head.writerEpoch,
        session: demand.owner,
        branch: parseLocalId("residency", ""),
        job: parseLocalId("visual", ""),
      },
    };
    const packet = new TextEncoder().encode(canonicalJson(input)).buffer;
    const requestHash = await canonicalHash(input);
    signal.throwIfAborted();
    const trace = telemetry.inject(span);
    const task: AssetViewWork = { kind: "asset.view", version: 1, packet, trace };
    const geometry = await pool.submit({
      key: "world.asset.view",
      priority: 0,
      input: task,
      transfer: [packet],
      reserveBytes: 2 * packet.byteLength + previewByteLimit,
      signal,
      observe: () => telemetry.observe("compute.dispatch", telemetry.extract(trace)),
      decode: (raw) => {
        const projection = decodeAssetViewReply(
          raw,
          requestHash,
          span.spanContext().traceId,
          binding.recipe.digest,
        );
        // Correlation and a valid index partition cannot authorize presentation
        // metadata. Compare it with the World-owned construction before upload.
        validateProjectedAssetBindings(
          validatePreparedAsset(binding.recipe),
          input.level,
          projection,
        );
        return projection;
      },
    });
    // The checked CPU buffers are still provisional resources. An
    // unrelated update may advance the exact head, while receipt-only
    // deliveries leave these authoritative dependencies unchanged.
    signal.throwIfAborted();
    const now = journal.head();
    if (now.timeline !== head.timeline || now.writerEpoch !== head.writerEpoch)
      throw new WorldFault("StaleWriter", "Visual demand lost its World writer fence");
    if (now.revision !== head.revision || journal.read().asset(demand.owner) !== binding)
      throw new WorldFault("StaleRevision", "Visual demand lost its accepted binding fence");
    if (packet.byteLength !== 0) throw new RangeError("View demand bytes were not transferred");
    span.setAttribute("scenurgy.asset.triangles", geometry.triangles);
    status = "ok";
    return { binding, geometry, level: input.level };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}

/** @param geometry - Content-bound, partition-checked renderer buffers.
 * @returns Stable slot IDs with drawable triangles in this representation.
 * A construction slot that is not drawn here (e.g. a fracture cap) isn't a pick cue.
 * The view protocol already bounds the total number of ranges. */
function drawableSlots(geometry: AssetPreviewReply): ReadonlySet<LocalId> {
  const slots = new Set<LocalId>();
  for (const mesh of geometry.meshes) for (const surface of mesh.surfaces) slots.add(surface.slot);
  return slots;
}

/**
 * @param journal - Authority owning the exact active binding.
 * @param demand - Same validated manifest and provider as the initial display.
 * @param initial - The original checked level-zero display of this exact owner. Only its
 * binding and bounded drawable slot IDs survive this call, never another geometry buffer.
 * @param pool - Existing bounded worker transport shared with initial materialization.
 * @param telemetry - Renderer diagnostics.
 * @param parent - Parent launch trace.
 * @returns A visual-only source. Intact inspection needs every reference pick part,
 * drawable slot and interface, even if a cue is small at this viewing distance.
 */
export function worldAssetDetail(
  journal: WorldJournal,
  demand: WorldAssetViewDemand,
  initial: WorldAssetView,
  pool: Pick<ComputePool, "submit">,
  telemetry: Telemetry,
  parent: TraceCarrier,
): DetailSource<AssetPreviewReply> {
  const head = journal.head();
  const { binding, geometry, level: initialLevel } = initial;
  const levels = validatePreparedAsset(binding.recipe).construction.lods;
  const reference = levels[0];
  if (
    !reference ||
    demand.level !== 0 ||
    initialLevel !== 0 ||
    demand.owner !== binding.owner ||
    geometry.digest !== binding.recipe.digest
  )
    throw Error("Missing initial reference level");
  const requiredSlots = drawableSlots(geometry);
  // The trial must fit beside the active lease. Each owner already has a
  // bounded reservation for its initial level. The group stages at most one
  // additional transfer of previewByteLimit bytes and one corresponding mesh.
  const eligible = levels.filter((level) => {
    if (level.maxBytes > previewByteLimit || level.maxTriangles > 12000) return false;
    const parts = new Set(level.exactParts),
      ports = new Set(level.ports);
    return (
      reference.exactParts.every((part) => parts.has(part)) &&
      reference.ports.every((port) => ports.has(port))
    );
  });
  const current = () => {
    const now = journal.head();
    return (
      now.timeline === head.timeline &&
      now.writerEpoch === head.writerEpoch &&
      now.revision === head.revision &&
      journal.read().asset(demand.owner) === binding
    );
  };
  return {
    current,
    levels: eligible,
    async load(level, signal) {
      if (!current() || !eligible.some((l) => l.level === level))
        throw Error("Stale visual demand");
      const result = await materializeWorldAssetView(
        journal,
        { ...demand, level },
        pool,
        telemetry,
        signal,
        parent,
      );
      if (!current() || result.binding !== binding) throw Error("Visual binding changed");
      const offered = drawableSlots(result.geometry);
      for (const slot of requiredSlots)
        if (!offered.has(slot))
          // Slot ownership and appearance have already been bound to the recipe.
          // Refuse the replacement rather than losing a distinct pick and its
          // finish while displaying the same semantic part under another slot.
          throw new RangeError("Visual detail omitted a reference surface slot");
      return result.geometry;
    },
  };
}
