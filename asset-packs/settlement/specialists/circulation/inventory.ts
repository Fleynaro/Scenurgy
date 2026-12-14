import { canonicalJson, ContractFault, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { executeSpecialists, type SpecialistTask } from "@scenurgy/generation";
import { occupiedAssetBounds, WorldFault } from "@scenurgy/world";
import type { AssetBinding, RelationRecord, WorldJournal, WorldView } from "@scenurgy/world";
import type { ProtectedRect } from "../../infrastructure/ground-approach";
import type { CirculationInstallation } from "./catalog";
import { circulationScope } from "./catalog";
import { bindPart, identity } from "./binding";
import { refusals, type Offer } from "./demand";
import { activeExits, measureLevelTransfers, type LevelTransfer } from "./transfers";
import { joinPorts, measuredJoin, type Join } from "./joins";
import { fits, type Placed } from "./placement";
import { readStored, type StoredPart } from "./record";
import type { SourcePort } from "./parts";
import { partDependencies, readPartDependencies } from "./prerequisites";
import type { ConstructionSurvey } from "./survey";

export interface SavedPart {
  readonly offer: Offer;
  readonly data: StoredPart;
  readonly binding: AssetBinding;
  readonly revision: number;
  /** Dependent ports from the birth grant, keyed by actual durable target. */
  readonly dependencies?: ReadonlyMap<SourcePort, DurableId>;
}
export interface Inventory {
  readonly saved: readonly SavedPart[];
  readonly obstacles: readonly ProtectedRect[];
  readonly edges: readonly RelationRecord[];
}
export interface MeasuredInventory {
  readonly transfers?: readonly LevelTransfer[];
  readonly parts: readonly Placed[];
  readonly obstacles: readonly ProtectedRect[];
  readonly edges: readonly RelationRecord[];
}
const mm = (b: {
  min: readonly [number, number];
  max: readonly [number, number];
}): ProtectedRect => ({
  minXmm: 1000 * b.min[0],
  maxXmm: 1000 * b.max[0],
  minZmm: 1000 * b.min[1],
  maxZmm: 1000 * b.max[1],
});
/** The frame inventory is complete or the attempt stops. Type/owner aliases alone never turn
 * another installation's solid, damaged historical binding or a protected claim into free land. */
export function inspectFrame(journal: WorldJournal, view: WorldView, kit: CirculationInstallation) {
  const saved: SavedPart[] = [],
    obstacles: ProtectedRect[] = [],
    edges: RelationRecord[] = [];
  try {
    const entries = view.occupancy(circulationScope.frame, 64);
    for (const claim of entries.reservations) obstacles.push(mm(claim.bounds));
    for (const binding of entries.assets) {
      const r = binding.recipe,
        link = kit.links.find((p) => p.id === r.provider);
      if (!link) {
        const b = occupiedAssetBounds(binding);
        obstacles.push(mm({ min: [b.min[0], b.min[2]], max: [b.max[0], b.max[2]] }));
        continue;
      }
      const entity = view.entity(binding.owner),
        data = readStored(r.construction),
        v = r.recipeVersion;
      // Version one was emitted by the original single-publication reader. New receipts pin
      // their own origin revision, independent of intervening cancellations, forks or no-ops.
      const origin = journal.birthBatch(binding.owner),
        revision = origin?.revision;
      if (
        !data ||
        !origin ||
        (v === 2 && (!("originRevision" in r) || r.originRevision !== revision)) ||
        typeof revision !== "number" ||
        revision < 1 ||
        (v !== 1 && v !== 2) ||
        r.catalog !== kit.metadata.lock ||
        r.outputType !== link.type ||
        entity?.status !== "live" ||
        entity.types.length !== 1 ||
        entity.types[0] !== r.outputType ||
        entity.design !== link.id + ".design" ||
        (["length", "width"] as const).some(
          (k) => data.size[k] !== link.size[k] && !link.parameters?.includes(k),
        )
      )
        return refusals("IncompleteContext");
      if (
        origin.outcome.hash !== r.dependencyFingerprint ||
        origin.outcome.bindings[data.demand.role] !== binding.owner ||
        !origin.events.some(
          (e) =>
            e.kind === "Asset.Bind" &&
            e.binding.owner === binding.owner &&
            canonicalJson(e.binding) === canonicalJson(binding),
        )
      )
        return refusals("IncompleteContext");
      const outgoing = Object.keys(joinPorts).flatMap((op) =>
        view.relations(binding.owner, op, "out", undefined, 13),
      );
      if (outgoing.length > 12) return refusals("BudgetExceeded");
      if (
        data.outgoing.some(
          (e) =>
            !outgoing.some(
              (edge) => edge.relation === e.kind && edge.to === origin.outcome.bindings[e.to],
            ),
        )
      )
        return refusals("IncompleteContext");
      edges.push(...outgoing);
      const digest = kit.metadata.packPin(link.id.split(":")[0] ?? "")?.digest;
      if (!digest || digest !== r.packageDigest) return refusals("IncompleteContext");
      const offer: Offer = {
        role: data.demand.role,
        owner: binding.owner,
        provider: parseSymbol(link.id, ""),
        type: parseSymbol(link.type, ""),
        link,
        packageDigest: digest,
        cost: link.cost,
        size: data.size,
        fixed: {
          x: data.at.x,
          z: data.at.z,
          mounted: data.outgoing.some((e) => e.kind === "circulation:ascentIn"),
        },
      };
      const reads = link.reads?.length && partDependencies(link, data.outgoing);
      if (link.reads?.length && !reads) return refusals("IncompleteContext");
      const dependencies = reads ? new Map<SourcePort, DurableId>() : undefined;
      if (reads && dependencies)
        for (const [port, role] of reads) {
          const target = origin.outcome.bindings[role];
          if (!target) return refusals("IncompleteContext");
          dependencies.set(port, target);
        }
      saved.push({ offer, data, revision, binding, ...(dependencies && { dependencies }) });
    }
    return { kind: "Captured" as const, value: { saved, obstacles, edges } };
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return refusals("BudgetExceeded");
    if (error instanceof ContractFault) return refusals("IncompleteContext");
    throw error;
  }
}
export const overlap = (a: ProtectedRect, b: ProtectedRect) =>
  a.minXmm < b.maxXmm && b.minXmm < a.maxXmm && a.minZmm < b.maxZmm && b.minZmm < a.maxZmm;
export const neighbors = (edges: readonly RelationRecord[], a: DurableId, b: DurableId) =>
  edges.some((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a));
/** Regenerate every owned live part and its original digest before trusting capacities or positions.
 * Foreign assets remain obstacles. Read live directed edges independently: later publications may
 * add a compatible arrival to an old doorway without replacing a byte in its original binding. */
export async function measureInventory(
  inventory: Inventory,
  kit: CirculationInstallation,
  survey: ConstructionSurvey,
  signal: AbortSignal,
  current: () => boolean,
) {
  // A cold read is not another alternative search. Each durable owner has one exact
  // producer and pose; its selected inputs must pass their original recipe checks
  // before a dependent part can use them. Await hashing without a writer or worker lease.
  const jobs: SpecialistTask<Placed>[] = [];
  for (const { offer, binding, data, dependencies, revision } of inventory.saved) {
    const at = offer.fixed;
    if (!at) return;
    jobs.push({
      key: binding.owner,
      reads: dependencies ? [...dependencies.values()] : [],
      async run({ inputs }) {
        const evidence =
          dependencies &&
          readPartDependencies(dependencies, (key) => inputs.get(key)?.physical, signal);
        if (evidence && "kind" in evidence) return evidence;
        const physical = offer.link.measure(at, offer.size, survey, signal, undefined, evidence);
        if (!physical || !fits(data.demand, physical, at, survey, signal, offer))
          return refusals("IncompleteContext");
        const part = { offer, at, physical };
        const rebuilt = await bindPart(
          kit,
          part,
          data.demand,
          data.outgoing,
          binding.recipe.dependencyFingerprint,
          survey,
          binding.recipe.recipeVersion,
          revision,
        );
        return canonicalJson(rebuilt) === canonicalJson(binding)
          ? { kind: "Produced", value: part }
          : refusals("IncompleteContext");
      },
    });
  }
  const rebuiltParts = await executeSpecialists(jobs, {
    // The inventory admits at most 64 owners. Readback has no new producer or retry.
    maxRuns: 64,
    maxReplans: 0,
    signal,
    current,
  });
  if (rebuiltParts.kind !== "Complete") return;
  const parts: Placed[] = [],
    indexed = new Map<DurableId, Placed>();
  for (const { binding } of inventory.saved) {
    signal.throwIfAborted();
    const p = rebuiltParts.values.get(binding.owner);
    if (!p) return;
    const { physical } = p;
    for (const peer of parts) {
      if (
        !!physical.parcel === !!peer.physical.parcel &&
        overlap(physical.footprint, peer.physical.footprint) &&
        !neighbors(inventory.edges, binding.owner, identity(peer.offer))
      )
        return;
    }
    if (inventory.obstacles.some((b) => overlap(physical.footprint, b))) return;
    parts.push(p);
    indexed.set(binding.owner, p);
  }
  const claimed = new Set<string>();
  for (const e of inventory.edges) {
    const a = indexed.get(e.from),
      b = indexed.get(e.to),
      kind = e.relation as Join;
    if (!a || !b || !measuredJoin(kind, a.physical, b.physical, signal)) return;
    for (const key of [e.from + "/" + joinPorts[kind][0], e.to + "/" + joinPorts[kind][1]]) {
      if (claimed.has(key)) return;
      claimed.add(key);
    }
  }
  const outlets = new Set(
    parts.filter((p) => p.offer.link.upperExitOffsetMm !== undefined).map((p) => identity(p.offer)),
  );
  const active = activeExits(outlets, inventory.edges);
  if (!active) return;
  const transfers = measureLevelTransfers(
    active,
    new Map(parts.map((p) => [identity(p.offer), p.physical])),
    signal,
  );
  if (!transfers) return;
  return { parts, edges: inventory.edges, obstacles: inventory.obstacles, transfers };
}
/** Viewer keys are no longer request locals after several independent authors have used
 * the same name. Each construction owner has one unique, bounded local suffix. */
export const displayRole = (id: DurableId) => parseLocalId(id.slice("construction:".length), "");
