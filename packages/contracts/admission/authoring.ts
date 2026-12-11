import type { RequestShape, Vec3 } from "../spatial/shape";
import type { CommitmentGroupDraft } from "./commitment";

/** Wire-level authoring AST. The same fields are accepted from director JSON. */
export type OperandDraft = number | boolean | string
  | { readonly var: string; readonly path?: readonly string[] }
  | { readonly as: string; readonly where: OperandDraft }
  | { readonly ref: string; readonly path?: readonly string[] }
  | { readonly shape: string }
  | { readonly membersOf: string; readonly via: string; readonly type: string }
  | { readonly op: string; readonly args: readonly OperandDraft[] }
  | { readonly profile: string }
  | { readonly symbol: string }
  | { readonly metric: string; readonly tolerance: number; readonly unit: string }
  | { readonly value: number; readonly unit: string };

/** A declared role is a typed request variable, not a concrete entity. */
export interface RoleDraft {
  readonly id: string;
  readonly type: string;
  readonly reuse?: "bind-compatible" | "existing-only" | "new";
  readonly worldRef?: string;
  readonly design?: string;
  readonly subject?: string;
}

/** Constraints have stable IDs and distinguish hard/default from ranked soft preferences. */
export type ConstraintDraft = {
  readonly id: string;
  readonly op: string;
  readonly args: readonly OperandDraft[];
} & (
  | { readonly strength?: "hard" | "default" }
  | { readonly strength: "soft"; readonly tier: number; readonly weight: number }
);

/** Bounded rule, with an explicit lexical match variable and declarative effects. */
export interface LocalRuleDraft {
  readonly id: string;
  readonly match: { readonly type: string; readonly as: string; readonly within: { readonly ref: string }; readonly via: string };
  readonly guard?: OperandDraft;
  readonly derive: readonly ConstraintDraft[];
}

/** A replacement targets one pinned, replaceable effect and one local role. */
export interface RuleOverrideDraft {
  readonly id: string;
  readonly rule: string;
  readonly effect: string;
  readonly selector: { readonly ref: string };
  readonly replacement: ConstraintDraft;
}

/** Graph draft names are validated and branded only at the shared boundary. */
export type ShapeDraft = Exclude<RequestShape, { readonly kind: "graph" }> |
  { readonly kind: "graph"; readonly directed: boolean; readonly nodes: readonly string[];
    readonly edges: readonly { readonly id: string; readonly from: string; readonly to: string }[] };

/** First supported director-generation request subset; no authority or executable code fields. */
export interface GenerationDraft {
  readonly schemaVersion: 1;
  readonly op: "World.Generate";
  readonly commandId: string;
  readonly world: string;
  readonly timeline: string;
  /** An explicit exact revision precondition. Omission permits an authorized rebind. */
  readonly expectedRevision?: number;
  readonly catalog: string;
  readonly seed?: number | string;
  readonly context: { readonly setting: string; readonly continuity: string };
  readonly scope: { readonly frame: string; readonly unit: string; readonly min: Vec3; readonly max: Vec3 };
  /** Root-level evidence timing. Unlisted roots require verification now. */
  readonly commit: {
    readonly extent: "declaredRoles";
    readonly evidence: "staticGeometry";
    readonly allowPartial: boolean;
    readonly groups?: readonly CommitmentGroupDraft[];
  };
  readonly entities: readonly RoleDraft[];
  readonly shapes?: Readonly<Record<string, ShapeDraft>>;
  readonly constraints: readonly ConstraintDraft[];
  readonly rules?: readonly LocalRuleDraft[];
  readonly overrides?: readonly RuleOverrideDraft[];
}

/**
 * TypeScript convenience functions emit plain JSON data, not a second language.
 * All dynamic symbol/authority/domain checks remain in GenerationGateway.
 */
export const author = Object.freeze({
  /** @param ref - Local role. @param path - Ordered property path. @returns Wire reference. */
  ref(ref: string, path?: readonly string[]): OperandDraft {
    return { ref, ...(path === undefined ? {} : { path }) };
  },
  /** @param binding - Lexical binder. @param path - Ordered property path. @returns Wire variable. */
  variable(binding: string, path?: readonly string[]): OperandDraft {
    return { var: binding, ...(path === undefined ? {} : { path }) };
  },
  /** @param shape - Local shape name. @returns Wire shape reference. */
  shape(shape: string): OperandDraft { return { shape }; },
  /** @param op - Registered operation or alias. @param args - Ordered operands. @returns Wire call. */
  call(op: string, ...args: readonly OperandDraft[]): OperandDraft { return { op, args }; },
  /** @param id - Stable constraint key. @param op - Registered predicate. @param args - Ordered operands. @returns Hard wire constraint. */
  require(id: string, op: string, ...args: readonly OperandDraft[]): ConstraintDraft { return { id, op, args }; },
});
