import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  loadCatalog,
  parseDurableId,
  parseLocalId,
} from "@scenurgy/contracts";
import type { Catalog, DurableId, PackPin, SymbolDefinition } from "@scenurgy/contracts";
import type { ContactRenderLayers } from "@scenurgy/generation";
import type { ConstructiveRule } from "@scenurgy/solver";
import {
  accessGoals,
  accessGoalSymbols,
  accessPolicySymbols,
  accessPrograms,
} from "../../semantics/access";
import { accessPolicyIds } from "../../semantics/access-vocabulary";
import { siteGroundProfile } from "../../reference-surveys/terraced-reach";
import {
  realizeSpanningDeck,
  realizeSupportedPavement,
  spanningDeckAccessVersion,
  supportedPavementAccessVersion,
} from "./geometry";
import type { AccessObserver, AccessPassage, AccessResult, AccessSurvey } from "./geometry";

/** Trusted linkage for one constructive algorithm. Discovery metadata supplies eligibility.
 * The algorithm must independently verify its implementation-specific material and contact geometry. */
export interface AccessProviderLink {
  /** Qualified provider and authored design symbols in the link's own manifest. */
  readonly id: string;
  readonly design: string;
  /** Immutable edition of the constructive algorithm and its physical readback contract. */
  readonly version: string;
  /** Predicate effects advertised by this edition. Meeting a goal requires actual evidence. */
  readonly capabilities: readonly string[];
  /** @param passage - Bounded axis, clear width and envelope. @param survey - Observed land and water.
   * @param signal - Cooperative cancellation. @param observe - Optional diagnostics only.
   * @returns Independently read implementation geometry or a classified local refusal. */
  readonly realize: (
    passage: AccessPassage,
    survey: AccessSurvey,
    signal?: AbortSignal,
    observe?: AccessObserver,
  ) => AccessResult<ContactRenderLayers>;
}

/** An independently packaged metadata artifact and its realm-local trusted implementation links. */
export interface AccessProviderPack {
  readonly pin: PackPin;
  readonly bytes: Uint8Array;
  readonly links: readonly AccessProviderLink[];
}

/** One verified catalog and its finite fresh-offer identities. No mutable World state is retained. */
export interface AccessInstallation {
  readonly catalog: string;
  readonly metadata: Catalog;
  readonly providers: readonly InstalledAccessProvider[];
  /** Pinned constructive policy for this exact lock; empty for the historical access edition. */
  readonly goals: readonly ConstructiveRule[];
}

/** A linked provider and its authorized fresh identity and catalog output type. */
interface InstalledAccessProvider extends AccessProviderLink {
  readonly owner: DurableId;
  readonly outputType: string;
}

/** @param link - Trusted implementation registration.
 * @returns Digest for the extension's declared design artifact; a changed recipe/effect needs a new lock. */
export function accessProviderArtifact(
  link: Pick<AccessProviderLink, "id" | "design" | "version" | "capabilities">,
) {
  return canonicalHash({
    provider: link.id,
    design: link.design,
    version: link.version,
    capabilities: [...link.capabilities].sort(),
  });
}

export const accessProofProfile = freezeData({
  version: "scenurgy:access-proof/v1",
  minimumWidthMm: 3000,
  wetDepthMm: 1000,
});
/** Host-linked capability implementations. The domain rule program never imports this table. */
const builtins = [
  {
    id: "paving",
    type: "access:level-surface",
    version: supportedPavementAccessVersion,
    capabilities: [accessPolicyIds.support],
    realize: realizeSupportedPavement,
  },
  {
    id: "span",
    type: "access:spanning-surface",
    version: spanningDeckAccessVersion,
    capabilities: [accessPolicyIds.support, accessPolicyIds.crossing],
    realize: realizeSpanningDeck,
  },
] as const;
const providerId = (id: string) => "access:provider-" + id;

/** @returns The historical manifest bytes and digest. An extension depends on this exact pin. */
async function baseManifest() {
  const symbols: SymbolDefinition[] = [
    ...accessPolicySymbols,
    ...builtins.flatMap((l) => [
      {
        id: providerId(l.id),
        kind: "provider" as const,
        label: l.type,
        outputs: [accessPolicyIds.passage],
      },
      {
        id: l.type,
        kind: "design" as const,
        label: l.type,
        design: { type: accessPolicyIds.passage, edition: "v1" },
      },
    ]),
  ];
  const rulePin = accessPrograms(parseLocalId("owner", ""));
  const artifact = await canonicalHash({
    profile: accessProofProfile,
    terrain: siteGroundProfile,
    rulePin,
    links: builtins.map(({ id, type, version, capabilities }) => ({
      id,
      type,
      version,
      capabilities,
    })),
  });
  const manifest = {
    namespace: "access",
    version: "1.0.0",
    schemaVersion: 1,
    dependencies: [],
    symbols,
  };
  // Metadata pins the normalized program and all linked physical recipe editions.
  const configured = {
    ...manifest,
    symbols: manifest.symbols.map((s) =>
      s.design ? { ...s, design: { ...s.design, artifactDigest: artifact } } : s,
    ),
  };
  const digest = await canonicalHash(configured);
  const bytes = new TextEncoder().encode(canonicalJson(configured));
  return { pin: { namespace: manifest.namespace, version: manifest.version, digest }, bytes };
}

