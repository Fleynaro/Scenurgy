import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  GenerationGateway,
  parseDurableId,
  type DurableId,
  type GenerationIR,
} from "@scenurgy/contracts";
import { latticeBounds } from "@scenurgy/generation";
import {
  isSiteFacing,
  siteCardinalTurns,
  siteRoot,
  type Cell,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  centeredSiteClaimChart,
  frontierSide,
  frontierPacketBytes,
  siteFrontierVersion,
  proposeDryPad,
  cutDetailBytes,
} from "@scenurgy/settlement-pack/frontier";
import {
  siteAuthority,
  siteFrame,
  siteFacingOperation,
  supportsSiteOrientation,
  regionalContinuationSitePack,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { openFrontierReader } from "../../compute/site";
import { packetHash } from "../../compute/site/packet";
import { fingerprint } from "../../rendering/site/display-hash";
import {
  readSiteSurfaces,
  readPlacedStockSurfaces,
  type SiteContactSource,
} from "../../rendering/site/physical-surfaces";
import { readRegionalSettlementSource } from "../settlement-hold";
import type { SiteCompanionServices } from "./companion-read";

const operation = "excavation:review";
/** Detached review vocabulary only. No writer, hold, camera or default
 * authoring permission is linked by this optional metadata pack. */
export const excavationReviewSitePack: SiteProviderPack = freezeData({
  namespace: "excavation",
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: operation,
      kind: "operation",
      label: "Review one protected dry substrate replacement",
      signature: { args: [{ kind: "entity" }, { kind: "entity" }], result: { kind: "boolean" } },
    },
  ],
});
/** Host-only approval of one exact read, distinct from the command, its
 * maximum Site envelope and any future irreversible mutation authority. */
export interface DryPadReviewGrant {
  readonly intent: string;
  readonly cell: Cell;
  readonly carrier: DurableId;
  readonly carrierRecipe: string;
  readonly writerEpoch: number;
}
const edition = "excavation:detached/v1";
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const denied = { kind: "Refused", reason: "Scope" } as const;
const missing = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;

/** Interpret only explicitly scoped, non-inherited direct roles. This
 * physical compatibility question is not a latent logical rule resolver. */
function demand(ir: GenerationIR, owner: DurableId, kit: SiteInstallation) {
  if (
    ir.commit.groups ||
    ir.commit.allowPartial ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    ir.entities.length !== 2 ||
    ir.entities.some((r) => r.subject !== undefined) ||
    ir.constraints.length > 2 ||
    ir.constraints.some((c) => c.strength !== "hard" || c.inherited)
  )
    return;
  const root = ir.entities.find(
    (r) => r.worldRef === owner && r.type === siteRoot && r.reuse === "existing-only" && !r.design,
  );
  const item = ir.entities.find((r) => r.reuse === "new" && !r.worldRef);
  if (!root || !item) return;
  let direct = false,
    facing;
  for (const { expression: e } of ir.constraints) {
    if (e.kind !== "call" || e.args.length !== 2) return;
    const [a, b] = e.args;
    if (a?.kind !== "role" || a.path.length) return;
    if (
      e.op === operation &&
      !direct &&
      a.ref === root.id &&
      b?.kind === "role" &&
      !b.path.length &&
      b.ref === item.id
    )
      direct = true;
    else if (
      e.op === siteFacingOperation &&
      facing === undefined &&
      a.ref === item.id &&
      b?.kind === "literal" &&
      isSiteFacing(b.value) &&
      supportsSiteOrientation(kit.metadata)
    )
      facing = siteCardinalTurns[b.value];
    else return;
  }
  return direct ? { item, ...(facing !== undefined && { facing }) } : undefined;
}

/** The shared display hash covers exact visual bytes and face labels.
 * The outer binding adds index width, coverage, owner bounds and detail. */
async function drawKey(g: SiteGeometry) {
  return canonicalHash({
    streams: await fingerprint(g),
    detail: g.detail,
    coverage: g.coverage,
    owners: g.owners,
    bounds: g.bounds,
    widths: g.batches.map((b) => b.indices.BYTES_PER_ELEMENT),
  });
}

async function solidKey(g: SiteContactSource) {
  const { positions, indices } = g;
  if (
    !(positions.buffer instanceof ArrayBuffer) ||
    !(indices.buffer instanceof ArrayBuffer) ||
    positions.byteLength !== positions.buffer.byteLength ||
    indices.byteLength !== indices.buffer.byteLength
  )
    throw Error("Unowned native input");
  return {
    owner: g.owner,
    width: indices.BYTES_PER_ELEMENT,
    indices: await packetHash(indices.buffer),
    positions: await packetHash(positions.buffer),
  };
}

