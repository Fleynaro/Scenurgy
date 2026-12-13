import {
  author,
  freezeData,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
  type Vec3,
} from "@scenurgy/contracts";
import {
  siteContext,
  siteFrame,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import { nativePortal } from "../retained-portals/contract";
import type { SelectedStagedEnd } from "../retained-portals/custody";

const namespace = "routecurve";
const symbol = (label: string) => parseSymbol(namespace + ":" + label, "");
const metric = { kind: "number" } as const;
const text = { kind: "text" } as const;
const entity = { kind: "entity" } as const;
const local = (v: string) => parseLocalId(v, "");

/** Exact optional type and construction stock, not the entire Routes gallery. */
export const nativeCurve = freezeData({
  namespace,
  operation: symbol("join"),
  role: local("connector"),
  first: local("from-deck"),
  second: local("into-deck"),
  type: symbol("Connector"),
  provider: symbol("build.retaining-arc"),
  material: symbol("infrastructure"),
  finish: symbol("finish"),
  static: symbol("immobile"),
});

/** Inputs are declared high-level existing mouths plus physical bounds. The
 * engine, not the director payload, derives the route geometry. */
export interface NativeCurveDemand {
  readonly ends: readonly [SelectedStagedEnd, SelectedStagedEnd];
  readonly gradePermille: number;
  readonly minInsideRadiusMm: number;
  readonly headroomMm: number;
  readonly depthMm: number;
  /** Exact permitted region in Site frame, metres. */
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
}

export const nativeCurvePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    {
      provider: nativeCurve.provider,
      output: nativeCurve.type,
      version: "two-retained-mated-arc/1",
    },
  ],
  symbols: [
    {
      id: nativeCurve.type,
      kind: "type",
      label: "Supported Routes arc between two existing mouths",
    },
    {
      id: nativeCurve.provider,
      kind: "provider",
      label: "Native swept supported road",
      outputs: [nativeCurve.type],
    },
    {
      id: nativeCurve.operation,
      kind: "operation",
      label: "Join two independently retained road cuts",
      signature: {
        args: [entity, text, text, entity, text, text, metric, metric, metric, metric],
        result: { kind: "boolean" },
      },
    },
    ...[nativeCurve.finish, nativeCurve.material, nativeCurve.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [nativeCurve.operation]:
      "Reviewed opt-in. Two exact existing deck roles (end key negative/positive and original recipe digest each), maximum grade per thousand, minimum inside radius, headroom, and slab depth (mm). Scope must contain the complete supported swept arc and its headroom. No old road may be updated.",
  },
});

/** @param head - Source head before this append. @param command - Fresh durable command.
 * @param demand - Independent required bounds and two existing-only identities.
 * @returns Portable typed World.Generate draft. */
export function connectNativeCurveDraft(
  head: WorldHead,
  command: DurableId,
  demand: NativeCurveDemand,
): GenerationDraft {
  const [first, second] = demand.ends;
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
    scope: { frame: siteFrame, unit: "m", min: demand.bounds.min, max: demand.bounds.max },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: nativeCurve.role, type: nativeCurve.type, reuse: "new" },
      {
        id: nativeCurve.first,
        type: nativePortal.type,
        reuse: "existing-only",
        worldRef: first.owner,
      },
      {
        id: nativeCurve.second,
        type: nativePortal.type,
        reuse: "existing-only",
        worldRef: second.owner,
      },
    ],
    constraints: [
      author.require(
        "determine-arc",
        nativeCurve.operation,
        author.ref(nativeCurve.first),
        first.end,
        first.recipe,
        author.ref(nativeCurve.second),
        second.end,
        second.recipe,
        demand.gradePermille,
        demand.minInsideRadiusMm,
        demand.headroomMm,
        demand.depthMm,
      ),
    ],
  };
}

/** @param ir - Admitted command. @returns Whether this pinned version owns its operation. */
export const requestsNativeCurve = (ir: GenerationIR) =>
  ir.constraints.some(
    ({ expression }) => expression.kind === "call" && expression.op === nativeCurve.operation,
  );

/** @param n - Unknown physical operand. @param lo - Inclusive minimum.
 * @param hi - Inclusive maximum. @param step - Exact authored metric quantum.
 * @returns A bounded scalar, with no truncation or fallback. */
function number(n: unknown, lo: number, hi: number, step = 1): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= lo && n <= hi && n % step === 0;
}

