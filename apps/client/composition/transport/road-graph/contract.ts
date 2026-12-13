import {
  author,
  freezeData,
  parseDurableId,
  parseSymbol,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
  type LocalId,
  type Term,
} from "@scenurgy/contracts";
import {
  siteContext,
  siteFrame,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import { nativeCurve, type NativeCurveDemand } from "../curve-connector/contract";
import type { DeckEnd } from "../retained-portals/deck";
import { nativePortal } from "../retained-portals/contract";
import {
  overpassParameters,
  readOverpassParameters,
  type NativeOverpassDemand,
} from "../native-overpass-contract";

const namespace = "routegraph";
const sym = (name: string) => parseSymbol(namespace + ":" + name, "");
const entity = { kind: "entity" } as const,
  number = { kind: "number" } as const,
  text = { kind: "text" } as const;

/** Pure semantic graph contribution: the two physical providers keep their
 * independently pinned recipes. No executable object comes from request data. */
export const roadGraph = freezeData({
  namespace,
  elevated: sym("elevated"),
  curved: sym("curved"),
  evidence: sym("PublishedGraph"),
});
export const roadGraphPack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  symbols: [
    { id: roadGraph.evidence, kind: "type", label: "Verified native road composition" },
    {
      id: roadGraph.elevated,
      kind: "operation",
      label: "Provide a native through-deck and two free cuts",
      signature: {
        args: [entity, ...Array.from({ length: 11 }, () => number)],
        result: { kind: "boolean" },
      },
    },
    {
      id: roadGraph.curved,
      kind: "operation",
      label: "Connect through-decks with a bidirectional graded road",
      signature: {
        args: [entity, entity, entity, text, text, number, number, number, number],
        result: { kind: "boolean" },
      },
    },
  ],
  usage: {
    [roadGraph.elevated]:
      "Deck role and checked overpass profile: station X/Z, lower axis, widths, headrooms, reach, span, height and slab depth (mm).",
    [roadGraph.curved]:
      "Link role, two deck roles, each chosen cut (auto/positive/negative), maximum grade per thousand, minimum inner radius, required headroom and slab depth (mm). All roles publish atomically.",
  },
});

/** Finite identity of a graph demand, independent of preset and creation order. */
interface DeckRole {
  readonly kind: "elevated";
  readonly id: LocalId;
  readonly settings: NativeOverpassDemand;
}
type CutChoice = DeckEnd | "auto";
interface LinkRole {
  readonly kind: "curved";
  readonly id: LocalId;
  readonly from: LocalId;
  readonly into: LocalId;
  readonly outgoing: CutChoice;
  readonly incoming: CutChoice;
  readonly settings: Omit<NativeCurveDemand, "ends" | "bounds">;
}
export type RoadRole = DeckRole | LinkRole;
export interface RoadGraphRequest {
  readonly scope: NativeCurveDemand["bounds"];
  readonly roles: readonly RoadRole[];
}

/** @param fingerprint - Admitted joint command. @param role - Validated role ID.
 * @returns One scoped initial owner, not a substitute for a grant. */
export const graphRoleOwner = (fingerprint: string, role: LocalId) =>
  parseDurableId(roadGraph.namespace + ":" + fingerprint + ":" + role, "");

/** @param head - Original surveyed world. @param command - Fresh command ID.
 * @param graph - Capabilities and exact requested dependencies. @returns Director wire. */
export function roadGraphDraft(
  head: WorldHead,
  command: DurableId,
  graph: RoadGraphRequest,
): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: command,
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalog: head.catalog,
    expectedRevision: head.revision,
    context: siteContext,
    scope: { frame: siteFrame, unit: "m", ...graph.scope },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: graph.roles.map(({ id, kind }) => ({
      id,
      type: kind === "elevated" ? nativePortal.type : nativeCurve.type,
      reuse: "new",
    })),
    constraints: graph.roles.map((r) =>
      r.kind === "elevated"
        ? author.require(
            "want." + r.id,
            roadGraph.elevated,
            author.ref(r.id),
            ...overpassParameters(r.settings),
          )
        : author.require(
            "want." + r.id,
            roadGraph.curved,
            author.ref(r.id),
            author.ref(r.from),
            author.ref(r.into),
            r.outgoing,
            r.incoming,
            r.settings.gradePermille,
            r.settings.minInsideRadiusMm,
            r.settings.headroomMm,
            r.settings.depthMm,
          ),
    ),
  };
}

