import { ContractFault, type Catalog } from "@scenurgy/contracts";

/** @param active - Current linked installation. @param stock - Baseline of the same host.
 * @param setting - Host-selected context, never a value from model output.
 * @returns Public extension headlines for the first, cheap prompt. The baseline stays
 * local so a second request can narrow only extensions and keep the host grammar.
 * A provider-only addition has no new editable vocabulary and needs no advertisement. */
export async function promptExtensions(active: Catalog, stock: Catalog, setting: string) {
  if (active.lock === stock.lock) return;
  const byPack = new Map<string, string[]>();
  let cursor: string | undefined;
  // The overview reads metadata only. Keep a separate bounded discovery pass so it can
  // summarise installations larger than the detailed wire budget without truncation.
  for (let i = 0; i < 8; i++) {
    const page = await active.discover({ setting }, { limit: 100, ...(cursor && { cursor }) });
    for (const symbol of page.symbols) {
      if (symbol.kind === "provider" || symbol.kind === "setting") continue;
      const owner = symbol.id.slice(0, symbol.id.indexOf(":"));
      if (stock.packPin(owner)) continue;
      const labels = byPack.get(owner) ?? [];
      if (!labels.includes(symbol.label)) labels.push(symbol.label);
      byPack.set(owner, labels);
    }
    cursor = page.next;
    if (!cursor) break;
  }
  if (cursor)
    throw new ContractFault("BudgetExceeded", "/catalog", "Extension overview incomplete");
  if (!byPack.size) return;
  return { stock, lock: active.lock, packs: Object.fromEntries(byPack) };
}
