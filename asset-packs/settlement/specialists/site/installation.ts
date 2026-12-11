import type { SiteSurveySpecialist } from "../../site/assessment";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  loadCatalog,
} from "@scenurgy/contracts";
import type { Catalog, PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { defaultSiteStock, siteStockRegistry } from "../../builders/site/stock";
import type { SiteStockRecipe, SiteStockRegistry } from "../../builders/site/stock";
import { sitePedestrian } from "../../site/model";
import { usePorts } from "../../site/contact";
import { siteStock, siteUses } from "../../semantics/site-stock";
import { siteRules, siteSymbols, siteUsage } from "../../semantics/site";

/** A linked constructor and readback. The author increments this edition whenever either
 * algorithm changes. Functions stay inside the trusted host or worker. */
export interface SiteProviderLink extends SiteStockRecipe {
  readonly version: string;
  readonly verify: NonNullable<SiteStockRecipe["verify"]>;
}
/** One independently installed package. Its symbols and physical descriptors contribute to
 * the catalog lock. The host never imports code named by director data or an archive. */
export interface SiteProviderPack {
  readonly namespace: string;
  readonly version: string;
  readonly symbols: readonly SymbolDefinition[];
  readonly recipes: readonly SiteProviderLink[];
  /** Independent geometry obligations or alternatives for another pack’s operation. */
  readonly assessments?: readonly SiteSurveySpecialist[];
  /** Optional director-facing descriptions, restricted to the package's own symbols. */
  readonly usage?: Readonly<Record<string, string>>;
  /** Any additional exact dependencies besides the stock site vocabulary. */
  readonly dependencies?: readonly PackPin[];
}
export interface SiteInstallation {
  /** Authenticated metadata and the stock vocabulary/terrain package's own recipe pin. */
  readonly metadata: Catalog;
  readonly pin: PackPin;
  readonly usage: Readonly<Record<string, string>>;
  readonly stock: SiteStockRegistry;
}

/** @param manifest - The same serialized document a separate build could deliver.
 * @returns Detached bytes and the digest checked by the public catalog reader. */
async function artifact(manifest: {
  namespace: string;
  version: string;
  dependencies: readonly PackPin[];
  symbols: readonly SymbolDefinition[];
}) {
  const body = { ...manifest, schemaVersion: 1 };
  const bytes = new TextEncoder().encode(canonicalJson(body));
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(body),
  };
  return { bytes, pin };
}
/** @returns Historical site edition. Installing no extensions preserves its original lock. */
async function foundation() {
  const hash = await canonicalHash({
    rules: siteRules,
    stock: siteStock,
    uses: siteUses,
    ports: usePorts,
    pedestrian: sitePedestrian,
    construction: 4,
  });
  return artifact({
    namespace: "site",
    version: "1.4.0-" + hash,
    dependencies: [],
    symbols: siteSymbols,
  });
}
let base: ReturnType<typeof foundation> | undefined;

/** @param paths - Independently delivered trusted link modules. Caller order is immaterial.
 * @returns An immutable host/worker installation, bound to all manifests, physical dimensions
 * and implementation editions. Foreign providers can realize an existing concrete output.
 * A declaration without its exact physical link cannot acquire permission to publish. */
