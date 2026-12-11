import {
  author,
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
} from "@scenurgy/contracts";
import type { GenerationDraft, SymbolDefinition } from "@scenurgy/contracts";
import { crossingDeckProfile } from "@scenurgy/settlement-pack";
import type { RelationRecord, WorldHead } from "@scenurgy/world";
import { referenceBounds, siteGroundProfile } from "@scenurgy/settlement-pack/reference-terrace";
import { crossingSiteProfile } from "./site";
import { crossingRouteProfile } from "./route";

const id = (name: string) => parseDurableId(name, "/crossing");
export const crossingIds = freezeData({
  land: id("crossing:terrain"),
  river: id("crossing:river"),
  west: id("crossing:street-w"),
  east: id("crossing:street-e"),
  bridge: id("crossing:bridge"),
  claim: id("crossing:corridor"),
  obligation: id("crossing:passage"),
});
export const crossingContext = freezeData({
  setting: "settlement:joinedCrossing",
  continuity: id("crossing:continuity"),
});
export const crossingRoles = ["land", "river", "west", "bridge", "east"] as const;
export type CrossingRole = (typeof crossingRoles)[number];
const street = { type: "settlement:Street", design: "settlement:flat-crossing-street-v1" } as const;
export const crossingDefinitions = freezeData({
  land: { type: "nature:Terrain", design: "nature:crossing-terrace-v1" },
  river: { type: "nature:River", design: "nature:crossing-reach-v1" },
  bridge: { type: "settlement:Bridge", design: "settlement:straight-bank-bridge-v1" },
  west: street,
  east: street,
} as const);
export const crossingOps = freezeData({
  channel: "nature:channelOn",
  spans: "settlement:spansWater",
  joins: "settlement:joinedPath",
  width: "settlement:crossingWidthAtLeast",
  headroom: "settlement:crossingHeadroomAtLeast",
} as const);
export const crossingScope = referenceBounds;
export const crossingClaimBounds = freezeData({ min: [0, 28], max: [40, 36] } as const);
export const crossingEdges: readonly RelationRecord[] = freezeData([
  { from: crossingIds.river, relation: crossingOps.channel, to: crossingIds.land },
  { from: crossingIds.bridge, relation: crossingOps.spans, to: crossingIds.river },
  { from: crossingIds.west, relation: crossingOps.joins, to: crossingIds.bridge },
  { from: crossingIds.bridge, relation: crossingOps.joins, to: crossingIds.east },
]);

const entity = { kind: "entity" } as const,
  length = { kind: "number", dimension: "length" } as const;
const operation = (name: string, label: string, relation: boolean): SymbolDefinition => ({
  id: name,
  kind: "operation",
  label,
  signature: {
    args: [entity, relation ? entity : length],
    result: { kind: "boolean" },
    ...(relation ? { relation: { traversal: "direct" } } : {}),
  },
});

/** Install a new content address; neither of the reference household catalogs is rewritten. */
async function install() {
  const artifactDigest = await canonicalHash({
    version: "joined-crossing/v1",
    scope: crossingScope,
    reservation: crossingClaimBounds,
    ground: siteGroundProfile,
    site: crossingSiteProfile,
    deck: crossingDeckProfile,
    route: crossingRouteProfile,
    offers: crossingIds,
  });
  const definitions = [
    crossingDefinitions.land,
    crossingDefinitions.river,
    street,
    crossingDefinitions.bridge,
  ];
  const symbols: SymbolDefinition[] = [
    { id: crossingContext.setting, kind: "setting", label: "Two-bank connected crossing" },
    operation(crossingOps.channel, "River is cut on the declared terrain", true),
    operation(crossingOps.spans, "Bridge deck is above this measured wetted reach", true),
    operation(crossingOps.joins, "Ordered travel surfaces have a proved common boundary", true),
    operation(crossingOps.width, "Certified crossing width lower bound", false),
    operation(crossingOps.headroom, "Certified crossing headroom lower bound", false),
  ];
  for (const { type, design } of definitions) {
    symbols.push(
      { id: type, kind: "type", label: type },
      {
        id: design,
        kind: "design",
        label: design,
        design: { type, edition: "v1", artifactDigest },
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
      return {
        pin: { namespace, version: manifest.version, digest: await canonicalHash(manifest) },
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
export const installedCrossing = () => (retained ??= install());

export interface CrossingDraftOptions {
  readonly minimumClearWidthM?: number;
  readonly minimumHeadroomM?: number;
}

/** @param head - World address pinned to the installed crossing recipe set.
 * @param options - Explicit minimum route clearances. They do not enlarge the installed geometry.
 * @returns An ordinary typed request over two interchangeable street roles and a directed route. */
export function crossingDraft(
  head: WorldHead,
  options: CrossingDraftOptions = {},
): GenerationDraft {
  const b = author.ref("bridge"),
    r = author.ref("river");
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "crossing:generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    context: crossingContext,
    scope: { ...crossingScope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: crossingRoles.map((k) => ({ id: k, ...crossingDefinitions[k], reuse: "new" })),
    constraints: [
      author.require("river-ground", crossingOps.channel, r, author.ref("land")),
      author.require("bridge-span", crossingOps.spans, b, r),
      author.require("west-join", crossingOps.joins, author.ref("west"), b),
      author.require("east-join", crossingOps.joins, b, author.ref("east")),
      author.require("route-width", crossingOps.width, b, {
        value: options.minimumClearWidthM ?? 0.7,
        unit: "m",
      }),
      author.require("route-headroom", crossingOps.headroom, b, {
        value: options.minimumHeadroomM ?? 1.8,
        unit: "m",
      }),
    ],
  };
}