// Both default catalog editions depend on exactly the same immutable base bytes.
let baseArtifact: ReturnType<typeof baseManifest> | undefined;

/** @param dependency - Exact access vocabulary and physical policy installed in this catalog.
 * @returns The ordinary data-only manifest. Hashing the executable rule data into its version
 * makes a changed prerequisite, slot or relation produce a distinct catalog lock. */
async function goalManifest(dependency: PackPin) {
  const manifest = {
    namespace: "ingress",
    version: "1.0.0-" + (await canonicalHash(accessGoals)),
    schemaVersion: 1,
    dependencies: [dependency],
    symbols: accessGoalSymbols,
  };
  return {
    pin: {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    },
    bytes: new TextEncoder().encode(canonicalJson(manifest)),
  };
}

/** @param extensions - Independent manifest bytes and trusted executable registrations, in any order.
 * @param includeGoals - Install the separately pinned constructive policies for scope and area goals.
 * @returns Immutable access installation. Invalid or mismatched manifests/links fail before a World opens.
 * @throws ContractFault for an ambiguous, out-of-budget or improperly linked installation. */
export async function installAccessProviders(
  extensions: readonly AccessProviderPack[],
  includeGoals = false,
): Promise<AccessInstallation> {
  // These are the finite per-attempt provider and catalog limits. Check before copying data or awaiting I/O.
  if (
    extensions.length > 6 ||
    extensions.reduce<number>((total, pack) => total + pack.links.length, builtins.length) > 8
  )
    throw new ContractFault("BudgetExceeded", "/access/providers", "Too many access providers");
  const packs = extensions.map(({ pin, bytes, links }) => {
    if (bytes.byteLength > 1024 * 1024)
      throw new ContractFault(
        "BudgetExceeded",
        "/access/manifest",
        "Access manifest exceeds byte limit",
      );
    return {
      pin: { ...pin },
      bytes: new Uint8Array(bytes),
      links: links.map((link) => {
        if (!link.version || !link.capabilities.length || link.capabilities.length > 128)
          throw new ContractFault(
            "InvalidAsset",
            "/access/link",
            "Missing or oversized access implementation declaration",
          );
        return Object.freeze({ ...link, capabilities: Object.freeze([...link.capabilities]) });
      }),
    };
  });
  const base = await (baseArtifact ??= baseManifest());
  const artifacts = [base, ...packs];
  if (includeGoals) artifacts.push(await goalManifest(base.pin));
  const metadata = await loadCatalog(
    artifacts.map(({ pin }) => pin),
    {
      read: (pin) => Promise.resolve(artifacts.find((a) => a.pin.digest === pin.digest)?.bytes),
    },
  );
  const providers: InstalledAccessProvider[] = builtins.map((b) =>
    Object.freeze({
      id: providerId(b.id),
      design: b.type,
      version: b.version,
      capabilities: Object.freeze([...b.capabilities]),
      realize: b.realize,
      owner: parseDurableId("access:passage-" + b.id, ""),
      outputType: accessPolicyIds.passage,
    }),
  );
  const context = { setting: accessPolicyIds.setting };
  const eligible = new Set(
    metadata.providersForType(accessPolicyIds.passage, context).map((p) => p.id),
  );
  const linked = new Set(providers.map((p) => p.id));
  for (const pack of packs) {
    for (const link of pack.links) {
      const design = metadata.resolve(link.design, "design", context, "/access/design");
      const prefix = pack.pin.namespace + ":";
      const outputType = design.design?.type;
      if (
        !link.id.startsWith(prefix) ||
        !link.design.startsWith(prefix) ||
        linked.has(link.id) ||
        !eligible.has(link.id) ||
        !outputType ||
        !metadata.isSubtype(outputType, accessPolicyIds.passage) ||
        !metadata
          .resolve(link.id, "provider", context, "/access/provider")
          .outputs?.some((type) => metadata.isSubtype(outputType, type)) ||
        design.design.artifactDigest !== (await accessProviderArtifact(link))
      )
        throw new ContractFault(
          "InvalidAsset",
          "/access/link",
          "Access provider does not match its pinned design",
        );
      for (const op of link.capabilities)
        metadata.resolve(op, "operation", context, "/access/capabilities");
      linked.add(link.id);
      providers.push(
        Object.freeze({ ...link, outputType, owner: parseDurableId(link.id, "/access/owner") }),
      );
    }
  }
  return Object.freeze({
    metadata,
    catalog: metadata.lock,
    providers: Object.freeze(providers),
    goals: includeGoals ? accessGoals : Object.freeze([]),
  });
}
let retention: Promise<AccessInstallation> | undefined;
/** @returns The historical built-in access installation, retaining its exact serialized catalog. */
export const installedAccess = () => (retention ??= installAccessProviders([]));

let goalInstallation: Promise<AccessInstallation> | undefined;
/** @returns The independent goal-driven edition with the same physical provider registrations. */
export const installedGoalAccess = () => (goalInstallation ??= installAccessProviders([], true));
