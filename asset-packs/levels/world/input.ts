import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { GenerationAuthority, GenerationDraft, GenerationIR } from "@scenurgy/contracts";
import type { WorldHead } from "@scenurgy/world";

import { decodeLevel, limits } from "../plan/spec";
import type { LevelIntent } from "../plan/spec";
import { levelsContext, levelsIds, levelsScope } from "./catalog";

export {
  levelsWorld,
  levelsWorldForCatalog,
  levelsIds,
  levelsScope,
  levelsContext,
} from "./catalog";
export type { LevelsWorldEdition } from "./catalog";
export { decodeLevel, domains } from "../plan/spec";
export type { LevelIntent } from "../plan/spec";

type Address = Pick<WorldHead, "world" | "timeline" | "catalog" | "seed">;

/** @param head - Trusted address and lock, never selected by the command.
 * @returns The same all-or-nothing authority for review, publication and historical checking. */
export function levelsAuthority(head: Address): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: levelsContext,
    scope: levelsScope,
    allowPartial: false,
  };
}

/** @param head - Root installed by the host. @param layout - Complete editable recipe.
 * @param commandId - Caller-supplied idempotency identity.
 * @returns Data for ordinary World.Generate. The operation's text domain is one bounded,
 * canonical LevelIntent, not an instruction, URL, separate message or executable expression. */
export function levelsDraft(
  head: Address,
  layout: LevelIntent,
  commandId = "levels:generate",
): GenerationDraft {
  const text = canonicalJson(layout, limits);
  decodeLevel(text);
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    seed: head.seed,
    commandId,
    expectedRevision: 0,
    context: levelsContext,
    scope: { ...levelsScope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: "level", type: levelsIds.type, reuse: "new" }],
    constraints: [
      {
        id: "layout",
        op: levelsIds.operation,
        args: [{ ref: "level" }, text],
        strength: "hard",
      },
    ],
  };
}

/** @param ir - Already admitted command. @returns The single supported hard layout,
 * or undefined for additional demands. Neither a role spelling nor a preset selects execution. */
export function readLevelLayout(ir: GenerationIR): LevelIntent | undefined {
  const role = ir.entities[0],
    root = ir.constraints[0];
  if (
    ir.expectedRevision !== 0 ||
    ir.entities.length !== 1 ||
    !role ||
    role.type !== levelsIds.type ||
    role.reuse !== "new" ||
    role.worldRef !== undefined ||
    role.subject !== undefined ||
    role.design !== undefined ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    canonicalJson(ir.context) !== canonicalJson(levelsContext) ||
    canonicalJson(ir.scope) !== canonicalJson(levelsScope) ||
    ir.constraints.length !== 1 ||
    root?.strength !== "hard" ||
    root.expression.kind !== "call" ||
    root.expression.op !== levelsIds.operation ||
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
    const layout = decodeLevel(text.value);
    return canonicalJson(layout, limits) === text.value ? layout : undefined;
  } catch {
    return;
  }
}

/** The full World seed participates in the installation fingerprint. A
 * Number conversion before hashing would alias distinct 128-bit seeds.
 * Reuse this derivation for native generation and cold joint admission. */
export async function resolveLevelSeed(
  authored: LevelIntent,
  version: string,
  seed: WorldHead["seed"],
) {
  return authored.seed ?? Number.parseInt((await canonicalHash([version, seed])).slice(0, 8), 16);
}
