import { ContractFault } from "@scenurgy/contracts";
import { formRequest } from "./creation";
import { worldMessages } from "./world-prompt";

/** Public authoring affordances only, never a draft, capability or private grant. */
interface PublicForm {
  readonly title: string;
  readonly hint: string;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly extensions?: Readonly<Record<string, readonly string[]>>;
}
/** One registration owns both the exact selected page and its optional overview. */
interface Entry {
  readonly form: PublicForm;
  /** The codec may offer an explicit, shorter way to author common demands.
   * It must never be inferred by clipping a detailed guide mid-constraint. */
  readonly overview?: PublicForm;
}

const encoder = new TextEncoder();
/** @param value - JSON data as sent by the transport.
 * @returns Serialized byte count, including escapes and multibyte characters. */
const size = (value: unknown) => encoder.encode(JSON.stringify(value)).length;
const fullPage = 8 * 1024;
const messageLimit = 10_000;

/** @param prompt - The exact, unmodified user text; never clip it to fit.
 * @param installed - The already allowed recipients of this automatic request.
 * @returns A first page plus local lookup state. Each tool remains addressable.
 * A deferred tool can obtain the original selected form on the same deadline,
 * not a second merged schema or a model-supplied lookup URL. */
export function discoverForms(prompt: string, installed: Readonly<Record<string, Entry>>) {
  const entries = Object.entries(installed);
  const complete = Object.fromEntries(entries.map(([id, entry]) => [id, entry.form]));
  // Explicitly selected forms have a different contract: only the
  // established host wire and request validation budgets apply.
  if (entries.length === 1)
    return { input: formRequest(prompt, complete), deferred: new Set<string>() };
  /** @param forms - Candidate public descriptors, in installation order.
   * @param deferred - Local-only set of forms that can be expanded once.
   * @returns The exact authorized input if it fits, or undefined for a retry
   * with fewer full guides. No provider is contacted to measure a page. */
  function fit(forms: Readonly<Record<string, PublicForm>>, deferred: ReadonlySet<string>) {
    // A large installation can exceed the relay budget before disclosure.
    // Never try to encode the unscoped copy with relaxed wire limits.
    if (size(forms) > messageLimit) return;
    const input = formRequest(prompt, forms);
    if (size(worldMessages(input)) < messageLimit) return { input, deferred };
    return;
  }
  const direct = fit(complete, new Set<string>());
  if (direct) return direct;

  // Preserve every extension namespace AND public label. Avoid sending every
  // independent numeric panel and duplicate compound grammar beside them.
  // Reserve one third of a page for independent tools; when the extension
  // index itself occupies a full page, ask its codec for a tighter grammar.
  const primary = entries.filter(([, e]) => e.form.extensions);
  const large = size(Object.fromEntries(primary.map(([id, e]) => [id, e.form]))) > fullPage;
  const rows = new Map<string, PublicForm>();
  const deferred = new Set<string>();
  const upgrades: { id: string; cost: number; form: PublicForm; index: PublicForm }[] = [];
  for (const [id, entry] of entries) {
    const { form } = entry;
    if (form.extensions) {
      const short = large ? entry.overview : undefined;
      rows.set(id, short ?? form);
      if (short) deferred.add(id);
      continue;
    }
    // The header and the actual field IDs are public, so a known keyed
    // answer can still be admitted immediately by its original encoder.
    const index = {
      title: form.title,
      hint: "catalog for " + Object.keys(form.fields).join(","),
      fields: {},
    };
    rows.set(id, index);
    deferred.add(id);
    upgrades.push({ id, cost: size(form) - size(index), form, index });
  }
  const budget = large ? fullPage / 4 : fullPage / 3;
  let bytes = size(Object.fromEntries([...rows].filter(([, e]) => !e.extensions)));
  // Order by incremental cost, with an explicit stable tie-break independent
  // of pack registration or asynchronous descriptor completion order.
  upgrades.sort((a, b) => a.cost - b.cost || (a.id < b.id ? -1 : 1));
  let promoted = 0;
  for (const upgrade of upgrades) {
    if (bytes + upgrade.cost > budget) break;
    bytes += upgrade.cost;
    rows.set(upgrade.id, upgrade.form);
    deferred.delete(upgrade.id);
    promoted++;
  }
  // Price the actual escaped provider messages, not JavaScript string
  // length. Roll back whole promotions only, never individual choices.
  for (;;) {
    const value = fit(Object.fromEntries(rows), deferred);
    if (value) return value;
    const previous = upgrades[--promoted];
    if (!previous) break;
    rows.set(previous.id, previous.index);
    deferred.add(previous.id);
  }
  throw new ContractFault(
    "BudgetExceeded",
    "/forms",
    "Choose a single World type for this description",
  );
}