type Panel = Exclude<ReturnType<typeof proposeDryPad>, string | undefined>["near"];
async function observation(
  a: Panel,
  base: SiteGeometry,
  body: SiteContactSource,
  land: SiteContactSource,
) {
  const bytes =
    a.bytes +
    land.indices.byteLength +
    land.positions.byteLength +
    body.indices.byteLength +
    body.positions.byteLength;
  if (bytes > cutDetailBytes) return;
  return {
    source: await drawKey(base),
    cut: a.cut,
    outside: await drawKey(a.exterior),
    body: await drawKey(a.body),
    groundContact: await solidKey(land),
    bodyContact: await solidKey(body),
    bytes,
  };
}

/** @param journal - Actual world at the original authorized carrier.
 * @param kit - Opt-in exact provider installation with retained typed source.
 * @param approval - Independent host grant, never decoded from a transfer or save.
 * @param command - Separate normalized hard demand and physical envelope.
 * @param services - Existing bounded Worker lane; no second pool.
 * @param signal - Observation lifetime; stale detached work is unusable.
 * @param replay - Optional untrusted prior report for byte-exact cold comparison.
 * @returns Immutable measured proposal, not a terminal receipt. The only
 * exported geometry is an expendable preview, never input to revalidation. */
export async function reviewSignedDryPad(
  journal: WorldJournal,
  kit: SiteInstallation,
  approval: DryPadReviewGrant,
  command: string,
  services: SiteCompanionServices,
  signal: AbortSignal,
  replay?: string,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const current = () => {
    if (signal.aborted || journal.head() !== head || journal.read() !== view) return false;
    // A live unresolved command can supersede the empty census before
    // either durable cursor moves. The single-entry checkpoint barrier
    // detects it without attempting, cancelling or dispatching a write.
    try {
      return journal.captureRootCheckpoint(1).head === head;
    } catch {
      return false;
    }
  };
  if (
    !kit.regional ||
    kit.metadata.lock !== head.catalog ||
    // A bare V1 typed carrier is required. A scoped future-policy
    // successor cannot be mistaken for the absence of a standing grant.
    !kit.metadata
      .packPin(regionalContinuationSitePack.namespace)
      ?.version.startsWith(regionalContinuationSitePack.version + "-") ||
    !kit.metadata
      .packPin(excavationReviewSitePack.namespace)
      ?.version.startsWith(excavationReviewSitePack.version + "-")
  )
    return unsupported;
  if (
    head.parent ||
    head.revision !== 1 ||
    head.commandCursor !== 1 ||
    approval.writerEpoch !== head.writerEpoch ||
    !Array.isArray(approval.cell) ||
    !Object.is(approval.cell.length, 2) ||
    !approval.cell.every((n) => Number.isSafeInteger(n) && Math.abs(n) < 2 ** 31)
  )
    return denied;
  if (!current()) return stale;
  const { carrier, carrierRecipe, intent } = approval;
  const cell: Cell = [approval.cell[0], approval.cell[1]];
  const born = journal.birthBatch(carrier),
    receipt = born && journal.receipt(born.outcome.commandId);
  // A vacant inventory today is insufficient: a removed resident may
  // own an old access claim. Require the authentic sole initial birth.
  if (
    !born ||
    born !== journal.batchAtRevision(1) ||
    born.events.length !== 2 ||
    receipt?.kind !== "Committed" ||
    !receipt.admission ||
    receipt.firstSequence !== born.firstSequence ||
    canonicalJson(receipt.outcome) !== canonicalJson(born.outcome) ||
    view.asset(carrier)?.recipe.digest !== carrierRecipe
  )
    return denied;
  try {
    const admitted = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
      command,
    );
    if (!current()) return stale;
    if (
      admitted.kind !== "Admitted" ||
      admitted.hash !== intent ||
      admitted.ir.expectedRevision !== head.revision ||
      journal.receipt(admitted.ir.commandId)
    )
      return denied;
    const ir = admitted.ir,
      want = demand(ir, carrier, kit);
    if (!want) return unsupported;
    const binding = await readRegionalSettlementSource(journal, kit, { head, view }, signal);
    if (!current()) return stale;
    if (binding.kind !== "Source") return binding;
    if (
      binding.reservations.length ||
      binding.carrier.owner !== carrier ||
      binding.carrier.frame !== siteFrame ||
      binding.carrier.recipe.digest !== carrierRecipe ||
      binding.carrier.pose.position.some((n) => n !== 0) ||
      binding.carrier.pose.rotation.some((v, i) => v !== Number(i === 3)) ||
      binding.continuation ||
      binding.source.growth
    )
      return denied;
    const { request, source } = binding,
      chart = centeredSiteClaimChart(source.plan);
    if (!chart) return unsupported;
    // A signed quad spans station centres, not cell edges. Protect both
    // endpoints including the high side, with no half-millimetre rounding.
    const x = cell[0] * frontierSide,
      z = cell[1] * frontierSide;
    const apron = latticeBounds(
      [x, z],
      [x + frontierSide + 1, z + frontierSide + 1],
      request.cellSize,
      chart.originMm,
    );
    const { min, max } = ir.scope;
    if (
      min[0] !== apron.min[0] ||
      min[2] !== apron.min[1] ||
      max[0] !== apron.max[0] ||
      max[2] !== apron.max[1]
    )
      return denied;
    const id =
      "cut." + (await canonicalHash({ cell, carrierRecipe, role: want.item.id })).slice(0, 32);
    if (!current()) return stale;
    if (view.entity(parseDurableId("site:" + id, ""))) return denied;
    const reader = await openFrontierReader(
      services.pool,
      request,
      source,
      services.telemetry,
      services.trace,
      head.catalog,
      undefined,
      undefined,
      current,
    );
    if (!current()) return stale;
    const delivered = (await reader(cell, signal)).geometry;
    if (!current()) return stale;
    if (
      !delivered ||
      frontierPacketBytes(delivered) > cutDetailBytes ||
      delivered.owners.length ||
      delivered.batches.length !== 1
    )
      return missing;
    const close = buildFrontierBlock(source, cell, "near");
    // Consume only a freshly reconstructed source, not mutable received
    // arrays that can be reused between a digest and a physical read.
    if (!close.geometry || (await drawKey(delivered)) !== (await drawKey(close.geometry)))
      return missing;
    if (!current()) return stale;
    const distant = buildFrontierBlock(source, cell, "far");
    if (!distant.geometry) return missing;
    const { type, design } = want.item;
    const result = proposeDryPad(source, close, distant, kit.stock, kit.metadata, {
      id,
      type,
      ...(design !== undefined && { design }),
      ...(want.facing !== undefined && { facing: want.facing }),
    });
    if (!result) return missing;
    if (typeof result === "string") return { kind: "Unresolved", reason: result } as const;
    const { near, far, item, provider, output, recipeSeed } = result;
    const pin = kit.metadata.packPin(provider.split(":")[0] ?? "");
    if (!pin) return missing;
    for (const { body, exterior } of [near, far])
      for (const { bounds } of [body, exterior])
        if (bounds.min[1] < min[1] || bounds.max[1] > max[1]) return denied;
    // Near is authoritative. The far exterior must be byte-identical,
    // not just another visually plausible flat expanse.
    if ((await fingerprint(near.exterior)) !== (await fingerprint(far.exterior))) return missing;
    if (!current()) return stale;
    const land = (
      await readSiteSurfaces(
        near.exterior,
        { size: frontierSide, cellSize: chart.pitchMm / 1000, placed: [] },
        signal,
        undefined,
        cutDetailBytes,
      )
    )?.contacts[0];
    if (!current()) return stale;
    if (!land || land.owner !== null) return missing;
    const contacts = async (tier: Panel, base: SiteGeometry) => {
      const c = (await readPlacedStockSurfaces(tier.body, item, signal, cutDetailBytes))
        ?.contacts[0];
      return c && c.owner === item.id && current() ? observation(tier, base, c, land) : undefined;
    };
    const high = await contacts(near, close.geometry);
    if (!current()) return stale;
    const low = await contacts(far, distant.geometry);
    if (!current()) return stale;
    if (!high || !low) return missing;
    const record = freezeData({
      edition,
      frontier: siteFrontierVersion,
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalog: head.catalog,
      revision: head.revision,
      writerEpoch: head.writerEpoch,
      carrier,
      carrierRecipe,
      original: born.outcome.hash,
      intent,
      scope: ir.scope,
      chart,
      cell,
      role: want.item.id,
      requested: type,
      item,
      provider,
      output,
      pin,
      recipeSeed,
      near: high,
      far: low,
    });
    const archive = canonicalJson(record);
    if (replay !== undefined && replay !== archive) return missing;
    const digest = await canonicalHash(record);
    if (!current()) return stale;
    // No writer, persistent authority, native lease or unfiltered source
    // is handed out. A preview can be discarded or edited by the caller;
    // a cold read will rebuild every array from its independent inputs.
    return { kind: "Measured", record, archive, digest, current, preview: { near, far } } as const;
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return stale;
    if (error instanceof ContractFault || error instanceof RangeError) return denied;
    return missing;
  }
}
