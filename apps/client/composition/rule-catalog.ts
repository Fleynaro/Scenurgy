import type { Catalog } from "@scenurgy/contracts";
import type { RuleGuide, RuleInspection, RuleProjection } from "@scenurgy/generation/planning";
import { installedPackModules, installation } from "./installed-packs";

/** @param metadata - Verified edition, including independently installed extensions.
 * @param setting - Host-authorized setting.
 * @param registry - Same trusted modules used to activate this catalog.
 * @returns Every contributing pack in registration order. Missing readback leaves a
 * discoverable manifest, never an invented executable definition or provider binding. */
export async function inspectInstalledRules(
  metadata: Catalog,
  setting: string,
  registry: Pick<typeof installation, "packs" | "semantics"> = installation,
): Promise<RuleInspection[]> {
  const [readbacks, extensions] = await Promise.all([
    Promise.all(registry.packs.map((pack) => pack.inspect?.(metadata, setting))),
    registry.semantics(setting),
  ]);
  return [...readbacks, ...extensions.map((link) => link.project(metadata))].filter(
    (readback) => readback !== undefined,
  );
}

/** @param projections - Trusted readbacks for exactly one setting and lock.
 * @returns Authored metadata by qualified ID. Ambiguity is an installation error and cannot
 * be settled by the order in which modules were loaded. The gateway still controls visibility. */
export function mergeRuleGuides(projections: readonly RuleProjection[]): RuleGuide {
  const byId = new Map<string, RuleGuide[string]>();
  for (const { guide } of projections) {
    for (const [id, entry] of Object.entries(guide ?? {})) {
      if (entry.id !== id || byId.has(id)) throw Error("Ambiguous rule metadata for " + id);
      byId.set(id, entry);
    }
  }
  return Object.fromEntries(byId);
}

/** @param metadata - Verified active catalog. @param setting - Active setting.
 * @returns Inert descriptions for explicit Director translation. Excludes retained editions,
 * standalone templates, program bodies, workers and execution diagnostics. */
export async function installedRuleGuide(metadata: Catalog, setting: string) {
  return mergeRuleGuides(await inspectInstalledRules(metadata, setting));
}

/** @returns Headless catalog projections for host-linked reference settings, plus standalone
 * pack exports without a lock. Neither can add a symbol to the active player installation. */
export async function referenceRuleCatalogs() {
  const references = (
    await Promise.all(installedPackModules.map((pack) => pack.references?.() ?? []))
  ).flat();
  return {
    catalogs: references.filter((r) => "setting" in r),
    templates: references.filter((r) => "definitions" in r),
  };
}
