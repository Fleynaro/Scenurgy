import { canonicalJson, type DurableId } from "@scenurgy/contracts";
import { type AssetBinding, type WorldJournal } from "@scenurgy/world";
import {
  siteFrame,
  type SiteInstallation,
  type restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { siteRoot, type Cell, type NativeGroundBuild } from "@scenurgy/settlement-pack";

export type RetainedSite = Awaited<ReturnType<typeof restoreSite>>;
export type SiteViewportReadback = Parameters<typeof restoreSite>[4];
export type SiteViewportCourse = Parameters<typeof restoreSite>[3];

/** Independent verified asset. The renderer will resolve the actual signed
 * native page and re-charge both forms under its own bound. */
export interface SiteCompanionMember {
  readonly asset: AssetBinding;
  readonly cell: Cell;
  readonly native: Readonly<{ near: NativeGroundBuild; far: NativeGroundBuild }>;
  readonly bytes: number;
}

export interface SiteCompanionProjection {
  readonly site: RetainedSite;
  readonly source: DurableId;
  readonly members: readonly SiteCompanionMember[];
  current(): boolean;
}
export type SiteCompanionReader = (
  journal: WorldJournal,
  kit: SiteInstallation,
  signal: AbortSignal,
  options: {
    readonly readback?: SiteViewportReadback;
    readonly course?: SiteViewportCourse;
  },
) => Promise<SiteCompanionProjection | undefined>;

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
  const pages = new Set<string>();
  const all = new Set([out.source, ...out.site.plan.placed.map(({ id }) => "site:" + id)]);
  for (const m of out.members) {
    const { asset, cell, bytes } = m,
      old = snap.view.asset(asset.owner);
    if (
      !old ||
      asset.frame !== original.frame ||
      asset.recipe.catalog !== original.recipe.catalog ||
      canonicalJson(old) !== canonicalJson(asset) ||
      all.has(asset.owner) ||
      snap.view.entity(asset.owner)?.status !== "live" ||
      !Number.isSafeInteger(bytes) ||
      bytes <= 0 ||
      !cell.every(Number.isSafeInteger) ||
      pages.has(cell.join(":"))
    )
      return;
    pages.add(cell.join(":"));
    all.add(asset.owner);
  }
  const actual = snap.view.occupancy(original.frame, 100);
  if (
    actual.reservations.length ||
    actual.assets.length !== all.size ||
    actual.assets.some(({ owner }) => !all.has(owner))
  )
    return;
  const projection = Object.freeze({
    site: out.site,
    source: out.source,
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
