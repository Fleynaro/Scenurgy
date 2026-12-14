import { fieldUse, projectJourneyEnds, type JourneyEnds } from "./endpoints";
import { freezeData } from "@scenurgy/contracts";
import { suppliesDryFrontage } from "@scenurgy/settlement-pack/frontier";
import { siteRoot, siteStock, siteType, siteUses } from "@scenurgy/settlement-pack";
import { supportsSiteOrientation } from "@scenurgy/settlement-pack/specialists/site/orientation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";

interface Offer {
  readonly provider?: string;
  readonly type: string;
  readonly services: readonly string[];
  readonly parcel?: {
    readonly widthM: number;
    readonly depthM: number;
    readonly minFloors?: number;
  };
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly maxFloors: number;
}
interface Use {
  readonly operation: string;
  readonly type: string;
}
export interface SketchVocabulary {
  readonly forms: Readonly<Record<string, string>>;
  readonly goals: Readonly<Record<string, string>>;
  readonly uses: Readonly<Record<string, string>>;
  readonly items: Readonly<Record<string, string>>;
  readonly stockGuide: string;
  /** Qualified types with an installed dry physical street facing. Absent on historical locks. */
  readonly streetTypes?: Readonly<Record<string, string>>;
  /** An independently linked zoning edition permits one exact box for distinct uses. */
  readonly mixedFrontages?: true;
  /** Shared sparse owner-directory ceiling on an installed street edition. */
  readonly blockPremises?: number;
  /** Raw numeric collector widths round-trip only under the matching installation. */
  readonly streetLanes?: true;
  readonly streetJunctions?: true;
  /** Opt-in lateral earthwork sharing per role. */
  readonly sharedGrades?: true;
  readonly pageSeams?: true;
  /** Home-page door custody across a single side seam. */ readonly sideSeams?: true;
  /** Explicit opt-in block subdivision. */ readonly urbanPairs?: true;
  /** Author a simple cadastral ring inside a signed grant. */ readonly urbanRims?: true;
  /** Explicit alignment on an existing public approach. */ readonly publicLeads?: true;
  /** Prefer a balanced distribution of entrances across the measured walk. */ readonly urbanContinuity?: true;
  /** Allow a hard occupied fraction for each full promenade side. */ readonly urbanWallShare?: true;
  /** Admit exact signed endpoint bearings. */ readonly urbanBearing?: true;
  /** Mutually authorized public transverse. */ readonly urbanLink?: true;
  /** Hard metre limit on uncovered tangent intervals. */ readonly urbanGap?: true;
  /** Allow measurable widths on both sides of a signed walk. */ readonly urbanWalks?: true;
  /** Require a line of native, tangent-aligned doors. */ readonly urbanAxes?: true;
  /** The installed implementation, not a namesake namespace, can route a missing dry street. */
  readonly feeders?: true;
  /** Only an explicitly installed regional survey edition can accept these predicates. */
  readonly district: boolean;
  /** The stronger opposite-bank route relation is optional and separately pinned. */
  readonly traverse: boolean;
  /** Gates come from the exact installed programs, not a caller-supplied operation name. */
  readonly decks?: true;
  /** Only the genesis reader with live region-default authority. */
  readonly strata?: true;
  readonly journeys?: true;
  /** Whether the current catalog can admit an exact cardinal object front. */
  readonly facing?: true;
  readonly journeyEnds?: JourneyEnds;
}
// Established English display names that differ from the built-in catalog spelling.
// Extensions own their display labels. Their serialized choices keep qualified identities.
const captions: Readonly<Record<string, string>> = {
  gather: "Gathering",
  sleep: "Sleeping",
  light: "Lighting",
  waterSource: "Drinking water",
  explore: "Exploration",
  moor: "Mooring",
  pad: "Platform",
};
/** @param type - Qualified catalog identity. @returns The stable original sketch spelling
 * for built-in types, or the complete symbol for a separately installed package. */
