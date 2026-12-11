import {
  author,
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
} from "@scenurgy/contracts";
import type { GenerationDraft, SymbolDefinition } from "@scenurgy/contracts";
import type { RelationRecord, WorldHead } from "@scenurgy/world";
import { hallShellProfile, hallStairProfile } from "@scenurgy/settlement-pack";
import { hallApronProfile } from "./apron";
import { hallRouteProfile } from "./route";
import { hallBufferEvidenceVersion } from "./witness";

const id = (s: string) => parseDurableId(s, "/hall");
export const hallIds = freezeData({
  hall: id("hall:building"),
  stair: id("hall:flight"),
  apron: id("hall:apron"),
  claim: id("hall:claim"),
  obligation: id("hall:footprint"),
} as const);
export const hallContext = freezeData({
  setting: "settlement:hallReference",
  continuity: id("hall:continuity"),
});
export const hallAnchor = freezeData({
  frame: id("hall:local"),
  westMm: 0,
  floorMm: 0,
  centerZmm: 0,
});
export const hallBounds = freezeData({
  frame: hallAnchor.frame,
  min: [-2, -1, -7.5],
  max: [16.5, 10, 7.5],
} as const);
export const hallFootprint = freezeData({ min: [-2, -7.5], max: [16.5, 7.5] } as const);
export const hallRoles = ["hall", "stair", "apron"] as const;
export type HallRole = (typeof hallRoles)[number];
export const hallDefinitions = freezeData({
  hall: { type: "settlement:Hall", design: "settlement:reference-hall-v1" },
  stair: { type: "settlement:StairFlight", design: "settlement:hall-flight-v1" },
  apron: { type: "settlement:EntryApron", design: "settlement:hall-apron-v1" },
} as const);
export const hallOps = freezeData({
  stairsWithin: "settlement:stairsWithin",
  entryFrom: "settlement:entryFrom",
  width: "settlement:routeWidthAtLeast",
  headroom: "settlement:routeHeadroomAtLeast",
} as const);
export const hallEdges: readonly RelationRecord[] = freezeData([
  { from: hallIds.stair, relation: hallOps.stairsWithin, to: hallIds.hall },
  { from: hallIds.hall, relation: hallOps.entryFrom, to: hallIds.apron },
]);
const entity = { kind: "entity" } as const;
const length = { kind: "number", dimension: "length" } as const;

/** Format trusted domain operation metadata used by both public admission and logical search.
 * @param name - Registered operation ID in the settlement manifest.
 * @param label - Stable descriptive caption, not a solver.
 * @param topology - Entity/edge shape if true; otherwise the second argument is a length in SI.
 * @returns A closed signature, with direct traversal only for actual durable relation edges. */
function operation(name: string, label: string, topology: boolean): SymbolDefinition {
  return {
    id: name,
    kind: "operation",
    label,
    signature: {
      args: [entity, topology ? entity : length],
      result: { kind: "boolean" },
      ...(topology ? { relation: { traversal: "direct" } } : {}),
    },
  };
}

/** Install a new immutable edition, leaving the single-storey river cottage catalog untouched. */
async function installHall() {
  const artifactDigest = await canonicalHash({
    version: "hall-compound/v1",
    bufferEvidence: hallBufferEvidenceVersion,
    anchor: hallAnchor,
    bounds: hallBounds,
    footprint: hallFootprint,
    offers: hallIds,
    shell: hallShellProfile,
    stair: hallStairProfile,
    apron: hallApronProfile,
    route: hallRouteProfile,
  });
  const symbols: SymbolDefinition[] = [
    { id: hallContext.setting, kind: "setting", label: "Two-storey settlement hall" },
    operation(hallOps.stairsWithin, "The flight connects the two floors of this hall", true),
    operation(hallOps.entryFrom, "The installed exterior apron meets the hall threshold", true),
    operation(hallOps.width, "Minimum certified corridor width along the hall route", false),
    operation(hallOps.headroom, "Minimum certified headroom along the hall route", false),
  ];
  for (const role of hallRoles) {
    const { type, design } = hallDefinitions[role];
    symbols.push(
      { id: type, kind: "type", label: role },
      {
        id: design,
        kind: "design",
        label: `Reference ${role}`,
        design: { type, edition: "v1", artifactDigest },
      },
    );
  }
  const manifest = {
    schemaVersion: 1,
    namespace: "settlement",
    version: "1.0.0",
    dependencies: [],
    symbols,
  };
  const digest = await canonicalHash(manifest),
    bytes = new TextEncoder().encode(canonicalJson(manifest));
  const metadata = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest }],
    { read: (pin) => Promise.resolve(pin.digest === digest ? bytes : undefined) },
  );
  return { catalog: metadata.lock, metadata, artifactDigest };
}
let retained: ReturnType<typeof installHall> | undefined;
export const installedHall = () => (retained ??= installHall());

/** Optional authored conditions in SI; raw clients can express equivalent quantities in mm. */
export interface HallDraftOptions {
  readonly minimumClearWidthM?: number;
  readonly minimumHeadroomM?: number;
}

/** @param head - Address of a World pinned to the hall catalog.
 * @param options - Hard width and headroom minima; omission uses the prescribed reference test dimensions.
 * @returns A normal typed World.Generate draft, not a new command grammar or bypass of publication. */
export function hallDraft(head: WorldHead, options: HallDraftOptions = {}): GenerationDraft {
  const hall = author.ref("hall");
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "hall:generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    context: hallContext,
    scope: { ...hallBounds, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: hallRoles.map((role) => ({ id: role, ...hallDefinitions[role], reuse: "new" })),
    constraints: [
      author.require("flight", hallOps.stairsWithin, author.ref("stair"), hall),
      author.require("entry", hallOps.entryFrom, hall, author.ref("apron")),
      author.require("width", hallOps.width, hall, {
        value: options.minimumClearWidthM ?? 0.7,
        unit: "m",
      }),
      author.require("headroom", hallOps.headroom, hall, {
        value: options.minimumHeadroomM ?? 1.8,
        unit: "m",
      }),
    ],
  };
}
