import type { LocalRule, PackPin, RuleEffectSchema, SymbolDefinition } from "@scenurgy/contracts";
import type { ConstructiveRule } from "@scenurgy/solver";

/** Where a declared policy can participate. Pack exports need an opting-in host. */
export type InspectorScope = "Player" | "Reference" | "Pack export" | "Director";
export type InspectorDefinition = ConstructiveRule | LocalRule | SymbolDefinition;

/** A shipped catalog edition, or an uninstalled policy export with no lock or pins. */
export interface InspectorInstallation {
  readonly id: string;
  readonly name: string;
  readonly scope: InspectorScope;
  readonly lock?: string;
  readonly pins: readonly PackPin[];
  readonly settings: readonly string[];
}

/** Discovery record with its declaration site and, where installed, exact manifest address. */
export interface InspectorSymbol extends SymbolDefinition {
  readonly installation: string;
  readonly pack: string;
  readonly source: string;
  readonly pin?: PackPin;
  /** Set when the visible row is projected from a retained catalog. */
  readonly editionLock?: string;
  readonly description?: string;
  /** Advertised predicate contracts of a linked implementation, where supplied. */
  readonly capabilities?: readonly string[];
  readonly implementationVersion?: string;
  readonly implementationDesign?: string;
}

/** Historical definitions can have different operand types under the same rule ID. */
export interface RetainedRuleEdition {
  readonly name: string;
  readonly lock: string;
  readonly pins: readonly PackPin[];
  readonly definition: InspectorDefinition;
}

/** Executable semantics and references are projected from the same program used in generation. */
export interface InspectorRule {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly installation: string;
  readonly scope: InspectorScope;
  readonly pack: string;
  readonly source: string;
  readonly pin?: PackPin;
  /** Set when the visible row is projected from a retained catalog. */
  readonly editionLock?: string;
  readonly kind: "Constructive" | "Relational" | "Director" | "Registration";
  /** Referenced type symbols, with owner types where the installation declares them. */
  readonly entities: readonly string[];
  /** Concrete registered outputs assignable to at least one referenced type. */
  readonly compatibleTypes: readonly string[];
  readonly operations: readonly string[];
  /** Catalog candidates for the involved interfaces. A selection needs runtime evidence. */
  readonly providers: readonly string[];
  readonly triggers: readonly string[];
  readonly outputs: readonly string[];
  readonly effects: readonly RuleEffectSchema[];
  readonly definition: InspectorDefinition;
  readonly retained: readonly RetainedRuleEdition[];
}

/** Plain inspection data; discovery does not allocate a worker or World writer. */
export interface InspectorCatalog {
  readonly rules: readonly InspectorRule[];
  readonly symbols: readonly InspectorSymbol[];
  readonly installations: readonly InspectorInstallation[];
}
