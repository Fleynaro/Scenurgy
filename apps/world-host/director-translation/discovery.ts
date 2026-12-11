import { ContractFault } from "@scenurgy/contracts";
import type { Catalog, GenerationGateway, SymbolDefinition } from "@scenurgy/contracts";

/** @param gateway - The same admission service used by the active player installation.
 * @param catalog - Independently retained lock. @param coordinates - Host-selected context.
 * @param signal - Shared request lifetime. @param notes - Descriptions for eligible symbols only.
 * @returns Complete vocabulary or an explicit discovery failure before contacting a provider. */
export async function discoverTerms(
  gateway: GenerationGateway,
  catalog: Catalog,
  coordinates: { readonly catalog: string; readonly setting: string },
  signal: AbortSignal,
  notes?: Readonly<Record<string, string>>,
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
  return symbols.map((symbol) => {
    return notes && Object.hasOwn(notes, symbol.id)
      ? { ...symbol, usage: notes[symbol.id] }
      : symbol;
  });
}
