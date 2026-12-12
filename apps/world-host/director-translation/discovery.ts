import type { RuleGuide } from "@scenurgy/generation/planning";
import { ContractFault } from "@scenurgy/contracts";
import type { Catalog, GenerationGateway, SymbolDefinition } from "@scenurgy/contracts";

// Scope and UTF-8 document/node limits still apply. Providers are not editable
// entries. Ordinary stock, districts and independent asset packs must coexist
// without silently omitting any of their public operations.
export const maxTranslationSymbols = 192;

/** @param gateway - The same admission service used by the active player installation.
 * @param catalog - Independently retained lock. @param coordinates - Host-selected context.
 * @param signal - Shared request lifetime. @param notes - Descriptions for eligible symbols only.
 * @param guide - Inert metadata for this installation, never a vocabulary grant.
 * @param selection - Explicit extension subset. Only narrows a verified active lock.
 * @returns Complete vocabulary or an explicit discovery failure before contacting a provider. */
export async function discoverTerms(
  gateway: GenerationGateway,
  catalog: Catalog,
  coordinates: { readonly catalog: string; readonly setting: string },
  signal: AbortSignal,
  notes?: Readonly<Record<string, string>>,
  guide?: RuleGuide,
  selection?: { stock: Catalog; packs: readonly string[] },
) {
  const symbols: SymbolDefinition[] = [];
  const requested = new Set(selection?.packs);
  const remaining = new Set(requested);
  let cursor: string | undefined;
  for (let i = 0; i < 8; i++) {
    signal.throwIfAborted();
    const found = await gateway.admit({
      schemaVersion: 1,
      op: "Catalog.Discover",
      ...coordinates,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    if (
      found.kind !== "Discovery" ||
      found.page.lock !== catalog.lock ||
      found.page.setting !== coordinates.setting
    )
      throw new ContractFault("PackageUnavailable", "/catalog", "Discovery lock changed");
    // Providers are selected by the host. They cannot be referenced in prompt edits.
    for (const symbol of found.page.symbols) {
      if (symbol.kind === "provider") continue;
      const owner = symbol.id.slice(0, symbol.id.indexOf(":"));
      if (selection && !selection.stock.packPin(owner)) {
        if (!requested.has(owner)) continue;
        if (symbol.kind !== "setting") remaining.delete(owner);
      }
      symbols.push(symbol);
    }
    cursor = found.page.next;
    if (!cursor) break;
  }
  if (cursor || symbols.length > maxTranslationSymbols)
    throw new ContractFault(
      "BudgetExceeded",
      "/catalog",
      "Incomplete discovery; narrow the installation",
    );
  if (remaining.size) throw new ContractFault("UnknownVocabulary", "/packs", "Unknown extension");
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
      ...(requested.has(symbol.id.split(":")[0] ?? "") && { description: rule.description }),
      ...(usage && { usage }),
      policy: [
        triggers,
        rule.types.filter((id) => visible.get(id) === "type"),
        rule.operations.filter((id) => visible.get(id) === "operation" && !triggers.includes(id)),
      ],
    };
  });
}