/** @param ir - Admitted ordinary IR. @returns Whether it requests this graph vocabulary. */
export const requestsRoadGraph = (ir: GenerationIR) =>
  ir.constraints.some(
    ({ expression: v }) =>
      v.kind === "call" && (v.op === roadGraph.elevated || v.op === roadGraph.curved),
  );

const role = (t: Term | undefined) => (t?.kind === "role" && !t.path.length ? t.ref : undefined);
const literal = (t: Term | undefined) => (t?.kind === "literal" ? t.value : undefined);
const choose = (t: Term | undefined) => {
  const v = literal(t);
  return v === "auto" || v === "positive" || v === "negative" ? v : undefined;
};
const metric = (t: Term | undefined, min: number, max: number, step = 1) => {
  const n = literal(t);
  return typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max && n % step === 0
    ? n
    : undefined;
};
export const roleBudget = 8;

/** @param ir - Independently admitted IR. @returns Complete bounded capability graph
 * or no supported projection. Unknown role types, external targets and an unrecognized
 * constraint cannot be erased from a hard-world request. */
export function readRoadGraph(ir: GenerationIR): RoadGraphRequest | undefined {
  if (
    ir.expectedRevision !== 1 ||
    ir.scope.frame !== siteFrame ||
    ir.entities.length > roleBudget ||
    ir.entities.length < 3 ||
    ir.constraints.length !== ir.entities.length ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length
  )
    return;
  const roles = new Map(ir.entities.map((r) => [r.id, r]));
  if (
    ir.entities.some(
      (r) => r.reuse !== "new" || r.design || r.worldRef || r.subject || r.id.length > 24,
    )
  )
    return;
  const found: RoadRole[] = [];
  const owned = new Set<LocalId>();
  for (const { id: label, strength, expression, inherited } of ir.constraints) {
    if (strength !== "hard" || inherited || expression.kind !== "call") return;
    const [target, ...args] = expression.args;
    const id = role(target);
    if (!id || label !== "want." + id || owned.has(id)) return;
    const declared = roles.get(id);
    if (!declared) return;
    owned.add(id);
    if (expression.op === roadGraph.elevated && declared.type === nativePortal.type) {
      const settings = readOverpassParameters(args.map(literal));
      if (!settings) return;
      found.push({ kind: "elevated", id, settings });
    } else if (expression.op === roadGraph.curved && declared.type === nativeCurve.type) {
      const [a, b, c, d, g, r, h, t] = args;
      const from = role(a),
        into = role(b),
        outgoing = choose(c),
        incoming = choose(d),
        gradePermille = metric(g, 1, 250),
        minInsideRadiusMm = metric(r, 1500, 45000, 125),
        headroomMm = metric(h, 1250, 5000, 125),
        depthMm = metric(t, 125, 1000, 125);
      if (
        !from ||
        !into ||
        from === into ||
        roles.get(from)?.type !== nativePortal.type ||
        roles.get(into)?.type !== nativePortal.type ||
        !outgoing ||
        !incoming ||
        !gradePermille ||
        !minInsideRadiusMm ||
        !headroomMm ||
        !depthMm
      )
        return;
      found.push({
        kind: "curved",
        id,
        from,
        into,
        outgoing,
        incoming,
        settings: {
          gradePermille,
          minInsideRadiusMm,
          headroomMm,
          depthMm,
        },
      });
    } else return;
  }
  if (!found.some((r) => r.kind === "curved")) return;
  return {
    scope: { min: ir.scope.min, max: ir.scope.max },
    roles: found.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  };
}
