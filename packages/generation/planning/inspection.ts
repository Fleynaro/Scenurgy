import type { ExpandedConstructiveGoals } from "@scenurgy/solver";

/** A grounded consequence of one matched program in the selected plan. A local
 * rule and an installed rule have distinct namespaces even if their IDs coincide. */
export interface RuleEffect {
  readonly rule: string;
  readonly kind: "local" | "pack";
  /** References use the selected expansion's local role IDs. */
  readonly roles: readonly string[];
  /** Direct links, where recorded by the host, never guessed from display text. */
  readonly premises?: readonly { readonly kind: "role" | "constraint"; readonly id: string }[];
  readonly antecedents?: readonly { readonly rule: string; readonly kind: "pack" | "local" }[];
  readonly overrides?: readonly string[];
  readonly description: string;
  /** A matched default that lost to an applicable exception must never count as applied. */
  readonly suppressed?: boolean;
  /** Detached data for diagnosis. Never accepted back as a proof or a recipe. */
  readonly detail?: unknown;
}

/** Readback for one live owner. The role belongs to the command, the owner to the World. */
export interface GeneratedEntity {
  readonly role: string;
  /** Optional quantified request role expanded into this member. */
  readonly group?: string;
  readonly owner: string;
  readonly type: string;
  readonly provider?: string;
  readonly description?: string;
  readonly detail?: unknown;
}

/** A read-only projection for the player inspector, outside journal, catalog and worker wire
 * formats. A restored World may retain only a subset of the original supporting evidence. */
export interface GenerationEvidence {
  readonly expanded?: ExpandedConstructiveGoals;
  readonly effects: readonly RuleEffect[];
  readonly entities: readonly GeneratedEntity[];
  readonly partial?: boolean;
}
