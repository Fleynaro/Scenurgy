import { fieldUse, projectJourneyEnds, type JourneyEnds } from "./endpoints";
import { freezeData } from "@scenurgy/contracts";
import { siteRoot, siteStock, siteType, siteUses } from "@scenurgy/settlement-pack";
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
    extra = new Set<string>();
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
    ((row.provider ?? row.type).startsWith("site:") ? core : extra).add(entry);
  }
  for (const use of uses) {
    if (use.type === siteRoot) continue;
    const key = fieldUse(use.operation);
    activity[key] = use.operation.startsWith("site:use.")
      ? title(use.type)
      : label(use.operation, "operation");
    if (key.includes(":")) extra.add(key + "(" + choice(use.type) + ")");
  }
  // The discovery API serves the complete pinned catalog. One large installation must not
  // repeatedly send thousands of provider IDs to the language model on every sketch turn.
  let extension = "";
  for (const entry of extra) {
    if (extension.length + entry.length > 600) {
      extension += " …";
      break;
    }
    extension += " " + entry;
  }
  return freezeData({
    goals,
    forms,
    district,
    traverse,
    uses: activity,
    items: { ...goals, ...forms },
    stockGuide: [...core].join(" ") + extension,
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
  const base =
    !kit.reaches && !kit.promenades && !kit.strata
      ? described
      : freezeData({
          ...described,
          ...(kit.reaches && { decks: true as const }),
          ...(kit.strata && { strata: true as const }),
          ...(kit.promenades && {
            journeys: true as const,
            journeyEnds: projectJourneyEnds(kit, Object.keys(described.items)),
          }),
        });
  if (!kit.regional) return base;
  // Only installed dry suppliers with their own approach can take these
  // obligations. Keep qualified type names, independent of GUI captions.
  const types = new Set<string>();
  for (const row of kit.stock.rows) {
    if (row.water || row.groundJoint || !(row.entrance || row.useApproach)) continue;
    for (const type of [row.type, ...row.services])
      if (type !== siteRoot && kit.metadata.isSubtype(row.type, type)) types.add(type);
  }
  const streetTypes = Object.fromEntries(
    [...types]
      .sort()
      .map((type) => [
        type,
        kit.metadata.resolve(type, "type", { setting: "site:setting" }, "/sketch/streets").label,
      ]),
  );
  return freezeData({
    ...base,
    streetTypes,
    ...(kit.mixedFrontages && { mixedFrontages: true as const }),
    ...(kit.feeders && { feeders: true as const }),
  });
}
