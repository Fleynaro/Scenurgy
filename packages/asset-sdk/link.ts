import type { BuiltAsset } from "./geometry";
import type { SurfaceProfile } from "./surface-profile";
import type {
  BuildRequest,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderData,
  ProviderInput,
  ProviderResult,
} from "./provider";
import type { PackPin, QualifiedSymbol, SymbolDefinition } from "@scenurgy/contracts";

/** One trusted executable edition with the exact data-only catalog manifest it implements. */
export interface AssetProviderEdition {
  readonly manifest: {
    readonly schemaVersion: number;
    readonly namespace: string;
    readonly version: string;
    readonly dependencies: readonly PackPin[];
    readonly symbols: readonly SymbolDefinition[];
    /** Optional static factors covered by this same manifest's exact artifact digest. */
    readonly surfaceProfiles?: readonly SurfaceProfile[];
  };
  /** @param pin - Independently verified local artifact address. @returns Exact provider registrations for this edition, optionally loaded on demand after digest verification. */
  readonly link: (
    pin: PackPin,
  ) => readonly InstalledProvider[] | Promise<readonly InstalledProvider[]>;
}

/** A bundled pack chooses its current edition and can keep older executable editions for recovery. */
export interface AssetProviderPack {
  readonly current: AssetProviderEdition;
  /** Other independently pinned, current namespaces in the same installation.
   * Each contributes its own operation list without changing older manifests. */
  readonly families?: readonly AssetProviderEdition[];
  readonly retained?: readonly AssetProviderEdition[];
}

/** Trusted typed composition-root entry for one namespaced operation. */
export interface ProviderLink<
  Params,
  Prepared extends PreparedAsset,
  Output extends BuiltAsset,
  Plan extends ProviderData,
> {
  /** Exact immutable metadata manifest that authorizes this operation. */ readonly pin: PackPin;
  /** Qualified name also declared by the catalog provider symbol. */ readonly id: QualifiedSymbol;
  /** @param input - Canonical data from the coordinator. @returns Provider-native validated parameters. */
  readonly params: (input: ProviderData) => Params;
  /** @param input - Detached SDK recipe. @returns Validated specialized preparation, including late restore. */
  readonly prepared: (input: PreparedAsset) => Prepared;
  /** @returns Trusted stateless class instance for the work realm. */
  readonly create: () => Provider<Params, Prepared, Output, Plan>;
}

/** Erased operation with closures that still check its provider-specific types. */
export interface InstalledProvider {
  /** Manifest pin of the trusted registration. */ readonly pin: PackPin;
  /** Qualified operation symbol. */ readonly id: QualifiedSymbol;
  /** @returns A typed-data facade for the linked instance, acquired only when needed. */ readonly open: () => AssetOperation;
}

/** Runtime-facing operation after resolving trusted metadata and class. */
export interface AssetOperation {
  /** @param input - Bounded provisional input. @param control - Worker-local controls. @returns Optional declarative plan. */
  plan?(
    input: ProviderInput<ProviderData>,
    control: ProviderControl,
  ): Promise<ProviderResult<ProviderData>>;
  /** @param input - Bounded data-only parameters. @param control - Worker-local controls. @returns Candidate prepare result. */
  prepare(
    input: ProviderInput<ProviderData>,
    control: ProviderControl,
  ): Promise<ProviderResult<PreparedAsset>>;
  /** @param input - Checked prepared demand. @param control - Worker-local controls. @returns Candidate buffer result. */
  build(
    input: BuildRequest<PreparedAsset>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>>;
}

/**
 * Hide implementation-specific types behind the registered codecs, without
 * casting unknown data to a concrete provider's inputs. Registration is
 * inert. The factory runs only when the authorized operation is opened.
 * @param link - Exact statically linked provider metadata, codecs and trusted factory.
 * @returns Runtime installation record for the composition root.
 */
export function linkAssetProvider<
  P,
  R extends PreparedAsset,
  O extends BuiltAsset,
  Plan extends ProviderData,
>(link: ProviderLink<P, R, O, Plan>): InstalledProvider {
  const { id, params, prepared, create } = link;
  return Object.freeze({
    id,
    pin: Object.freeze({ ...link.pin }),
    open: (): AssetOperation => {
      const provider = create();
      const plan = provider.plan?.bind(provider);
      return Object.freeze({
        ...(plan === undefined
          ? {}
          : {
              plan: async (input: ProviderInput<ProviderData>, control: ProviderControl) =>
                await plan({ ...input, params: params(input.params) }, control),
            }),
        prepare: async (input: ProviderInput<ProviderData>, control: ProviderControl) =>
          await provider.prepare({ ...input, params: params(input.params) }, control),
        build: async (input: BuildRequest<PreparedAsset>, control: ProviderControl) =>
          await provider.build({ ...input, prepared: prepared(input.prepared) }, control),
      });
    },
  });
}
