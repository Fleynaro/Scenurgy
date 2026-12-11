import type { LinkedSemantics, SemanticContribution } from "./semantic-contributions";
export type {
  LinkedSemantics,
  SemanticContribution,
  MeasuredPredicate,
  MeasuredOperand,
} from "./semantic-contributions";
import type { Catalog } from "@scenurgy/contracts";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { InstalledLayoutCapability } from "../execution/installed-layouts";
import type { RuleInspection, RuleReference } from "./rule-inspection";

/** A trusted, lazy combination of a vocabulary, predicates, provider linkage and geometry.
 * Consumers must present the installed object itself, never a string supplied by a command. */
export interface SpecialistModule<T = unknown> {
  readonly id: string;
  readonly load: () => Promise<T>;
}

/** Modules are discovered from trusted build inputs. Installation does not load geometry
 * or open a journal, and a rule readback cannot authorize a World operation. */
export interface GenerationPack {
  readonly id: string;
  readonly specialists?: readonly SpecialistModule[];
  readonly references?: () => Promise<readonly RuleReference[]>;
  readonly inspect?: (catalog: Catalog, setting: string) => Promise<RuleInspection | undefined>;
  /** Optional policies for a host-selected setting. Data never supplies executable links. */
  readonly semantics?: (setting: string) => Promise<readonly SemanticContribution[]>;
  readonly assets?: () => Promise<AssetProviderPack>;
  readonly layouts?: () => Promise<readonly InstalledLayoutCapability[]>;
}

/** @param input - Locally installed packages. @returns Stable names, exact links and lazy operations.
 * An ambiguous registration is rejected before calling any loader, even across different packs. */
export function installGenerationPacks<P extends GenerationPack>(input: readonly P[]) {
  const packs = Object.freeze([...input].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
  const names = new Set<string>();
  const linked = new Map<string, SpecialistModule>();
  for (const pack of packs) {
    if (!pack.id || names.has(pack.id)) throw Error("Ambiguous generation pack " + pack.id);
    names.add(pack.id);
    for (const specialist of pack.specialists ?? []) {
      if (!specialist.id.startsWith(pack.id + ":") || linked.has(specialist.id))
        throw Error("Invalid or duplicate specialist " + specialist.id);
      linked.set(specialist.id, specialist);
    }
  }
  return Object.freeze({
    packs,
    async resolve<T>(link: SpecialistModule<T>): Promise<T> {
      if (linked.get(link.id) !== link) throw Error("Unlinked specialist " + link.id);
      return link.load();
    },
    async layouts() {
      return (await Promise.all(packs.map((pack) => pack.layouts?.() ?? []))).flat();
    },
    async semantics(setting: string): Promise<readonly LinkedSemantics[]> {
      const declarations = (
        await Promise.all(packs.map((pack) => pack.semantics?.(setting) ?? []))
      ).flat();
      if (!declarations.length) return [];
      if (new Set(declarations.map((d) => d.namespace)).size !== declarations.length)
        throw Error("Duplicate semantic namespace");
      const { prepareSemantics } = await import("./semantic-contributions");
      return Promise.all(declarations.map((d) => prepareSemantics(d, setting)));
    },
    async assets() {
      return (await Promise.all(packs.map((pack) => pack.assets?.()))).filter(
        (p) => p !== undefined,
      );
    },
  });
}
