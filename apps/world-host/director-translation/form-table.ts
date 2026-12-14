/** Compact display only. The host's original request and accepted reply schema
 * never acquire positional fields. A future field with unfamiliar metadata uses
 * the long form for the entire message, not a lossy subset of its properties. */
type Input = Record<string, unknown>;
const record = (value: unknown): value is Input =>
  !!value && !Array.isArray(value) && typeof value === "object";
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry: unknown) => typeof entry === "string");

/** @param value - One strictly decoded UI field. Numbers use string defaults
 * in the player; never round unknown numeric source tokens on this path.
 * @returns Only recognized field descriptors with their entire vocabulary. */
function field(value: unknown) {
  if (!record(value)) return;
  const count = Object.keys(value).length;
  const { label, options, number, required, object } = value;
  if (count === 2 && required === true && typeof object === "string") return object;
  if (count !== 3 || typeof label !== "string" || typeof value.default !== "string") return;
  if (number === true) return [label, value.default];
  if (strings(options)) return [label, value.default, options];
  return undefined;
}
const legend =
  "Form=[title,hint,fields,extensions?]. Field=[label,default,options?] (numeric without options) or a required object's guide string.";
/** @param data - Decoded compact request. @param input - Original relay bytes.
 * @returns A reversible key table only for large multi-form requests and only if it
 * saves provider request bytes including the extra notation guide. */
export function formTable(data: Input, input: string) {
  if (
    data.kind !== "world" ||
    typeof data.prompt !== "string" ||
    !record(data.forms) ||
    Object.keys(data).length !== 3
  )
    return;
  // Only all-tools discovery can benefit from sharing a descriptor legend.
  // A selected-only form keeps its exact existing provider text.
  if (Object.keys(data.forms).length < 2) return;
  const utf8 = new TextEncoder();
  // A long multilingual description can push discovery across the budget
  // even when the installed controls alone are small. Measure the exact
  // relay once, without reserializing the form tree to estimate its size.
  if (utf8.encode(input).length <= 8 * 1024) return;
  const forms = new Map<string, unknown[]>();
  for (const [name, entry] of Object.entries(data.forms)) {
    if (!record(entry)) return;
    const { title, hint, fields, extensions } = entry;
    if (typeof title !== "string" || typeof hint !== "string" || !record(fields)) return;
    if (
      extensions !== undefined &&
      (!record(extensions) || !Object.values(extensions).every(strings))
    )
      return;
    if (Object.keys(entry).length !== (extensions ? 4 : 3)) return;
    const controls = new Map<string, unknown>();
    for (const [id, spec] of Object.entries(fields)) {
      const descriptor = field(spec);
      if (descriptor === undefined) return;
      controls.set(id, descriptor);
    }
    forms.set(name, [
      title,
      hint,
      Object.fromEntries(controls),
      ...(extensions ? [extensions] : []),
    ]);
  }
  const content = JSON.stringify({ ...data, forms: Object.fromEntries(forms) });
  // At the provider boundary both content fields are strings within another
  // JSON document. Count those escapes too, not just the visible form text.
  const cost = (text: string) => utf8.encode(JSON.stringify(text)).length;
  return cost(content) + cost(legend) < cost(input) ? { content, legend } : undefined;
}