export async function installSiteProviders(
  paths: readonly SiteProviderPack[],
): Promise<SiteInstallation> {
  const fault = (message: string): never => {
    throw new ContractFault("InvalidAsset", "/site/installation", message);
  };
  if (
    paths.length > 32 ||
    paths.reduce((n, p) => n + p.recipes.length, defaultSiteStock.rows.length) > 64
  )
    throw new ContractFault(
      "BudgetExceeded",
      "/site/installation",
      "Site package or offer limit exceeded",
    );
  const extensions = [...paths]
    .sort((a, b) => (a.namespace < b.namespace ? -1 : a.namespace > b.namespace ? 1 : 0))
    .map((p) => ({
      ...freezeData({
        namespace: p.namespace,
        version: p.version,
        symbols: p.symbols,
        usage: p.usage ?? {},
        dependencies: p.dependencies ?? [],
      }),
      assessments: [...(p.assessments ?? [])].sort((a, b) =>
        a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
      ),
      recipes: p.recipes.map((row) =>
        Object.freeze({ ...row, services: Object.freeze([...row.services]) }),
      ),
    }));
  const core = await (base ??= foundation());
  const artifacts = [core];
  const recipes: SiteStockRecipe[] = [...defaultSiteStock.rows];
  const usage: Record<string, string> = { ...siteUsage };
  for (const p of extensions) {
    const ns = p.namespace + ":";
    for (const key of Object.keys(p.usage))
      if (!p.symbols.some((s) => s.id === key)) fault("Unregistered site usage metadata");
    Object.assign(usage, p.usage);
    // Data-only descriptors capture the physical preconditions as well as the exact
    // implementation version. A new envelope or verification edition changes the lock.
    const descriptors = p.recipes.map(({ build, verify, ...row }) => {
      if (
        !row.provider.startsWith(ns) ||
        !row.form.startsWith(ns) ||
        !row.version ||
        (row.serviceCapacity !== undefined &&
          (!Number.isSafeInteger(row.serviceCapacity) || row.serviceCapacity < 0)) ||
        typeof build !== "function" ||
        typeof verify !== "function" ||
        [row.width, row.depth].some((n) => !Number.isInteger(n) || n < 1 || n > 9 || n % 2 !== 1) ||
        !Number.isInteger(row.floors) ||
        !Number.isInteger(row.maxFloors) ||
        row.floors < 1 ||
        row.floors > row.maxFloors ||
        row.maxFloors > 12
      )
        fault("Invalid site implementation declaration");
      return row;
    });
    const seen = new Set<string>();
    const assessments = p.assessments.map(({ id, version, description, project }) => {
      if (
        !id.startsWith(ns) ||
        !version.trim() ||
        !description.trim() ||
        typeof project !== "function" ||
        seen.has(id)
      )
        fault("Invalid physical assessment");
      seen.add(id);
      return { id, version, description };
    });
    const version =
      p.version +
      "-" +
      (await canonicalHash({
        recipes: descriptors,
        usage: p.usage,
        ...(assessments.length && { assessments }),
      }));
    artifacts.push(
      await artifact({
        namespace: p.namespace,
        version,
        symbols: p.symbols,
        dependencies: [core.pin, ...p.dependencies],
      }),
    );
    recipes.push(...p.recipes);
  }
  const metadata = await loadCatalog(
    artifacts.map((a) => a.pin),
    {
      read: (pin) => Promise.resolve(artifacts.find((a) => a.pin.digest === pin.digest)?.bytes),
    },
  );
  const context = { setting: "site:setting" };
  for (const p of extensions) {
    for (const row of p.recipes) {
      if (
        !metadata
          .resolve(row.provider, "provider", context, "/site/provider")
          .outputs?.includes(row.type) ||
        row.services.some(
          (t) =>
            !metadata.isSubtype(row.type, metadata.resolve(t, "type", context, "/site/service").id),
        ) ||
        (row.design !== undefined &&
          metadata.resolve(row.design, "design", context, "/site/design").design?.type !== row.type)
      )
        fault("Site link differs from its provider or service declaration");
    }
    for (const provider of p.symbols.filter((s) => s.kind === "provider"))
      if (
        !provider.outputs?.every((type) =>
          p.recipes.some((r) => r.provider === provider.id && r.type === type),
        )
      )
        fault("Missing constructor for a declared site output");
  }
  return Object.freeze({
    metadata,
    pin: core.pin,
    usage: Object.freeze(usage),
    stock: siteStockRegistry(
      recipes,
      extensions.flatMap((p) => p.assessments),
    ),
  });
}
let edition: Promise<SiteInstallation> | undefined;
/** @returns Cache of the standard trusted set. Explicit installations have no shared mutable registry. */
export function installedSite(): Promise<SiteInstallation> {
  return (edition ??= installSiteProviders([]));
}