function choice(type: string) {
  const name = type.slice(5);
  return type.startsWith("site:") ? name.slice(0, 1).toLowerCase() + name.slice(1) : type;
}
interface StockHintGroup {
  /** Qualified abstract role choices before concrete variants and predicate detail. */
  readonly goals: Set<string>;
  readonly details: Set<string>;
}
const extensionLimit = 600;

/** @param id - Admitted type or provider symbol. @returns Its package namespace. */
function namespace(id: string) {
  return id.slice(0, id.indexOf(":"));
}

/** @param groups - Actual linked stock, not example scenes or chosen favourite packs.
 * @returns A deterministic bounded sample for one text prompt. Visit every
 * namespace before sending a second example from the first. Prefer short
 * functional roles to concrete IDs with parcel dimensions when covering a pack;
 * once coverage is established, use remaining space for the other valid choices.
 * The structured editor and catalog retain every authorized choice. */
function compactStockGuide(groups: ReadonlyMap<string, StockHintGroup>) {
  const shortFirst = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
  const queues = [...groups.keys()].sort().map((key) => {
    const group = groups.get(key);
    return group
      ? [...[...group.goals].sort(shortFirst), ...[...group.details].sort(shortFirst)]
      : [];
  });
  const announced = new Set<string>();
  let summary = "",
    skipped = false;
  // Reserve the trailing marker in the same character cap; it must not spill
  // when a newly installed pack provides long, qualified capability names.
  const marker = " …";
  for (let i = 0, rounds = Math.max(0, ...queues.map((q) => q.length)); i < rounds; i++)
    for (const group of queues) {
      const row = group[i];
      if (!row || announced.has(row)) continue;
      if (summary.length + 1 + row.length + marker.length > extensionLimit) skipped = true;
      else {
        summary += " " + row;
        announced.add(row);
      }
    }
  return summary + (skipped ? marker : "");
}

/** @param rows - Linked concrete offers. @param uses - Admitted unary activity operations.
 * @param traverse - Whether a route can demand a particular named crossing.
 * @param district - Whether this edition admits the regional survey namespace.
 * @param label - Human-readable catalog label in the selected setting. The menu deduplicates
 * implementations of the same type. The compact guide exposes differing physical envelopes. */
function describe(
  rows: readonly Offer[],
  uses: readonly Use[],
  label: (id: string, kind: "type" | "operation") => string,
  district = false,
  traverse = false,
): SketchVocabulary {
  const goals: Record<string, string> = {},
    forms: Record<string, string> = {},
    activity: Record<string, string> = {};
  const core = new Set<string>(),
    extra = new Map<string, StockHintGroup>();
  const group = (key: string) => {
    const bound = extra.get(key);
    if (bound) return bound;
    const created: StockHintGroup = { goals: new Set(), details: new Set() };
    extra.set(key, created);
    return created;
  };
  const title = (type: string) => {
    const text = label(type, "type");
    return type.startsWith("site:")
      ? (captions[choice(type)] ?? text.slice(0, 1).toUpperCase() + text.slice(1))
      : text;
  };
  for (const row of rows) {
    const key = choice(row.type);
    forms[key] = title(row.type);
    for (const type of row.services) if (type !== siteRoot) goals[choice(type)] = title(type);
    const footprint = row.parcel
      ? [row.parcel.widthM, row.parcel.depthM].join("x") + "m"
      : row.width !== 1 || row.depth !== 1
        ? [row.width, row.depth].join("x")
        : "";
    const floors = row.maxFloors > 1 ? "," + [row.floors, row.maxFloors].join("/") : "";
    const entry =
      key +
      (footprint || floors ? "[" + footprint + floors + "]" : "") +
      (row.services.length ? "=" + row.services.map(choice).join("+") : "");
    const pack = namespace(row.provider ?? row.type);
    if (pack === "site") core.add(entry);
    else {
      const stock = group(pack);
      for (const type of row.services) {
        // Service names supplied by the same pack tell the author more than a
        // particular implementation. A foreign service is already represented
        // in its own catalog, and the detailed offer still shows the relation.
        if (type !== row.type && namespace(type) === pack) stock.goals.add(choice(type));
      }
      stock.details.add(entry);
    }
  }
  for (const use of uses) {
    if (use.type === siteRoot) continue;
    const key = fieldUse(use.operation);
    activity[key] = use.operation.startsWith("site:use.")
      ? title(use.type)
      : label(use.operation, "operation");
    if (key.includes(":")) group(namespace(key)).details.add(key + "(" + choice(use.type) + ")");
  }
  return freezeData({
    goals,
    forms,
    district,
    traverse,
    uses: activity,
    items: { ...goals, ...forms },
    stockGuide: [...core].join(" ") + compactStockGuide(extra),
  });
}
/** Standard data-only vocabulary for standalone tools pinned to the original installation. */
export const standardVocabulary = describe(
  siteStock.map((row) => ({
    ...row,
    type: siteType(row.form),
    services: row.services.map(siteType),
  })),
  siteUses,
  choice,
);
/** @param kit - Same digest-checked installation used for admission, construction and replay.
 * @returns UI field choices tied to that installation, with no executable provider data. */
