import type { LinkedSemantics, SemanticContribution } from "./semantic-contributions";
export type {
  LinkedSemantics,
  SemanticContribution,
  MeasuredPredicate,
  MeasuredOperand,
} from "./semantic-contributions";
import type { Catalog, PackPin } from "@scenurgy/contracts";
import type { AssetProviderPack, MotionProvider } from "@scenurgy/asset-sdk";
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
  /** Required trusted modules. Exact semantic and asset editions are still checked by the catalog. */
  readonly requires?: readonly string[];
  readonly specialists?: readonly SpecialistModule[];
  readonly references?: () => Promise<readonly RuleReference[]>;
  readonly inspect?: (catalog: Catalog, setting: string) => Promise<RuleInspection | undefined>;
  /** Optional policies for a host-selected setting. Data never supplies executable links. */
  readonly semantics?: (
    setting: string,
    /** Only direct dependencies can contribute new pins to a module's policy. */
    dependencies: ReadonlyMap<string, readonly PackPin[]>,
  ) => Promise<readonly SemanticContribution[]>;
  /** Lazy presentation programs carry no authority to create World events. */
  readonly motions?: () => Promise<readonly MotionProvider[]>;
  readonly assets?: () => Promise<AssetProviderPack>;
  readonly layouts?: () => Promise<readonly InstalledLayoutCapability[]>;
}

/**
 * Check the entire build graph before running any pack callback. A topological walk avoids
 * recursive loaders and makes unrelated modules independent of filesystem enumeration order.
 * @param packs - Unique, lexically sorted modules.
 * @returns Stable loading order, with a predecessor for every declared requirement.
 */
function linkOrder<P extends GenerationPack>(packs: readonly P[]) {
  const consumers = new Map<string, P[]>(packs.map((pack) => [pack.id, []]));
  const remaining = new Map<string, number>();
  for (const pack of packs) {
    const needs = pack.requires ?? [];
    if (new Set(needs).size !== needs.length) throw Error("Repeated dependency of " + pack.id);
    remaining.set(pack.id, needs.length);
    for (const name of needs) {
      const list = consumers.get(name);
      if (!list) throw Error("Missing generation dependency " + name + " for " + pack.id);
      list.push(pack);
    }
  }
  const order = packs.filter((pack) => !remaining.get(pack.id));
  for (const next of order) {
    for (const consumer of consumers.get(next.id) ?? []) {
      const left = (remaining.get(consumer.id) ?? 0) - 1;
      remaining.set(consumer.id, left);
      if (!left) order.push(consumer);
    }
  }
  if (order.length !== packs.length)
    throw Error(
      "Cyclic generation dependencies: " +
        packs
          .filter((p) => remaining.get(p.id))
          .map((p) => p.id)
          .join(", "),
    );
  return Object.freeze(order);
}

/** @param input - Locally installed packages. @returns Stable names, exact links and lazy operations.
 * An ambiguous registration is rejected before calling any loader, even across different packs. */
export function installGenerationPacks<P extends GenerationPack>(input: readonly P[]) {
  const sorted = Object.freeze([...input].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
  const names = new Set<string>();
  const linked = new Map<string, SpecialistModule>();
  for (const pack of sorted) {
    if (!pack.id || names.has(pack.id)) throw Error("Ambiguous generation pack " + pack.id);
    names.add(pack.id);
    for (const specialist of pack.specialists ?? []) {
      if (!specialist.id.startsWith(pack.id + ":") || linked.has(specialist.id))
        throw Error("Invalid or duplicate specialist " + specialist.id);
      linked.set(specialist.id, specialist);
    }
  }
  const packs = linkOrder(sorted);
  return Object.freeze({
    packs,
    async resolve<T>(link: SpecialistModule<T>): Promise<T> {
      if (linked.get(link.id) !== link) throw Error("Unlinked specialist " + link.id);
      return link.load();
    },
    /** Resolve trusted motion modules only on demand. A partner module or a
     * saved file cannot silently replace an installed provider under its ID. */
    async motions(): Promise<readonly MotionProvider[]> {
      const lists = await Promise.all(
        packs.map(async (pack) => {
          const providers = (await pack.motions?.()) ?? [];
          for (const provider of providers)
            if (
              !provider.id.startsWith(pack.id + ":") ||
              !provider.version ||
              !provider.id.slice(pack.id.length + 1)
            )
              throw Error("Invalid motion provider " + provider.id);
          return providers;
        }),
      );
      const providers = lists.flat();
      if (new Set(providers.map((p) => p.id)).size !== providers.length)
        throw Error("Ambiguous motion provider");
      return Object.freeze(providers);
    },
    async layouts() {
      return (await Promise.all(packs.map((pack) => pack.layouts?.() ?? []))).flat();
    },
    async semantics(setting: string): Promise<readonly LinkedSemantics[]> {
      // Bind callbacks to already prepared pins. Independent roots can still load in
      // parallel. Metadata and digests never depend on promise completion order.
      const pending = new Map<string, Promise<readonly LinkedSemantics[]>>();
      for (const pack of packs) {
        const required = (pack.requires ?? []).map((id) => {
          const predecessor = pending.get(id);
          if (!predecessor) throw Error("Unlinked dependency " + id);
          return predecessor.then((links) => [id, Object.freeze(links.map((l) => l.pin))] as const);
        });
        pending.set(
          pack.id,
          Promise.all(required).then(async (entries) => {
            const declarations = (await pack.semantics?.(setting, new Map(entries))) ?? [];
            if (!declarations.length) return [];
            const { prepareSemantics } = await import("./semantic-contributions");
            return Promise.all(declarations.map((d) => prepareSemantics(d, setting)));
          }),
        );
      }
      const linked = (await Promise.all(pending.values())).flat();
      if (new Set(linked.map((l) => l.pin.namespace)).size !== linked.length)
        throw Error("Duplicate semantic namespace");
      return Object.freeze(linked);
    },
    async assets() {
      return (await Promise.all(packs.map((pack) => pack.assets?.()))).filter(
        (p) => p !== undefined,
      );
    },
  });
}
