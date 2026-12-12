import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type {
  InstalledLayoutCapability,
  InstalledLayoutRegistryOptions,
} from "@scenurgy/generation";
import { installGenerationPacks, type GenerationPack } from "@scenurgy/generation/installation";
import { installedPackModules } from "./installed-packs";

/** A trusted host can compose installed packs or supply a measured worker port.
 * A layout deployment does not add new executable assets or semantic programs. */
export type LayoutDeployment = Pick<GenerationPack, "id" | "requires"> &
  Required<Pick<GenerationPack, "layouts">>;

const bundled = Object.values(
  import.meta.glob<LayoutDeployment>("./*.deployment.ts", { import: "default" }),
);

/**
 * @param additional - Optional lazy deployment modules from this host, never a command or save.
 * @returns An aggregate host factory. Neither registration nor a single-recipient player
 * session loads the other deployments. Only an explicit aggregate open resolves the table.
 */
export function deploymentHost(additional: readonly (() => Promise<LayoutDeployment>)[] = []) {
  const sources = [...bundled, ...additional];
  /**
   * @param options - Shared parent diagnostics for dispatch.
   * @param additions - Already verified host links, including per-session worker operations.
   * @returns One exact-lock registry. No registration has priority over another.
   */
  return async function open(
    options: InstalledLayoutRegistryOptions = {},
    additions: readonly InstalledLayoutCapability[] = [],
  ) {
    const links = additions.map(({ catalog, open }) => ({ catalog, open }));
    const deployments = await Promise.all(sources.map((load) => load()));
    // A manifest may intentionally have no layouts. A deployment may not:
    // erased TypeScript types cannot validate a newly discovered default export.
    for (const entry of deployments)
      if (typeof entry.layouts !== "function") throw Error("Invalid layout deployment");
    // Validate all names and prerequisites together before invoking any layouts().
    // Keep this graph local: the asset and policy installations are not extended.
    const graph = installGenerationPacks([...installedPackModules, ...deployments]);
    return new InstalledLayoutRegistry([...(await graph.layouts()), ...links], options);
  };
}

/** Shipped aggregate delivery. Unlinked locks stay unsupported, including legacy scenes. */
export const installedWorldGeneration = deploymentHost();
