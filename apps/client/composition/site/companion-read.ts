import { canonicalJson, type DurableId } from "@scenurgy/contracts";
import {
  WorldJournal,
  type AssetBinding,
  type PlanarReservation,
  type WorldGenesis,
} from "@scenurgy/world";
import {
  siteFrame,
  type SiteInstallation,
  type restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import {
  siteRoot,
  type Cell,
  type NativeGroundBuild,
  type SiteBatch,
} from "@scenurgy/settlement-pack";

import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { SiteCompute } from "../../compute/site";

export type RetainedSite = Awaited<ReturnType<typeof restoreSite>>;
export type SiteViewportReadback = Parameters<typeof restoreSite>[4];
export type SiteViewportCourse = Parameters<typeof restoreSite>[3];

/** Independent verified asset. The renderer will resolve the actual signed
 * native page and re-charge both forms under its own bound. */
interface Member {
  readonly asset: AssetBinding;
  readonly cell: Cell;
  readonly bytes: number;
}
interface IndexedMember {
  readonly batches: readonly SiteBatch[];
  readonly collision: RouteMesh;
}
export type SiteCompanionMember = Member &
  (
    | {
        readonly native: Readonly<{ near: NativeGroundBuild; far: NativeGroundBuild }>;
        readonly indexed?: never;
      }
    | {
        readonly native?: never;
        readonly indexed: Readonly<{ near: IndexedMember; far: IndexedMember }>;
      }
  );
export interface SiteCompanionServices {
  readonly pool: SiteCompute;
  readonly telemetry: Telemetry;
  readonly trace: TraceCarrier;
}
export interface SiteCompanionProjection {
  readonly site: RetainedSite;
  readonly source: DurableId;
  readonly members: readonly SiteCompanionMember[];
  readonly holds?: readonly PlanarReservation[];
  /** Bounded, compiled native group policy, never selected from save metadata. */
  readonly nativePageLimit?: number;
  current(): boolean;
}
export type SiteCompanionReader = (
  journal: WorldJournal,
  kit: SiteInstallation,
  signal: AbortSignal,
  options: {
    readonly readback?: SiteViewportReadback;
    readonly course?: SiteViewportCourse;
    readonly services?: SiteCompanionServices;
  },
) => Promise<SiteCompanionProjection | undefined>;

/** The regional hold reader historically only opens exact roots. Rebuild
 * precisely the authenticated parent's complete short prefix for its
 * read-only use. Never expose the private journal or rerun a writer. */
export function reopenCompanionRoot(journal: WorldJournal) {
  const head = journal.head(),
    p = head.parent;
  if (
    !p ||
    !Number.isSafeInteger(p.revision) ||
    p.revision < 1 ||
    p.revision > 16 ||
    p.revision !== head.revision ||
    p.nextSequence !== head.nextSequence ||
    p.commandCursor !== head.commandCursor ||
    p.commandCursor > 16 ||
    head.writerEpoch < 2
  )
    return;
  const batches = journal.batches(undefined, 16),
    receipts = journal.commandReceipts(undefined, 16);
  if (
    batches.length !== p.revision ||
    receipts.length !== p.commandCursor ||
    [...batches, ...receipts].some(
      (row) =>
        row.catalog !== head.catalog || row.world !== head.world || row.timeline !== p.timeline,
    )
  )
    return;
  if (
    batches.some((batch) => {
      const terminal = journal.inheritedReceipt(p.timeline, batch.outcome.commandId);
      return (
        terminal?.kind !== "Committed" ||
        !terminal.admission ||
        terminal.firstSequence !== batch.firstSequence ||
        canonicalJson(terminal.outcome) !== canonicalJson(batch.outcome)
      );
    })
  )
    return;
  const genesis: WorldGenesis = {
    world: head.world,
    timeline: p.timeline,
    seed: head.seed,
    catalog: head.catalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  return WorldJournal.recover(genesis, {
    head: { ...genesis, ...p, writerEpoch: head.writerEpoch - 1 },
    batches,
    receipts,
  });
}

const issued = new WeakMap<
  SiteCompanionProjection,
  { readonly kit: SiteInstallation; current(): boolean }
>();

/** @param journal - The same cold Continue journal that will be displayed.
 * @param kit - Already resolved exact catalog. @param reader - Compiled optional companion authority.
 * @param signal - The outer viewport lifetime. @param options - Ordinary original Site inspection.
 * @returns One complete retained survey and separate owner roster, or no viewport.
 * A partial/bad roster does not fall back to displaying a bare Site. */
export async function openVerifiedCompanion(
  journal: WorldJournal,
  kit: SiteInstallation,
  reader: SiteCompanionReader,
  signal: AbortSignal,
  options: Parameters<SiteCompanionReader>[3],
) {
  const snap = journal.snapshot();
  const current = () =>
    !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
  if (snap.head.catalog !== kit.metadata.lock) return;
  const out = await reader(journal, kit, signal, options);
  if (!out || !out.current() || !current() || out.members.length > 64) return;
  const original = snap.view.asset(out.source),
    [site, other] = snap.view.byType(siteRoot, undefined, 2);
  if (site?.id !== out.source || site.status !== "live" || other) return;
  if (!original || original.frame !== siteFrame || original.recipe.catalog !== snap.head.catalog)
    return;
  const limit = out.nativePageLimit ?? 1;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 3) return;
  const pages = new Map<string, { readonly indexed: boolean; readonly owners: Set<DurableId> }>();
  let charge = 0;
  const all = new Set([out.source, ...out.site.plan.placed.map(({ id }) => "site:" + id)]);
  for (const m of out.members) {
    const { asset, cell, bytes } = m,
      old = snap.view.asset(asset.owner);
    const key = cell.join(":");
    const indexed = m.indexed !== undefined;
    const page = pages.get(key) ?? { indexed, owners: new Set<DurableId>() };
    charge += bytes;
    if (
      !old ||
      asset.frame !== original.frame ||
      asset.recipe.catalog !== original.recipe.catalog ||
      canonicalJson(old) !== canonicalJson(asset) ||
      asset.owner === out.source ||
      out.site.plan.placed.some(({ id }) => "site:" + id === asset.owner) ||
      snap.view.entity(asset.owner)?.status !== "live" ||
      !Number.isSafeInteger(bytes) ||
      bytes <= 0 ||
      !cell.every(Number.isSafeInteger) ||
      page.indexed !== indexed ||
      page.owners.has(asset.owner) ||
      page.owners.size >= (indexed ? 2 : limit) ||
      charge > 6 * 1024 * 1024
    )
      return;
    page.owners.add(asset.owner);
    pages.set(key, page);
    all.add(asset.owner);
  }
  const actual = snap.view.occupancy(original.frame, 100);
  if (
    canonicalJson([...actual.reservations].sort((a, b) => a.id.localeCompare(b.id))) !==
      canonicalJson([...(out.holds ?? [])].sort((a, b) => a.id.localeCompare(b.id))) ||
    actual.assets.length !== all.size ||
    actual.assets.some(({ owner }) => !all.has(owner))
  )
    return;
  const projection = Object.freeze({
    site: out.site,
    source: out.source,
    ...(out.holds && { holds: Object.freeze([...out.holds]) }),
    members: Object.freeze(
      out.members.map((m) => Object.freeze({ ...m, cell: Object.freeze([...m.cell] as Cell) })),
    ),
    current: () => current() && out.current(),
  });
  issued.set(projection, { kit, current: projection.current });
  return projection;
}

/** Checks realm-issued viewport provenance, not a claim copied from a save. */
export const companionCurrent = (projection: SiteCompanionProjection, kit?: SiteInstallation) => {
  const bound = issued.get(projection);
  return !!bound && (!kit || bound.kit === kit) && bound.current();
};
