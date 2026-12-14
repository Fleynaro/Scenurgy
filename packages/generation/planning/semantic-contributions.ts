import { canonicalHash, freezeData, packExpressions, parseSymbol } from "@scenurgy/contracts";
import type { Catalog, PackPin, SymbolDefinition } from "@scenurgy/contracts";
import type { AssetBounds, LocalPose } from "@scenurgy/asset-sdk";
import { ruleGuide } from "@scenurgy/rule-sdk";
import type { DemandProgram, ObservationProgram } from "@scenurgy/rule-sdk";
import type { EvidenceValue } from "@scenurgy/solver";
import type { RuleInspection } from "./rule-inspection";

/** Independent checks can observe only measured, in-scope operands of their own invocation. */
export interface MeasuredOperand {
  /** Concrete type assigned to this measured owner. */
  readonly type: string;
  /** Exact selected provider, independent of the requested interface. */
  readonly provider: string;
  /** Rigid transform in the authorized host frame. */
  readonly pose: LocalPose;
  /** Reference geometry extrema in the host frame, in metres. */
  readonly measured: AssetBounds;
}

/** Trusted synchronous logic for one registered predicate. A changed implementation needs
 * a new version. The evaluator never receives a World, journal, worker, or mutable proposal. */
export interface MeasuredPredicate {
  /** A typed ordinary boolean operation in the contribution's namespace. */
  readonly symbol: SymbolDefinition;
  /** Stable implementation identity supplied by the author and included in the lock. */
  readonly version: string;
  /** Positive use of this unary predicate requires a physical implementation
   * of this interface. It cannot establish the predicate itself or grant creation. */
  readonly requiresType?: string;
  /** @param args - Known, admitted operands, in signature order.
   * @param observation - Measurement at the corresponding entity argument position.
   * @returns Truth, or undefined for incomplete evidence. */
  readonly evaluate: (
    args: readonly EvidenceValue[],
    observation: (index: number) => MeasuredOperand | undefined,
  ) => boolean | undefined;
}

/** Declarative policy and trusted operation linkage for a host setting. A pack may own
 * a separate policy namespace alongside an unchanged provider or historical manifest. */
export interface SemanticContribution {
  /** Own policy namespace, separate from a provider's existing manifest. */
  readonly namespace: string;
  /** Base manifest version before the policy digest is appended. */
  readonly version: string;
  /** Required editions of the semantic and provider interfaces used by these programs. */
  readonly dependencies: readonly PackPin[];
  /** Human-facing pack label for inspection. */
  readonly pack: string;
  /** Declaration module for new operations. Rules retain their own module paths. */
  readonly source: string;
  /** Abstract interfaces with optional parent types. These do not register concrete providers. */
  readonly types?: readonly SymbolDefinition[];
  /** SDK output, including the inert bodies behind the public rule symbols. */
  readonly rules: readonly (DemandProgram | ObservationProgram)[];
  /** Trusted code keyed by the exact published signatures. */
  readonly predicates: readonly MeasuredPredicate[];
}

/** @param contribution - Checked-in pack declaration, never selected by command data.
 * @param setting - One host-selected visibility scope.
 * @returns A data-only manifest pin and separately linked, versioned operations. Reading an
 * older catalog must never attach an updated executable program to a historical symbol. */
export async function prepareSemantics(contribution: SemanticContribution, setting: string) {
  const { namespace, version, pack, source } = contribution;
  const dependencies = structuredClone(contribution.dependencies);
  const rules = freezeData(structuredClone(contribution.rules));
  const predicates = contribution.predicates.map(({ symbol, version, requiresType, evaluate }) => {
    if (
      symbol.kind !== "operation" ||
      symbol.signature?.result.kind !== "boolean" ||
      symbol.signature.relation ||
      symbol.signature.connective ||
      symbol.signature.binder ||
      !version.trim() ||
      typeof evaluate !== "function"
    )
      throw RangeError("Invalid measured predicate " + symbol.id);
    if (requiresType !== undefined) {
      const type = parseSymbol(requiresType, "/requiresType");
      if (
        symbol.signature.args.length !== 1 ||
        symbol.signature.args[0]?.kind !== "entity" ||
        !(
          type.startsWith(namespace + ":") ||
          dependencies.some((pin) => type.startsWith(pin.namespace + ":"))
        )
      )
        throw RangeError("Unlinked or non-unary measured interface " + symbol.id);
    }
    return Object.freeze({
      symbol: freezeData(structuredClone(symbol)),
      version,
      evaluate,
      ...(requiresType !== undefined && { requiresType }),
    });
  });
  const types = freezeData(structuredClone(contribution.types ?? []));
  if (types.some((t) => t.kind !== "type")) throw RangeError("Expected abstract type definitions");
  const symbols = [...types, ...rules.map((r) => r.symbol), ...predicates.map((p) => p.symbol)];
  if (
    symbols.some((symbol) => !symbol.id.startsWith(namespace + ":")) ||
    rules.some(
      (r) =>
        r.symbol.kind !== "rule" ||
        r.symbol.id !== r.metadata.id ||
        ("constructive" in r && r.constructive.id !== r.symbol.id),
    )
  )
    throw RangeError("Semantic contribution does not own its declarations");
  const digest = await canonicalHash({
    setting,
    programs: rules.map((r) =>
      "constructive" in r ? r.constructive : [r.relational, r.metadata.owners],
    ),
    // Unmarked policies retain their exact historical implementation tuples.
    implementations: predicates.map((p) =>
      p.requiresType === undefined
        ? [p.symbol.id, p.version]
        : [p.symbol.id, p.version, p.requiresType],
    ),
  });
  const manifest = freezeData({
    schemaVersion: 1,
    namespace,
    version: version + "-" + digest,
    dependencies,
    symbols,
  });
  const pin = { namespace, version: manifest.version, digest: await canonicalHash(manifest) };
  const guide = ruleGuide(rules);
  return freezeData({
    setting,
    manifest,
    pin,
    predicates,
    /** @param metadata - The exact loaded host edition.
     * @returns Inert programs with formal roles and reference links, only at the matching pin. */
    project(metadata: Catalog): RuleInspection | undefined {
      const current = metadata.packPin(namespace);
      if (current?.digest !== pin.digest || current.version !== pin.version) return undefined;
      for (const predicate of predicates)
        if (predicate.requiresType !== undefined)
          metadata.resolve(predicate.requiresType, "type", { setting }, "/requiresType");
      for (const symbol of symbols)
        metadata.resolve(symbol.id, symbol.kind, { setting }, "/semantics");
      const relational = rules.flatMap((r) => {
        if (!("relational" in r)) return [];
        const decoder = packExpressions(metadata, { setting }, r.metadata.owners);
        return [{ ...decoder.rule(r.relational), id: r.symbol.id }];
      });
      return freezeData({
        pack,
        sources: { [namespace]: source },
        guide,
        relational,
        constructive: rules.flatMap((r) => ("constructive" in r ? [r.constructive] : [])),
      });
    },
  });
}
export type LinkedSemantics = Awaited<ReturnType<typeof prepareSemantics>>;
