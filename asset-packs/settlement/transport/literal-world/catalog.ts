import {
  author,
  canonicalJson,
  freezeData,
  parseDurableId,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type {
  DurableId,
  GenerationAuthority,
  GenerationDraft,
  GenerationIR,
} from "@scenurgy/contracts";
import type { WorldGenesis } from "@scenurgy/world";
import { installSiteProviders } from "../../specialists/site/installation";
import type { SiteInstallation, SiteProviderPack } from "../../specialists/site/installation";
import { siteContext, siteFrame } from "../../specialists/site/catalog";

const ns = "roadjoin";
const symbol = (name: string) => parseSymbol(ns + ":" + name, "");
const local = (name: string) => parseLocalId(name, "");
export const ids = freezeData({
  wedge: {
    type: symbol("Transition"),
    provider: symbol("build.transition"),
    role: local("transition"),
  },
  landing: { type: symbol("Landing"), provider: symbol("build.landing"), role: local("landing") },
  operation: symbol("connect"),
  clause: local("connection"),
});
export const frame = siteFrame;
const scope = freezeData({
  frame,
  min: [-64, -64, -64] as const,
  max: [64, 64, 64] as const,
});
const commit = freezeData({
  extent: "declaredRoles",
  evidence: "staticGeometry",
  allowPartial: false,
} as const);
export const literalRoadSitePack: SiteProviderPack = freezeData({
  namespace: ns,
  version: "1.0.0",
  recipes: [],
  externalStock: [ids.wedge, ids.landing].map(({ type, provider }) => ({
    provider,
    output: type,
    version: "supported-literal-v1",
  })),
  symbols: [
    ...["paving", "finish", "survey-stock"].map((name) => ({
      id: symbol(name),
      kind: "value" as const,
      label: name,
    })),
    ...[ids.wedge, ids.landing].flatMap(({ type, provider }) => [
      { id: type, kind: "type" as const, label: type },
      { id: provider, kind: "provider" as const, label: provider, outputs: [type] },
    ]),
    {
      id: ids.operation,
      kind: "operation",
      label: "Join an independently surveyed free road terminal",
      signature: {
        args: [{ kind: "text" }, { kind: "text" }, { kind: "number" }],
        result: { kind: "boolean" },
      },
    },
  ],
});

const installations = new WeakSet<SiteInstallation>();
/** @param packages - Other trusted compatible Site links. @returns One explicitly linked immutable
 * edition; this does not register a World writer or make a cell-stock provider. */
export async function installLiteralRoads(packages: readonly SiteProviderPack[]) {
  const kit = await installSiteProviders([...packages, literalRoadSitePack]);
  installations.add(kit);
  return kit;
}

/** @param kit - Original trusted installation, not a catalog copied from a saved recipe. */
export function literalPin(kit: SiteInstallation) {
  return installations.has(kit) ? kit.metadata.packPin(ns) : undefined;
}

/** An opaque host-nominated free aperture key, retained terrain owner and maximum authored grade.
 * Coordinates, pose, old pavement and soil are measured under the host's current read fence. */
export interface LiteralRoadSelection {
  readonly source: DurableId;
  readonly aperture: string;
  readonly gradePermille: number;
}

export interface LiteralRoadMembers {
  readonly wedge: DurableId;
  readonly landing: DurableId;
}

/** @param hash - Exact admitted intent. @returns Both new allocations before preparing any geometry. */
export function literalRoadMembers(hash: string): LiteralRoadMembers {
  return {
    wedge: parseDurableId(ns + ":" + hash + ":transition", ""),
    landing: parseDurableId(ns + ":" + hash + ":landing", ""),
  };
}

/** @param head - Original or active host writer address. @returns A separate fixed-frame authority. */
export function literalAuthority(head: WorldGenesis): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: siteContext,
    scope,
    allowPartial: false,
    allowLocalRules: false,
  };
}

/** @param head - Exact currently reviewed head. @param commandId - Normal command identity.
 * @param selection - Authority narrows this nomination independently.
 * @returns The canonical public request, not a grant or prepared asset. */
export function literalRoadDraft(
  head: WorldGenesis,
  commandId: DurableId,
  selection: LiteralRoadSelection,
): GenerationDraft {
  return literalDemandDraft(head, commandId, selection, ids);
}

type LiteralOperation = Pick<typeof ids, "clause" | "operation">;

/** Shares the exact wire/scope rules for one opt-in installed literal operation. */
export function literalDemandDraft(
  head: WorldGenesis,
  commandId: DurableId,
  selection: LiteralRoadSelection,
  vocabulary: LiteralOperation,
): GenerationDraft {
  return {
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    seed: head.seed,
    schemaVersion: 1,
    op: "World.Generate",
    commandId,
    expectedRevision: head.revision,
    context: siteContext,
    scope: { ...scope, unit: "m" },
    commit,
    entities: [],
    constraints: [
      author.require(
        vocabulary.clause,
        vocabulary.operation,
        selection.source,
        selection.aperture,
        selection.gradePermille,
      ),
    ],
  };
}

/** @param ir - Normal public admission. @returns Only one explicitly constrained operation.
 * Unconsumed independent user conditions cannot silently drop out of the layout proof. */
export function readLiteralSelection(
  ir: GenerationIR,
  vocabulary: LiteralOperation = ids,
): LiteralRoadSelection | undefined {
  const [row, extra] = ir.constraints;
  if (
    !row ||
    extra ||
    row.id !== vocabulary.clause ||
    row.strength !== "hard" ||
    row.inherited ||
    ir.expectedRevision === undefined ||
    ir.expectedRevision < 1 ||
    ir.seed !== ir.effectiveSeed ||
    ir.entities.length ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    canonicalJson(ir.context) !== canonicalJson(siteContext) ||
    canonicalJson(ir.scope) !== canonicalJson(scope) ||
    canonicalJson(ir.commit) !== canonicalJson(commit) ||
    row.expression.kind !== "call" ||
    row.expression.op !== vocabulary.operation
  )
    return;
  const [owner, key, grade] = row.expression.args;
  if (
    owner?.kind !== "literal" ||
    typeof owner.value !== "string" ||
    key?.kind !== "literal" ||
    typeof key.value !== "string" ||
    !key.value.trim() ||
    key.value.length > 96 ||
    grade?.kind !== "literal" ||
    typeof grade.value !== "number" ||
    !Number.isSafeInteger(grade.value) ||
    grade.value < 1 ||
    grade.value > 1000
  )
    return;
  return {
    source: parseDurableId(owner.value, "/connection/source"),
    aperture: key.value,
    gradePermille: grade.value,
  };
}
