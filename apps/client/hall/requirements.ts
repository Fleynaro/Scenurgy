import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationIR, LocalId, Term } from "@scenurgy/contracts";
import { known, unknown } from "@scenurgy/solver";
import type { EvidenceValue, OperationEvaluator } from "@scenurgy/solver";
import { hallBounds, hallDefinitions, hallIds, hallOps, hallRoles } from "./design";
import type { HallRole } from "./design";

/** Closed fragment recognized after normal public IR admission. Role IDs are the caller's, not
 * hardcoded local names. All measured lengths are normalized metres. */
export interface HallRequirements {
  readonly roles: Readonly<Record<HallRole, LocalId>>;
  readonly clearWidthM: number;
  readonly headroomM: number;
}
const role = (t: Term | undefined, id: LocalId) =>
  t?.kind === "role" && t.ref === id && t.path.length === 0;
const metres = (t: Term | undefined) =>
  t?.kind === "quantity" && t.value.unit === "m" && t.value.value >= 0 ? t.value.value : undefined;

/** Recognize the installed finite topology, not every legal semantic program.
 * @param ir - Already validated, normalized generation request.
 * @returns Requirements when this provider can honor every clause, or undefined without relaxing any. */
export function readHallRequirements(ir: GenerationIR): HallRequirements | undefined {
  if (
    ir.entities.length !== hallRoles.length ||
    ir.commit.allowPartial ||
    ir.commit.extent !== "declaredRoles" ||
    ir.commit.evidence !== "staticGeometry" ||
    ir.commit.groups?.length ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    canonicalJson(ir.scope) !== canonicalJson(hallBounds)
  )
    return undefined;
  const bindings: Partial<Record<HallRole, LocalId>> = {};
  for (const key of hallRoles) {
    const expected = hallDefinitions[key],
      offered = ir.entities.find((x) => x.type === expected.type);
    if (
      !offered ||
      offered.reuse !== "new" ||
      offered.subject !== undefined ||
      offered.worldRef !== undefined ||
      (offered.design !== undefined && offered.design !== expected.design)
    )
      return undefined;
    bindings[key] = offered.id;
  }
  const { hall, stair, apron } = bindings;
  if (!hall || !stair || !apron) return undefined;
  let hasStair = false,
    hasEntry = false,
    clearWidthM = -1,
    headroomM = -1;
  for (const c of ir.constraints) {
    if (c.strength !== "hard" || c.expression.kind !== "call") return undefined;
    const {
      op,
      args: [a, b],
    } = c.expression;
    if (op === hallOps.stairsWithin && role(a, stair) && role(b, hall)) hasStair = true;
    else if (op === hallOps.entryFrom && role(a, hall) && role(b, apron)) hasEntry = true;
    else if (op === hallOps.width && role(a, hall)) {
      const min = metres(b);
      if (min === undefined) return undefined;
      clearWidthM = Math.max(min, clearWidthM);
    } else if (op === hallOps.headroom && role(a, hall)) {
      const min = metres(b);
      if (min === undefined) return undefined;
      headroomM = Math.max(min, headroomM);
    } else return undefined;
  }
  // Do not invent the requested connection or infer missing minima from the convenience draft.
  return hasStair && hasEntry && clearWidthM >= 0 && headroomM >= 0
    ? { roles: { hall, stair, apron }, clearWidthM, headroomM }
    : undefined;
}

/** Compact, detached advisory evidence. Only a fresh authoritative reconstruction can publish it. */
export interface HallMeasurements {
  readonly witness: string;
  readonly clearWidthM: number;
  readonly headroomM: number;
}

const knownId = (v: EvidenceValue | undefined, id: string) => v?.kind === "known" && v.value === id;
const missing = () => unknown("UnverifiedHallRouteOperand");

/** Interpret the explicit graph and numerical predicates in the existing solver.
 * @param evidence - Predictions for this one installed reference offer.
 * @returns Operation evaluators on *actual bound semantic IDs*; unknown is not false coverage. */
export function hallOperations(
  evidence: HallMeasurements,
): ReadonlyMap<string, OperationEvaluator> {
  const minimum =
    (actual: number): OperationEvaluator =>
    ([a, b]) => {
      if (
        !knownId(a, hallIds.hall) ||
        b?.kind !== "known" ||
        typeof b.value !== "object" ||
        !("unit" in b.value) ||
        b.value.unit !== "m" ||
        !("value" in b.value) ||
        typeof b.value.value !== "number"
      )
        return missing();
      // We measured a conservative route envelope, not the supremum of every possible body or
      // path through this hall. A stronger bound is unknown, never a positive obstruction proof.
      return actual >= b.value.value ? known(true) : unknown("HallRouteBeyondCertifiedProfile");
    };
  return new Map<string, OperationEvaluator>([
    [
      hallOps.stairsWithin,
      ([a, b]) => known(knownId(a, hallIds.stair) && knownId(b, hallIds.hall)),
    ],
    [hallOps.entryFrom, ([a, b]) => known(knownId(a, hallIds.hall) && knownId(b, hallIds.apron))],
    [hallOps.width, minimum(evidence.clearWidthM)],
    [hallOps.headroom, minimum(evidence.headroomM)],
  ] as const);
}

/** @param input - Worker return treated as untrusted data, even with a typed scheduler.
 * @returns A detached small immutable row, or undefined for a missing or malformed proof. */
export function captureHallMeasurements(input: unknown): HallMeasurements | undefined {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    !("witness" in input) ||
    !("clearWidthM" in input) ||
    !("headroomM" in input)
  )
    return undefined;
  const { witness, clearWidthM, headroomM } = input;
  if (
    typeof witness !== "string" ||
    witness.length !== 64 ||
    !/^[a-f0-9]{64}$/u.test(witness) ||
    typeof clearWidthM !== "number" ||
    !Number.isFinite(clearWidthM) ||
    clearWidthM <= 0 ||
    typeof headroomM !== "number" ||
    !Number.isFinite(headroomM) ||
    headroomM <= 0
  )
    return undefined;
  return Object.freeze({ witness, clearWidthM, headroomM });
}
