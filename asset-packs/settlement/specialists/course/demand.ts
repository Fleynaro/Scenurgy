import { freezeData, type GenerationIR } from "@scenurgy/contracts";
import type { SiteProviderPack } from "../site/installation";
import { call } from "../site/local-rules";
import { ensure } from "../site/survey";
import type { CoursePassage } from "./source";

/** Not auto-discovered. Only the explicit authenticated host can opt into
 * this separate, genesis-only authoring and physical readback contract. */
export const promenadeSitePack: SiteProviderPack = freezeData({
  namespace: "promenade",
  version: "1.0.0",
  symbols: [
    {
      id: "promenade:along",
      kind: "operation",
      label: "Follow an ordered road section between entrances",
      signature: {
        args: [
          { kind: "entity" },
          { kind: "entity" },
          { kind: "geometry" },
          { kind: "number" },
          { kind: "number" },
        ],
        result: { kind: "boolean" },
      },
    },
  ],
  recipes: [],
  usage: {
    "promenade:along":
      "One new-survey trip only. From, to, exact site:course road path and two different inclusive zero-based vertex indexes in travel order. Also give that ordered role pair exactly one site:connect for dry roads or one reach:via naming a distinct deck wholly traversed within the slice. Neither painting alone nor a parallel connection qualifies.",
  },
});

/** Parse only the original typed source; a synthetic shape or inferred visitor
 * cannot nominate a hard route. A role group cannot stand for a single endpoint.
 * @param ir - Admitted source. @returns The exact movement, if explicitly asked. */
export function requestedPassage(ir: GenerationIR): CoursePassage | undefined {
  const clauses = ir.constraints.filter(
    (c) => c.expression.kind === "call" && c.expression.op === "promenade:along",
  );
  ensure(
    !ir.rules.some((rule) =>
      rule.derive.some(
        (c) => c.expression.kind === "call" && c.expression.op === "promenade:along",
      ),
    ),
  );
  const clause = clauses[0];
  if (!clause) return;
  ensure(clauses.length === 1, "BudgetExceeded");
  const { args } = call(clause);
  const [a, b, c, d, e] = args;
  ensure(
    args.length === 5 &&
      a?.kind === "role" &&
      !a.path.length &&
      b?.kind === "role" &&
      !b.path.length &&
      a.ref !== b.ref &&
      c?.kind === "shape" &&
      d?.kind === "literal" &&
      e?.kind === "literal" &&
      typeof d.value === "number" &&
      typeof e.value === "number" &&
      Number.isInteger(d.value) &&
      Number.isInteger(e.value) &&
      d.value !== e.value,
  );
  const shape = ir.shapes[c.shape];
  ensure(
    shape?.kind === "path" &&
      d.value >= 0 &&
      e.value >= 0 &&
      d.value < shape.vertices.length &&
      e.value < shape.vertices.length,
  );
  let crossing: string | undefined,
    matches = 0,
    paint = false;
  for (const constraint of ir.constraints) {
    const {
      op,
      args: [x, y, z],
    } = call(constraint);
    if (
      op === "site:course" &&
      x?.kind === "shape" &&
      x.shape === c.shape &&
      y?.kind === "literal" &&
      y.value === "road"
    )
      paint = true;
    if (x?.kind !== "role") continue;
    if (x.ref === a.ref || x.ref === b.ref)
      ensure(!["site:count", "site:density", "site:include", "site:coverage"].includes(op));
    if (x.ref !== a.ref || x.path.length || y?.kind !== "role" || y.ref !== b.ref || y.path.length)
      continue;
    if (op === "site:connect") matches++;
    else if (op === "reach:via") {
      ensure(z?.kind === "literal" && typeof z.value === "string");
      crossing = z.value;
      matches++;
    } else ensure(op !== "traverse:via");
  }
  ensure(paint && matches === 1, "RejectedAssignment");
  return {
    from: a.ref,
    to: b.ref,
    course: c.shape,
    first: d.value,
    last: e.value,
    ...(crossing !== undefined && { crossing }),
  };
}
