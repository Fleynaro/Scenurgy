import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationAuthority, GenerationDraft, GenerationIR } from "@scenurgy/contracts";
import type { WorldHead } from "@scenurgy/world";
import type { GalleryValues } from "@scenurgy/asset-sdk";
import { decodeSpaceLayout, layoutLimits } from "../system/request";
import type { SpaceLayout } from "../system/request";
import { cosmosContext, cosmosIds, cosmosScope } from "./catalog";

export { cosmosWorld, cosmosIds, cosmosScope, cosmosContext } from "./catalog";
export { decodeSpaceLayout } from "../system/request";
export type { SpaceLayout } from "../system/request";

type Address = Pick<WorldHead, "world" | "timeline" | "catalog" | "seed">;

/** @param head - Trusted address and lock, never selected by the command.
 * @returns The same all-or-nothing authority for review, publication and historical checking. */
export function cosmosAuthority(head: Address): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: cosmosContext,
    scope: cosmosScope,
    allowPartial: false,
  };
}

/** @param head - Root installed by the host. @param layout - Complete editable recipe.
 * @param commandId - Caller-supplied idempotency identity.
 * @returns Data for ordinary World.Generate. The operation's text domain is one bounded,
 * canonical SpaceLayout, not an instruction, URL, separate message or executable expression. */
export function cosmosDraft(
  head: Address,
  layout: SpaceLayout,
  commandId = "cosmos:generate",
): GenerationDraft {
  const text = canonicalJson(layout, layoutLimits);
  decodeSpaceLayout(text);
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    seed: head.seed,
    commandId,
    expectedRevision: 0,
    context: cosmosContext,
    scope: { ...cosmosScope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: "system", type: cosmosIds.type, reuse: "new" }],
    constraints: [
      {
        id: "arrangement",
        op: cosmosIds.operation,
        args: [{ ref: "system" }, text],
        strength: "hard",
      },
    ],
  };
}

/** @param ir - Already admitted command. @returns The single supported hard layout,
 * or undefined for additional demands. Neither a role spelling nor a preset selects execution. */
export function readCosmosLayout(ir: GenerationIR): SpaceLayout | undefined {
  const role = ir.entities[0],
    root = ir.constraints[0];
  if (
    ir.expectedRevision !== 0 ||
    ir.entities.length !== 1 ||
    !role ||
    role.type !== cosmosIds.type ||
    role.reuse !== "new" ||
    role.worldRef !== undefined ||
    role.subject !== undefined ||
    role.design !== undefined ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    canonicalJson(ir.context) !== canonicalJson(cosmosContext) ||
    canonicalJson(ir.scope) !== canonicalJson(cosmosScope) ||
    ir.constraints.length !== 1 ||
    root?.strength !== "hard" ||
    root.expression.kind !== "call" ||
    root.expression.op !== cosmosIds.operation ||
    root.expression.args.length !== 2
  )
    return;
  const [r, text] = root.expression.args;
  if (
    r?.kind !== "role" ||
    r.ref !== role.id ||
    r.path.length ||
    text?.kind !== "literal" ||
    text.domain.kind !== "text" ||
    typeof text.value !== "string"
  )
    return;
  try {
    const layout = decodeSpaceLayout(text.value);
    return canonicalJson(layout, layoutLimits) === text.value ? layout : undefined;
  } catch {
    return;
  }
}

/** @param layout - Source or restored immutable recipe. @returns A fresh presentation request;
 * these atlas switches never supply evidence for a physical commit. */
export function cosmosPresentation(layout: SpaceLayout): GalleryValues {
  const high =
    layout.bodies.some((b) => b.values?.lod === "near") ||
    layout.bodies.filter((b) => b.values?.lod === "mid").length > 4;
  return {
    layout: canonicalJson(layout, layoutLimits),
    projection: layout.atlas ? "atlas" : "physical",
    lod: high ? "near" : "mid",
    starfield: true,
    showOrbits: layout.bodies.some((b) => b.orbit),
  };
}
