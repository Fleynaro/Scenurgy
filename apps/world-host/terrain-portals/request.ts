import { canonicalJson } from "@scenurgy/contracts";
import type {
  GenerationAuthority,
  GenerationDraft,
  GenerationIR,
  LocalId,
  Vec2,
} from "@scenurgy/contracts";
import type { WorldHead } from "@scenurgy/world";
import { portalContext, portalIds, portalScope } from "./catalog";

/** Share the exact pinned metadata with the runtime, without importing the F11 writer on input. */
export { installedTerrainPortals } from "./catalog";

/** A request does not specify how to excavate: it names directed *frame-metre* path endpoints and
 * minimum physical dimensions, as do the public JSON shape and canonical length operands. */
export interface PortalDemand {
  readonly from: Vec2;
  readonly to: Vec2;
  readonly widthM: number;
  readonly headroomM: number;
}
export interface PortalIntent {
  readonly role: LocalId;
  readonly demand: PortalDemand;
}

/** @param head - Host-selected World address and installed catalog, never taken from a draft.
 * @returns The exact input envelope shared by preview and execution. Admitting data in this
 * envelope neither grants a write nor authorizes borrowing the timeline of an inherited asset. */
export function terrainPortalInputAuthority(
  head: Pick<WorldHead, "world" | "timeline" | "seed" | "catalog">,
): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: portalContext,
    scope: portalScope,
    allowPartial: false,
  };
}

/** @param head - Current target World and retained catalog. @param demand - Exterior→interior path
 * and body dimensions. @param commandId - Distinct idempotency identity selected by the caller.
 * @returns Plain public World.Generate data, admitted by the same gateway as raw JSON. */
export function terrainPortalDraft(
  head: Pick<WorldHead, "world" | "timeline" | "catalog">,
  demand: PortalDemand,
  commandId = "rock:generate",
): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId,
    context: portalContext,
    scope: { ...portalScope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: "section", type: portalIds.type, reuse: "new" }],
    shapes: { route: { kind: "path", vertices: [demand.from, demand.to] } },
    constraints: [
      {
        id: "passage",
        op: portalIds.operation,
        args: [
          { ref: "section" },
          { shape: "route" },
          { value: demand.widthM, unit: "m" },
          { value: demand.headroomM, unit: "m" },
        ],
      },
    ],
  };
}

/** @param ir - Already normalized and bounded semantic input. @returns The single supported
 * profile without depending on user-chosen role, shape or constraint names. Unsupported
 * conditions must refuse the entire request rather than disappear during translation. */
export function readPortalIntent(ir: GenerationIR): PortalIntent | undefined {
  const role = ir.entities[0],
    root = ir.constraints[0];
  if (
    ir.entities.length !== 1 ||
    !role ||
    role.type !== portalIds.type ||
    role.reuse !== "new" ||
    role.worldRef ||
    role.subject ||
    (role.design !== undefined && role.design !== portalIds.design) ||
    ir.rules.length ||
    ir.overrides.length ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    canonicalJson(ir.scope) !== canonicalJson(portalScope) ||
    Object.keys(ir.shapes).length !== 1 ||
    ir.constraints.length !== 1 ||
    root?.strength !== "hard" ||
    root.expression.kind !== "call" ||
    root.expression.op !== portalIds.operation
  )
    return;
  const args = root.expression.args,
    [r, s, w, h] = args;
  if (
    args.length !== 4 ||
    r?.kind !== "role" ||
    r.ref !== role.id ||
    r.path.length ||
    s?.kind !== "shape" ||
    w?.kind !== "quantity" ||
    h?.kind !== "quantity" ||
    w.value.unit !== "m" ||
    h.value.unit !== "m"
  )
    return;
  const path = ir.shapes[s.shape];
  if (path?.kind !== "path" || path.vertices.length !== 2) return;
  const [from, to] = path.vertices;
  if (!from || !to) return;
  return { role: role.id, demand: { from, to, widthM: w.value.value, headroomM: h.value.value } };
}

/** @param value - Native placement from a detached saved recipe, or undefined on older records.
 * @returns A bounded copy, never a reference supplied by a loaded World/worker. */
export function readStoredDemand(value: unknown): PortalDemand | undefined {
  if (
    typeof value !== "object" ||
    value === null ||
    !("from" in value) ||
    !("to" in value) ||
    !("widthM" in value) ||
    !("headroomM" in value)
  )
    return;
  const v = (x: unknown): Vec2 | undefined =>
    Array.isArray(x) &&
    x.length === 2 &&
    typeof x[0] === "number" &&
    Number.isFinite(x[0]) &&
    typeof x[1] === "number" &&
    Number.isFinite(x[1])
      ? [x[0], x[1]]
      : undefined;
  const from = v(value.from),
    to = v(value.to);
  if (
    !from ||
    !to ||
    typeof value.widthM !== "number" ||
    !Number.isFinite(value.widthM) ||
    typeof value.headroomM !== "number" ||
    !Number.isFinite(value.headroomM)
  )
    return;
  return { from, to, widthM: value.widthM, headroomM: value.headroomM };
}
