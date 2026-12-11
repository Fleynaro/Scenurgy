import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationIR, LocalId, Term } from "@scenurgy/contracts";
import { known, unknown } from "@scenurgy/solver";
import type { EvidenceValue, OperationEvaluator } from "@scenurgy/solver";
import {
  crossingDefinitions,
  crossingEdges,
  crossingIds,
  crossingOps,
  crossingScope,
} from "./design";
import type { CrossingRole } from "./design";

export interface CrossingRequirements {
  readonly roles: Readonly<Record<CrossingRole, LocalId>>;
  readonly widthM: number;
  readonly headroomM: number;
}
/** Detached adviser output, never enough on its own to publish this crossing. */
export interface CrossingMeasurements {
  readonly witness: string;
  readonly clearWidthM: number;
  readonly headroomM: number;
}
const direct = (x: Term | undefined) => (x?.kind === "role" && !x.path.length ? x.ref : undefined);
const metres = (x: Term | undefined) =>
  x?.kind === "quantity" && x.value.unit === "m" && x.value.value >= 0 ? x.value.value : undefined;

/** Recognize the finite installed topology after ordinary IR admission. Streets have one common
 * type and no west/east authoring-name convention. Role direction comes from the two hard joins.
 * @param ir - Already normalized director request.
 * @returns The detected topology and lower-bound requests, or unsupported without ignoring clauses. */
export function readCrossingRequirements(ir: GenerationIR): CrossingRequirements | undefined {
  if (
    ir.entities.length !== 5 ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    canonicalJson(ir.scope) !== canonicalJson(crossingScope)
  )
    return undefined;
  const ids = (k: CrossingRole) =>
    ir.entities.filter((x) => x.type === crossingDefinitions[k].type);
  const [land] = ids("land"),
    [river] = ids("river"),
    [bridge] = ids("bridge"),
    streets = ids("west");
  if (!land || !river || !bridge || streets.length !== 2) return undefined;
  const permitted = (role: typeof land, k: CrossingRole) =>
    role.reuse === "new" &&
    role.worldRef === undefined &&
    role.subject === undefined &&
    (role.design === undefined || role.design === crossingDefinitions[k].design);
  if (
    !permitted(land, "land") ||
    !permitted(river, "river") ||
    !permitted(bridge, "bridge") ||
    streets.some((x) => !permitted(x, "west"))
  )
    return undefined;
  const streetIds = new Set(streets.map((s) => s.id));
  let west: LocalId | undefined,
    east: LocalId | undefined,
    channel = false,
    span = false,
    widthM = -1,
    headroomM = -1;
  for (const c of ir.constraints) {
    const call = c.expression;
    if (c.strength !== "hard" || call.kind !== "call") return undefined;
    const [x, y] = call.args,
      a = direct(x),
      b = direct(y);
    if (call.op === crossingOps.channel && a === river.id && b === land.id) channel = true;
    else if (call.op === crossingOps.spans && a === bridge.id && b === river.id) span = true;
    else if (
      call.op === crossingOps.joins &&
      b === bridge.id &&
      a &&
      streetIds.has(a) &&
      (!west || west === a)
    )
      west = a;
    else if (
      call.op === crossingOps.joins &&
      a === bridge.id &&
      b &&
      streetIds.has(b) &&
      (!east || east === b)
    )
      east = b;
    else if (
      a === bridge.id &&
      (call.op === crossingOps.width || call.op === crossingOps.headroom)
    ) {
      const m = metres(y);
      if (m === undefined) return undefined;
      if (call.op === crossingOps.width) widthM = Math.max(widthM, m);
      else headroomM = Math.max(headroomM, m);
    } else return undefined;
  }
  return channel && span && west && east && west !== east && widthM >= 0 && headroomM >= 0
    ? {
        roles: { land: land.id, river: river.id, west, bridge: bridge.id, east },
        widthM,
        headroomM,
      }
    : undefined;
}

const knownId = (x: EvidenceValue | undefined) =>
  x?.kind === "known" && typeof x.value === "string" ? x.value : undefined;
const missing = () => unknown("CrossingEvidenceUnavailable");
export function crossingOperations(
  facts: CrossingMeasurements,
): ReadonlyMap<string, OperationEvaluator> {
  const relation =
    (op: string): OperationEvaluator =>
    ([a, b]) =>
      known(
        crossingEdges.some(
          (e) => e.relation === op && e.from === knownId(a) && e.to === knownId(b),
        ),
      );
  const minimum =
    (actual: number): OperationEvaluator =>
    ([a, b]) =>
      knownId(a) === crossingIds.bridge &&
      b?.kind === "known" &&
      typeof b.value === "object" &&
      "unit" in b.value &&
      b.value.unit === "m" &&
      "value" in b.value &&
      typeof b.value.value === "number" &&
      actual >= b.value.value
        ? known(true)
        : missing();
  return new Map<string, OperationEvaluator>([
    [crossingOps.channel, relation(crossingOps.channel)],
    [crossingOps.spans, relation(crossingOps.spans)],
    [crossingOps.joins, relation(crossingOps.joins)],
    [crossingOps.width, minimum(facts.clearWidthM)],
    [crossingOps.headroom, minimum(facts.headroomM)],
  ]);
}

/** @param input - Bounded untrusted advisory result.
 * @returns A detached record, or no witness for anything not structurally admitted. */
export function captureCrossing(input: unknown): CrossingMeasurements | undefined {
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
    !/^[0-9a-f]{64}$/u.test(witness) ||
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
