import {
  author,
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
} from "@scenurgy/contracts";
import type { GenerationDraft, SymbolDefinition } from "@scenurgy/contracts";
import { riverReachVersion } from "@scenurgy/nature-pack";
import { parcelApproachVersion, parcelSiteVersion } from "@scenurgy/settlement-pack";
import type { WorldHead, RelationRecord } from "@scenurgy/world";
import { referenceBounds, siteGroundProfile } from "./river-site-ground";

const id = (value: string) => parseDurableId(value, "/site");
export const riverSiteContext = freezeData({
  setting: "nature:riverTerrace",
  continuity: id("site:continuity"),
});
export const siteRole = freezeData({
  land: { type: "nature:Terrain", design: "nature:terrace-v1" },
  river: { type: "nature:River", design: "nature:passive-reach-v1" },
  plot: { type: "settlement:Plot", design: "settlement:bench-plot-v1" },
  road: { type: "settlement:GroundApproach", design: "settlement:frontage-path-v1" },
} as const);
export type SiteRole = keyof typeof siteRole;
export const riverSiteOps = freezeData({
  channel: "nature:channelOn",
  relief: "nature:reliefAtLeast",
  setback: "settlement:setbackAtLeast",
  approach: "settlement:approaches",
  clear: "settlement:clearOf",
} as const);

/** These are reusable installed offers under this narrow authority, never IDs supplied by the
 * director. Both plots are candidates until joint search selects one; the unused plot and its
 * corresponding path must not become real entities or silently occupy any space. */
export const riverSiteOffers = freezeData({
  land: id("site:land"),
  river: id("site:river"),
  claim: id("site:plot-claim"),
  obligation: id("site:dry-site"),
  pairs: [
    { key: "a", plot: id("site:plot-a"), road: id("site:road-a"), westMm: 36000 },
    { key: "b", plot: id("site:plot-b"), road: id("site:road-b"), westMm: 48000 },
  ],
  widthMm: 8000,
  southMm: 24000,
  northMm: 40000,
  entryZmm: 32000,
  entryHalfWidthMm: 1000,
  startXmm: 32000,
  roadHalfWidthMm: 750,
  maxGradePermille: 0,
  requiredDepthMm: 1000,
} as const);
export type SitePair = (typeof riverSiteOffers.pairs)[number];

/** The three edges are ordinary durable facts and remain queryable without CPU/GPU geometry. */
export function siteRelations(pair: SitePair): readonly RelationRecord[] {
  return [
    { from: riverSiteOffers.river, relation: riverSiteOps.channel, to: riverSiteOffers.land },
    { from: pair.plot, relation: riverSiteOps.clear, to: riverSiteOffers.river },
    { from: pair.road, relation: riverSiteOps.approach, to: pair.plot },
  ];
}
const entity = { kind: "entity" } as const,
  length = { kind: "number", dimension: "length" } as const;
function operation(
  op: string,
  label: string,
  args: readonly (typeof entity | typeof length)[],
  relation = false,
): SymbolDefinition {
  return {
    id: op,
    kind: "operation",
    label,
    signature: {
      args,
      result: { kind: "boolean" },
      ...(relation ? { relation: { traversal: "direct" } } : {}),
    },
  };
}
/** Install an isolated catalog: no silent update of terrain-only saves or the broader release vocabulary.
 * Pin both parameterization and algorithm editions; mutable World evidence/seed are kept separate. */
async function install() {
  const artifactDigest = await canonicalHash({
    version: "river-site-compose/v1",
    ground: siteGroundProfile,
    reach: riverReachVersion,
    parcel: parcelSiteVersion,
    approach: parcelApproachVersion,
    offers: riverSiteOffers,
  });
  const symbols: SymbolDefinition[] = [
    { id: riverSiteContext.setting, kind: "setting", label: "Surveyed river terrace" },
    operation(
      riverSiteOps.channel,
      "Passive reach has a measured bed and two banks on this terrain",
      [entity, entity],
      true,
    ),
    operation(riverSiteOps.relief, "Minimum reference terrain relief", [entity, length]),
    operation(riverSiteOps.setback, "Minimum planar distance from plot footprint to wetted reach", [
      entity,
      entity,
      length,
    ]),
    operation(
      riverSiteOps.approach,
      "Dry surveyed approach meets the full plot entrance",
      [entity, entity],
      true,
    ),
    operation(
      riverSiteOps.clear,
      "Plot is disjoint from the closed wet footprint",
      [entity, entity],
      true,
    ),
  ];
  for (const [key, definition] of Object.entries(siteRole)) {
    symbols.push(
      { id: definition.type, kind: "type", label: key },
      {
        id: definition.design,
        kind: "design",
        label: `Surveyed terrace ${key}`,
        design: { type: definition.type, edition: "v1", artifactDigest },
      },
    );
  }
  const manifests = await Promise.all(
    ["nature", "settlement"].map(async (namespace) => {
      const manifest = {
        schemaVersion: 1,
        namespace,
        version: "1.0.0",
        dependencies: [],
        symbols: symbols.filter((s) => s.id.startsWith(namespace + ":")),
      };
      const digest = await canonicalHash(manifest);
      return {
        pin: { namespace, version: manifest.version, digest },
        bytes: new TextEncoder().encode(canonicalJson(manifest)),
      };
    }),
  );
  const metadata = await loadCatalog(
    manifests.map((m) => m.pin),
    {
      read: (pin) => Promise.resolve(manifests.find((m) => m.pin.digest === pin.digest)?.bytes),
    },
  );
  return { catalog: metadata.lock, metadata, artifactDigest };
}
let retained: ReturnType<typeof install> | undefined;
/** The sole immutable metadata cache. No mutable mesh, seed, command or provisional site is retained. */
export const installedRiverSite = () => (retained ??= install());

/** Authoring convenience only: callers may rename roles and constraints or submit equivalent JSON.
 * This finite edition supports the four related roles below, not arbitrary language or a whole town. */
export function riverSiteDraft(head: WorldHead, minimumSetbackM = 8): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "site:generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    context: riverSiteContext,
    scope: { ...referenceBounds, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: Object.entries(siteRole).map(([key, role]) => ({
      id: key,
      type: role.type,
      design: role.design,
      reuse: "new",
    })),
    constraints: [
      author.require("banks", riverSiteOps.channel, author.ref("river"), author.ref("land")),
      author.require("relief", riverSiteOps.relief, author.ref("land"), { value: 1, unit: "m" }),
      author.require("clearance", riverSiteOps.setback, author.ref("plot"), author.ref("river"), {
        value: minimumSetbackM,
        unit: "m",
      }),
      author.require("entry", riverSiteOps.approach, author.ref("road"), author.ref("plot")),
    ],
  };
}
