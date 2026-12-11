import type { Catalog, LocalRule, SymbolDefinition } from "@scenurgy/contracts";
import type { RuleMetadata } from "@scenurgy/rule-sdk";
import type { ConstructiveRule } from "@scenurgy/solver";

/** Human-facing projections of trusted declarations. Program identifiers are qualified
 * within a single scoped catalog. The manifest remains authoritative for visibility. */
export type RuleGuide = Readonly<Record<string, RuleMetadata>>;

/** A pack can expose its actual programs, formal operands and vocabulary provenance without
 * creating a World. Consumers still have to discover the symbols for their own setting. */
export interface RuleProjection {
  /** Display name, independent of the namespaces supplied by this pack. */
  readonly pack: string;
  /** Declaration module by owned namespace. A rule may have a more specific source. */
  readonly sources: Readonly<Record<string, string>>;
  /** Pack-authored descriptions and typed links produced from the actual declarations. */
  readonly guide?: RuleGuide;
  /** Pinned expansion programs. These are inert readbacks for explanations only. */
  readonly constructive?: readonly ConstructiveRule[];
  /** Executable predicate definitions with the formal roles used in the pack. */
  readonly relational?: readonly LocalRule[];
}

/** A policy awaiting a host binding. It has neither a catalog lock nor player authority. */
export interface RuleTemplate extends RuleProjection {
  /** Qualified within the trusted installation registry. */
  readonly id: string;
  /** Human-readable name for discovery outside a World. */
  readonly name: string;
  /** Vocabulary and operand contracts required from a future host. */
  readonly definitions: readonly SymbolDefinition[];
  /** Per-symbol limitations, e.g. required external types. */
  readonly usage?: Readonly<Record<string, string>>;
}

/** Registration-side projection for one exact installation. Retained catalogs are inspected
 * independently so an old definition never inherits the current formal operands or wording. */
export interface RuleInspection extends RuleProjection {
  /** Other supported locks for this setting, excluding this edition. */
  readonly retained?: readonly { readonly name: string; readonly metadata: Catalog }[];
}

/** One verified edition whose scoped manifest can be inspected independently. */
export interface InspectedEdition {
  /** Stable human label for this installation or historical edition. */
  readonly name: string;
  /** Exact catalog supplied by the linked pack. */
  readonly metadata: Catalog;
  /** Only the declarations active under this pin. */
  readonly projections: readonly RuleProjection[];
}

/** Input from a trusted installation. Reference catalogs and player catalogs have identical
 * projection semantics. Discovering a reference catalog does not enable player generation. */
export interface InspectedInstallation extends InspectedEdition {
  /** Unique host identifier. */
  readonly id: string;
  /** Active visibility scope for this edition. */
  readonly setting: string;
  /** Supported earlier catalogs and their original definitions. */
  readonly historical: readonly InspectedEdition[];
  /** Optional declaration site for linked designs and implementations. */
  readonly providerSource?: string;
  /** Executable linkage information, independent from the semantic provider declaration. */
  readonly implementations?: ReadonlyMap<
    string,
    {
      readonly capabilities: readonly string[];
      readonly design: string;
      readonly version: string;
    }
  >;
}

/** A standalone declaration or a pinned reference catalog outside player authoring. */
export type RuleReference = RuleTemplate | InspectedInstallation;
