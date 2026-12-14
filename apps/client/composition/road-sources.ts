import { ContractFault } from "@scenurgy/contracts";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { restoreSite, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import {
  inheritedRoadOrigin,
  roadOutletCell,
  roadPublication,
  roadSourceHistoryLimit,
  type RoadSourceScope,
} from "../rendering/site/transport/origin";
import type { RoadSourceBudget, RoadSourceResult } from "../rendering/site/transport/source";
import { installedSiteReader } from "./site-installation";

/** Read-only nomination from an original Site. Values describe signed survey
 * addresses, not empty parcels, usable joins or per-page write grants. */
export interface InstalledRoadOutlet {
  /** Stable published boundary port. Usable only through its actual host issue. */
  readonly port: string;
  /** Station in the original Site grid and unit direction toward the exterior. */
  readonly at: Cell;
  readonly out: Cell;
  /** Signed page containing the first exterior station. */
  readonly cell: Cell;
}

type DiscoveryRefusal = {
  readonly kind: "Rejected";
  readonly reason: "Unsupported" | "InvalidSource" | "BudgetExceeded" | "Stale";
};
export type InstalledRoadOutlets =
  | DiscoveryRefusal
  | { readonly kind: "Discovered"; readonly outlets: readonly InstalledRoadOutlet[] };

const issues = new WeakMap<
  InstalledRoadOutlet,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly scope: RoadSourceScope;
    readonly pitch: number;
    readonly datum: number;
    readonly lifetime: AbortSignal;
    readonly current: () => boolean;
  }
>();
// The existing closed survey allows 48 stations per side. Each dry rim
// station can name one road outlet per outward direction.
const maxRoadOutlets = 4 * 48;
const refuse = (reason: DiscoveryRefusal["reason"]): DiscoveryRefusal => ({
  kind: "Rejected",
  reason,
});

/** @param journal - Ordinary live or recovered World owned by the host.
 * @param signal - Lifetime of this option list and all reads derived from it.
 * @returns Nominations read from the exact installed transport-capable edition
 * and original, verified closed survey. No stock mesh, mutable draft, synthetic
 * signed page or clearance assumption is used to choose these addresses. */
export async function discoverInstalledRoadOutlets(
  journal: WorldJournal,
  signal: AbortSignal,
): Promise<InstalledRoadOutlets> {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  try {
    const kit = await installedSiteReader(head.catalog);
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    if (!kit?.layeredRoads) return refuse("Unsupported");
    if (head.revision > roadSourceHistoryLimit) return refuse("BudgetExceeded");
    const roots = view.byType(siteRoot, undefined, 2);
    const root = roots[0];
    if (roots.length !== 1 || root?.status !== "live") return refuse("InvalidSource");
    const birth = journal.birthBatch(root.id);
    const original = view.asset(root.id)?.recipe.construction;
    if (!birth || !original || !("request" in original) || !("plan" in original))
      return refuse("InvalidSource");

    const { request, plan } = await restoreSite(journal, undefined, kit);
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    // The signed transport source is sealed to the original Site, never to
    // an amended geometry that happens to advertise the same address.
    if (original.request !== request || original.plan !== plan) return refuse("InvalidSource");
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") return refuse("InvalidSource");
    const roads = field.ports.filter((port) => port.kind === "road");
    if (roads.length > maxRoadOutlets) return refuse("BudgetExceeded");
    if (new Set(roads.map(({ id }) => id)).size !== roads.length) return refuse("InvalidSource");

    const outlets: InstalledRoadOutlet[] = [];
    for (const road of roads.sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const cell = Object.freeze(roadOutletCell(road));
      const scope: RoadSourceScope = Object.freeze({
        world: head.world,
        timeline: head.timeline,
        catalog: head.catalog,
        owner: root.id,
        sourceRevision: birth.revision,
        port: road.id,
        cell,
      });
      if (!roadPublication(journal, kit, scope, inheritedRoadOrigin(journal, kit, scope)))
        return refuse("InvalidSource");
      // No live frontier arrays or mutable projector state leave the facade.
      const outlet: InstalledRoadOutlet = Object.freeze({
        port: road.id,
        at: Object.freeze([road.at[0], road.at[1]] as const),
        out: Object.freeze([road.out[0], road.out[1]] as const),
        cell,
      });
      issues.set(outlet, {
        journal,
        kit,
        scope,
        pitch: plan.cellSize,
        datum: road.y,
        lifetime: signal,
        current,
      });
      outlets.push(outlet);
    }
    return { kind: "Discovered", outlets: Object.freeze(outlets) };
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    if (
      (error instanceof WorldFault || error instanceof ContractFault) &&
      error.code === "BudgetExceeded"
    )
      return refuse("BudgetExceeded");
    return refuse("InvalidSource");
  }
}

/** @param journal - Original live reader. @param outlet - Its issued selection.
 * @returns Immutable original survey coordinates for finite candidate nomination.
 * The dry rim datum is a search reference, not measured clearance or a footing.
 * These facts are re-derived on recovery and convey no World writer grant. */
export function inspectInstalledRoadOutlet(journal: WorldJournal, outlet: InstalledRoadOutlet) {
  const issue = issues.get(outlet);
  if (issue?.journal !== journal || !issue.current()) return;
  const { kit, scope, pitch, datum, lifetime } = issue;
  return Object.freeze({ kit, scope, pitch, datum, lifetime });
}

/** @param journal - Same host that discovered the option, not a same-value fork.
 * @param outlet - An actual choice object from discovery. Bytes and copies grant nothing.
 * @param signal - Lifetime of this individual source read and its detached surfaces.
 * @param budget - Optional reduced limits for the existing two-stream reader.
 * @returns Normal signed physical readback. That reader still checks occupancy,
 * lineage, the real mouth and both mesh streams before issuing its own lease. */
export async function openInstalledRoadOutlet(
  journal: WorldJournal,
  outlet: InstalledRoadOutlet,
  signal: AbortSignal,
  budget?: RoadSourceBudget,
): Promise<RoadSourceResult> {
  signal.throwIfAborted();
  const issue = issues.get(outlet);
  if (issue?.journal !== journal) return { kind: "Rejected", reason: "Scope" };
  if (!issue.current()) return { kind: "Rejected", reason: "Stale" };
  const { openRoadSource } = await import("../rendering/site/transport/source");
  signal.throwIfAborted();
  if (!issue.current()) return { kind: "Rejected", reason: "Stale" };
  const { kit, scope, lifetime } = issue;
  const read = AbortSignal.any([signal, lifetime]);
  try {
    const result = await openRoadSource(
      journal,
      kit,
      scope,
      read,
      budget,
      inheritedRoadOrigin(journal, kit, scope),
    );
    signal.throwIfAborted();
    return issue.current() ? result : { kind: "Rejected", reason: "Stale" };
  } catch (error) {
    signal.throwIfAborted();
    if (!issue.current()) return { kind: "Rejected", reason: "Stale" };
    throw error;
  }
}
