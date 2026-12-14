import type { ConstraintDraft } from "@scenurgy/contracts";
import { fields, readWire, reject, writeMembers } from "./wire";

/** @param command - A bounded source already admitted by the host.
 * @param ids - Requirement IDs the installed form proposes to own.
 * @param shapes - Proposed geometry IDs, independent of shape-table enumeration order.
 * @param retainedDependencies - Optional trusted form rule that can withhold
 * otherwise editable rows when a dependency is already outside the form. It
 * cannot add editable rows or change their original wire data.
 * @returns A candidate editable subset and a deterministic rejoiner, or no extra input.
 *
 * This is a lossless wire edit, NOT authorization to generate. The caller must first
 * recompile the subset, rejoin and readmit under the original grant and compare the
 * entire hash. Subsequent edits must still pass normal gateway admission. Unrecognised
 * envelope fields are never imported into a new command. Neither object spread nor
 * JSON.stringify is safe for signed decimal operands from a Director source. */
export function linkRequirements(
  command: string,
  ids: ReadonlySet<string>,
  shapes: ReadonlySet<string>,
  retainedDependencies?: (
    rows: readonly ConstraintDraft[],
    editable: ReadonlySet<string>,
  ) => ReadonlySet<string>,
) {
  const source = readWire(command);
  const rows = (wire: ReturnType<typeof readWire>) => {
    if (!Array.isArray(wire.value.constraints))
      return reject("Missing requirements", "/constraints");
    return wire.value.constraints.map((row: unknown, i) => {
      const path = "/constraints/" + String(i);
      const { id, op, args } = fields(row, path);
      if (typeof id !== "string" || typeof op !== "string" || !Array.isArray(args))
        return reject("Missing requirement identity", path);
      return { id, op, node: row as ConstraintDraft, text: wire.encode(row, path) };
    });
  };
  const geometry = (wire: ReturnType<typeof readWire>) =>
    Object.entries(fields(wire.value.shapes ?? {}, "/shapes")).map(
      ([id, node]) => [id, wire.encode(node, "/shapes/" + id)] as const,
    );
  const allRows = rows(source),
    allShapes = geometry(source);
  const withheld = retainedDependencies?.(
    allRows.map((r) => r.node),
    ids,
  );
  const editable = ({ id }: (typeof allRows)[number]) => ids.has(id) && !withheld?.has(id);
  const extra = allRows.filter((r) => !editable(r));
  const independent = allShapes.filter(([id]) => !shapes.has(id));
  const extraKeys = ["rules", "contexts", "overrides"].filter((key) =>
    Object.hasOwn(source.value, key),
  );
  const sections = extraKeys.map(
    (key) => [key, source.encode(source.value[key], "/" + key)] as const,
  );
  if (!extra.length && !independent.length && !sections.length) return;
  // Some editors generate names by position. If a retained predicate refers to such a
  // shape, deleting an earlier item may silently redirect it to a different role while
  // still passing type and scope admission. Track the original role, not a numeric suffix.
  const watched = new Set<string>();
  const scan = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    if ("shape" in node && typeof node.shape === "string" && shapes.has(node.shape))
      watched.add(node.shape);
    for (const value of Object.values(node)) scan(value);
  };
  for (const term of extra) scan(term.node);
  for (const key of extraKeys) scan(source.value[key]);
  const owners = (terms: typeof allRows) => {
    const owned = new Map<string, string>();
    for (const { id, node } of terms) {
      if (!watched.has(id)) continue;
      const [role, shape] = node.args;
      if (
        typeof role === "object" &&
        "ref" in role &&
        typeof shape === "object" &&
        "shape" in shape &&
        shape.shape === id
      )
        owned.set(id, role.ref);
    }
    return owned;
  };
  const expected = owners(allRows.filter(editable));
  const descriptors = [
    ...extra.map(({ id, op, text }) => ({ name: id + " · " + op, text })),
    ...independent.map(([id, text]) => ({ name: "Shape · " + id, text })),
    ...sections.map(([name, text]) => ({ name, text })),
  ];
  const assemble = (
    wire: ReturnType<typeof readWire>,
    terms: typeof allRows,
    drawings: typeof allShapes,
    linked: typeof sections,
  ) => {
    const members = Object.entries(wire.value)
      .filter(([k]) => k !== "constraints" && k !== "shapes" && !extraKeys.includes(k))
      .map(([k, v]) => [k, wire.encode(v, "/" + k)] as const);
    return writeMembers([
      ...members,
      ["constraints", "[" + terms.map((t) => t.text).join(",") + "]"],
      ["shapes", writeMembers(drawings)],
      ...linked,
    ]);
  };
  return {
    descriptors,
    // For read-only presentation, never re-serialize these parsed numeric values.
    additional: extra.map((r) => r.node),
    // This intermediate value is for form projection only. It need not admit by itself:
    // a host's joint contract may reference geometry owned by the additional layer.
    candidate: assemble(
      source,
      allRows.filter(editable),
      allShapes.filter(([id]) => shapes.has(id)),
      [],
    ),
    /** @param generated - A newly compiled form under an independently selected grant.
     * @returns Whole request for re-admission. Never let a new field shadow a retained name. */
    join: (generated: string) => {
      const wire = readWire(generated),
        current = rows(wire),
        currentShapes = geometry(wire);
      if (expected.size) {
        const actual = owners(current);
        for (const [id, owner] of expected)
          if (actual.get(id) !== owner)
            return reject("A linked shape would refer to a different owner", "/shapes/" + id);
      }
      if (
        extra.some((r) => current.some((c) => c.id === r.id)) ||
        independent.some(([id]) => currentShapes.some(([k]) => k === id)) ||
        extraKeys.some((key) => Object.hasOwn(wire.value, key))
      )
        return reject(
          "An added requirement or shape conflicts with an existing name",
          "/constraints",
        );
      return assemble(wire, [...current, ...extra], [...currentShapes, ...independent], sections);
    },
  };
}
