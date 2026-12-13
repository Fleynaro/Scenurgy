import {
  author,
  canonicalJson,
  parseDurableId,
  type GenerationDraft,
  type GenerationIR,
  type QualifiedSymbol,
  type RequestShape,
  type Role,
  type Term,
} from "@scenurgy/contracts";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import { supportRelation } from "@scenurgy/settlement-pack";

/** Trusted, exact deployment link; these symbols do not come from a recipe or wire request. */
export interface FloorRecipientLink {
  readonly provider: QualifiedSymbol;
  readonly output: QualifiedSymbol;
  readonly clearance: QualifiedSymbol;
  readonly sourceField: QualifiedSymbol;
  readonly operation: InstalledProvider;
}

type Volume = Extract<RequestShape, { kind: "volume" }>;
type Existing = Role & { readonly worldRef: NonNullable<Role["worldRef"]> };

export interface FloorRecipientRequest {
  readonly old: Existing;
  readonly fresh: Role;
  readonly body: Volume;
  readonly keepClear: readonly Volume[];
  /** Absolute body and use spaces retain the original precise director operands. */
  readonly ir: GenerationIR;
  /** Re-admitted against the exact before-publication receipt, not a saved success flag. */
  readonly wire: string;
}

/** @param ir - Already normalized ticket. @param link - Owns the new operand.
 * @returns Whether this installed specialist owns the hard request, without inspecting role names. */
export function wantsFloorRecipient(ir: GenerationIR, link: FloorRecipientLink) {
  return ir.constraints.some(
    (x) => x.expression.kind === "call" && x.expression.op === link.clearance,
  );
}

/** @param term - Normalized operand. @param id - Typed role selected by the command.
 * @returns A direct role (not a property selector or another fact). */
const isRole = (term: Term | undefined, id: Role["id"]) =>
  term?.kind === "role" && term.ref === id && !term.path.length && !term.owners.length;

/** @param ir - Canonical admitted command or independently re-admitted original during cold.
 * @param link - Exact active recipient operation declaration.
 * @returns One existing donor plus one new receiver role with a body and one to
 * three keep-clear boxes. Extra facts, local inference or soft requests cannot
 * be dropped to fit this bounded addition. Role/shape names and world positions
 * are not fixed by this capability. */
export function floorRecipientRequest(
  ir: GenerationIR,
  link: FloorRecipientLink,
): FloorRecipientRequest | undefined {
  if (
    ir.expectedRevision === undefined ||
    ir.expectedRevision < 1 ||
    ir.entities.length !== 2 ||
    ir.constraints.length < 3 ||
    ir.constraints.length > 5 ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    ir.rules.length ||
    ir.overrides.length
  )
    return;
  const donor = ir.entities.find((r) => r.reuse === "existing-only");
  const fresh = ir.entities.find((r) => r.reuse === "new");
  if (
    !donor?.worldRef ||
    !fresh ||
    fresh.worldRef ||
    ir.entities.some((r) => r.subject || r.design)
  )
    return;
  const old = { ...donor, worldRef: donor.worldRef };
  let body: Volume | undefined;
  let edge = false;
  const keepClear: Volume[] = [];
  const shapes = new Set<string>();
  const constraints: GenerationDraft["constraints"][number][] = [];
  for (const fact of ir.constraints) {
    const c = fact.expression;
    if (fact.strength !== "hard" || fact.inherited || c.kind !== "call" || c.args.length !== 2)
      return;
    const [a, b] = c.args;
    if (c.op === supportRelation) {
      if (edge || !isRole(a, old.id) || !isRole(b, fresh.id)) return;
      edge = true;
      constraints.push(
        author.require(fact.id, supportRelation, author.ref(old.id), author.ref(fresh.id)),
      );
      continue;
    }
    if (c.op !== "site:inside" && c.op !== link.clearance) return;
    if (!isRole(a, fresh.id) || b?.kind !== "shape" || shapes.has(b.shape)) return;
    const volume = ir.shapes[b.shape];
    if (
      volume?.kind !== "volume" ||
      !volume.min.every((v, i) => v >= (ir.scope.min[i] ?? Infinity)) ||
      !volume.max.every((v, i) => v <= (ir.scope.max[i] ?? -Infinity))
    )
      return;
    shapes.add(b.shape);
    if (c.op === "site:inside") {
      if (body) return;
      body = volume;
    } else keepClear.push(volume);
    constraints.push(author.require(fact.id, c.op, author.ref(fresh.id), author.shape(b.shape)));
  }
  if (
    !body ||
    !edge ||
    !keepClear.length ||
    shapes.size !== Object.keys(ir.shapes).length ||
    keepClear.some((v) => v.min[1] !== body.min[1])
  )
    return;
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: ir.commandId,
    world: ir.world,
    timeline: ir.timeline,
    expectedRevision: ir.expectedRevision,
    catalog: ir.catalog,
    ...(ir.seed !== undefined && { seed: ir.seed }),
    context: ir.context,
    scope: { ...ir.scope, unit: "m" },
    commit: ir.commit,
    entities: ir.entities,
    shapes: ir.shapes,
    constraints,
  };
  const wire = canonicalJson(draft);
  if (wire.length > 16_384) return;
  return { old, fresh, body, keepClear, ir, wire };
}

/** @param link - Provider-owned namespace. @param intent - Exact admitted hash (including
 * the unique fresh role). @returns Bounded deterministic fresh identity. */
export function floorRecipientOwner(link: FloorRecipientLink, intent: string) {
  return parseDurableId(link.operation.pin.namespace + ":placed." + intent, "");
}
