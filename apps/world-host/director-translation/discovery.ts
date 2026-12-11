import type { RuleGuide } from "@scenurgy/generation/planning";
import { ContractFault } from "@scenurgy/contracts";
import type { Catalog, GenerationGateway, SymbolDefinition } from "@scenurgy/contracts";

/** @param gateway - The same admission service used by the active player installation.
 * @param catalog - Independently retained lock. @param coordinates - Host-selected context.
 * @param signal - Shared request lifetime. @param notes - Descriptions for eligible symbols only.
 * @param guide - Inert metadata for this installation, never a vocabulary grant.
 * @returns Complete vocabulary or an explicit discovery failure before contacting a provider. */
export async function discoverTerms(
  gateway: GenerationGateway,
  catalog: Catalog,
  coordinates: { readonly catalog: string; readonly setting: string },
  signal: AbortSignal,
  notes?: Readonly<Record<string, string>>,
  guide?: RuleGuide,
) {
  const symbols: SymbolDefinition[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 8; i++) {
    signal.throwIfAborted();
    const found = await gateway.admit({
      schemaVersion: 1,
      op: "Catalog.Discover",
      ...coordinates,
      limit: 32,
      ...(cursor ? { cursor } : {}),
    });
    if (
      found.kind !== "Discovery" ||
      found.page.lock !== catalog.lock ||
      found.page.setting !== coordinates.setting
    )
      throw new ContractFault("PackageUnavailable", "/catalog", "Discovery lock changed");
    // Providers are selected by the host. They cannot be referenced in prompt edits.
    symbols.push(...found.page.symbols.filter((symbol) => symbol.kind !== "provider"));
    cursor = found.page.next;
    if (!cursor) break;
  }
  if (cursor || symbols.length > 128)
    throw new ContractFault(
      "BudgetExceeded",
      "/catalog",
      "Incomplete discovery; narrow the installation",
    );
  // The typed guide can link to operations outside a particular setting. Only IDs that
  // survived this discovery can enter the prompt. Do not serialize source paths, formal
  // bindings, solver IR or provider information through a descriptive side channel.
  const visible = new Map(symbols.map((s) => [s.id, s.kind]));
  return symbols.map((symbol) => {
    const rule = symbol.kind === "rule" ? guide?.[symbol.id] : undefined;
    const usage = notes && Object.hasOwn(notes, symbol.id) ? notes[symbol.id] : undefined;
    if (!rule || rule.id !== symbol.id) return usage ? { ...symbol, usage } : symbol;
    // Keep the complete rule name and formal links once. Long per-rule explanatory
    // prose belongs in the explorer. Explicit operand notes still reach the model.
    const triggers = rule.triggers.filter((id) => visible.get(id) === "operation");
    return {
      ...symbol,
      label: rule.name,
      ...(usage && { usage }),
      policy: [
        triggers,
        rule.types.filter((id) => visible.get(id) === "type"),
        rule.operations.filter((id) => visible.get(id) === "operation" && !triggers.includes(id)),
      ],
    };
  });
}