export function sketchVocabulary(kit: SiteInstallation): SketchVocabulary {
  const described = describe(
    kit.stock.rows,
    kit.stock.policy.uses,
    (id, kind) =>
      kit.metadata.resolve(id, kind, { setting: "site:setting" }, "/sketch/choice").label,
    !!kit.metadata.packPin("district"),
    !!kit.metadata.packPin("district") && !!kit.metadata.packPin("traverse"),
  );
  const facing = supportsSiteOrientation(kit.metadata);
  const base =
    !kit.reaches && !kit.promenades && !kit.strata && !facing
      ? described
      : freezeData({
          ...described,
          ...(facing && { facing: true as const }),
          ...(kit.reaches && { decks: true as const }),
          ...(kit.strata && { strata: true as const }),
          ...(kit.promenades && {
            journeys: true as const,
            journeyEnds: projectJourneyEnds(kit, Object.keys(described.items)),
          }),
        });
  if (!kit.regional) return base;
  // A documented use need not repeat all its ancestors. Traverse the
  // union of linked dry outputs once, and expose only eligible endpoints.
  // Do not list an unrelated catalog declaration or an inactive parent.
  const roots = kit.stock.rows
    .filter((row) => suppliesDryFrontage(kit.metadata, row.type, row))
    .map(({ type }) => type);
  const streetTypes = Object.fromEntries(
    kit.metadata
      .activeTypeLineage(roots, { setting: "site:setting" })
      .filter(({ id }) => id !== siteRoot)
      .map(({ id, label }) => [id, label]),
  );
  return freezeData({
    ...base,
    streetTypes,
    ...(kit.mixedFrontages && { mixedFrontages: true as const }),
    ...(kit.blockPremises && { blockPremises: kit.blockPremises }),
    ...(kit.streetLanes && { streetLanes: true as const }),
    ...(kit.streetJunctions && { streetJunctions: true as const }),
    ...(kit.sharedGrades && { sharedGrades: true as const }),
    ...(kit.sideSeams && { sideSeams: true as const }),
    ...(kit.pageSeams && { pageSeams: true as const }),
    ...(kit.urbanPairs && { urbanPairs: true as const }),
    ...(kit.publicLeads && { publicLeads: true as const }),
    ...(kit.urbanContinuity && { urbanContinuity: true as const }),
    ...(kit.urbanWallShare && { urbanWallShare: true as const }),
    ...(kit.urbanBearing && { urbanBearing: true as const }),
    ...(kit.urbanLink && { urbanLink: true as const }),
    ...(kit.urbanGap && { urbanGap: true as const }),
    ...(kit.urbanWalks && { urbanWalks: true as const }),
    ...(kit.urbanAxes && { urbanAxes: true as const }),
    ...(kit.urbanRims && { urbanRims: true as const }),
    ...(kit.feeders && { feeders: true as const }),
  });
}