/** @param value - Unknown durable JSON extension. @returns A inspectable plain value object. */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** @param value - Each corner of the authoritative metric scope. @returns Fixed bounded XYZ tuple. */
function corner(value: unknown): Vec3 | undefined {
  if (!Array.isArray(value) || value.length !== 3) return;
  const points: readonly unknown[] = value;
  const [x, y, z] = points;
  if ([x, y, z].every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 64))
    return [Number(x), Number(y), Number(z)];
  return undefined;
}

/** @param input - Authored or retained data. @returns Strict bounded request with exact old IDs.
 * Canonical re-admission independently rejects extras on ready/verify/cold paths. */
export function decodeNativeCurve(input: unknown): NativeCurveDemand | undefined {
  if (
    !record(input) ||
    !record(input.bounds) ||
    !Array.isArray(input.ends) ||
    input.ends.length !== 2
  )
    return;
  const min = corner(input.bounds.min),
    max = corner(input.bounds.max);
  if (!min || !max || !([0, 1, 2] as const).every((i) => min[i] < max[i])) return;
  const { gradePermille, minInsideRadiusMm, headroomMm, depthMm } = input;
  if (
    !number(gradePermille, 1, 250) ||
    !number(minInsideRadiusMm, 1500, 45000, 125) ||
    !number(headroomMm, 1250, 5000, 125) ||
    !number(depthMm, 125, 1000, 125)
  )
    return;
  const end = (row: unknown): SelectedStagedEnd | undefined => {
    if (
      !record(row) ||
      typeof row.owner !== "string" ||
      (row.end !== "negative" && row.end !== "positive") ||
      typeof row.recipe !== "string" ||
      !/^[0-9a-f]{64}$/u.test(row.recipe)
    )
      return;
    try {
      return { owner: parseDurableId(row.owner, ""), end: row.end, recipe: row.recipe };
    } catch {
      return undefined;
    }
  };
  const a = end(input.ends[0]),
    b = end(input.ends[1]);
  if (!a || !b || a.owner === b.owner) return;
  return {
    ends: [a, b],
    gradePermille,
    minInsideRadiusMm,
    headroomMm,
    depthMm,
    bounds: { min, max },
  };
}

/** @param ir - Normalized typed admission. @returns Existing owner selectors and exact hard profile. */
export function readNativeCurve(ir: GenerationIR) {
  const requirement = ir.constraints[0];
  const first = ir.entities.find(({ id }) => id === nativeCurve.first);
  const second = ir.entities.find(({ id }) => id === nativeCurve.second);
  const output = ir.entities.find(({ id }) => id === nativeCurve.role);
  if (
    ir.expectedRevision !== 3 ||
    ir.entities.length !== 3 ||
    ir.constraints.length !== 1 ||
    ir.scope.frame !== siteFrame ||
    first?.reuse !== "existing-only" ||
    second?.reuse !== "existing-only" ||
    first.type !== nativePortal.type ||
    second.type !== nativePortal.type ||
    output?.reuse !== "new" ||
    output.type !== nativeCurve.type ||
    !requirement ||
    requirement.strength !== "hard" ||
    requirement.expression.kind !== "call" ||
    requirement.expression.op !== nativeCurve.operation ||
    requirement.expression.args.length !== 10
  )
    return;
  const [from, endA, recipeA, into, endB, recipeB, grade, radius, headroom, depth] =
    requirement.expression.args;
  if (
    from?.kind !== "role" ||
    from.ref !== nativeCurve.first ||
    into?.kind !== "role" ||
    into.ref !== nativeCurve.second
  )
    return;
  const literal = (term: typeof endA) => (term?.kind === "literal" ? term.value : undefined);
  return decodeNativeCurve({
    ends: [
      { owner: first.worldRef, end: literal(endA), recipe: literal(recipeA) },
      { owner: second.worldRef, end: literal(endB), recipe: literal(recipeB) },
    ],
    gradePermille: literal(grade),
    minInsideRadiusMm: literal(radius),
    headroomMm: literal(headroom),
    depthMm: literal(depth),
    bounds: { min: ir.scope.min, max: ir.scope.max },
  });
}

/** @param hash - Canonical admitted request hash. @returns The sole new connector owner. */
export const nativeCurveOwner = (hash: string) => parseDurableId(namespace + ":" + hash, "");
