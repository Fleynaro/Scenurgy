import type { Constraint, RequestShape, Term } from "@scenurgy/contracts";
import { siteLayers } from "../../semantics/site-stock";
import type { ZoneField } from "../../site/zone-fields";
import { ensure, type Survey } from "./survey";

/** @param calls - Ground mandatory constraints under the authenticated grant.
 * @param shape - Dereference shapes in this ticket, never a worker message.
 * @param survey - The actual rasterizer for this pitch and resolution.
 * @returns Exactly the consumed calls. With no live declarations, the existing
 * single pass retains its historical work order and sample insertion order.
 * With declarations, first project explicit fields (including coarse ones),
 * then fill unowned channels, finally intersect independent course coverage.
 * Processing a course as paint instead would silently widen road rights. */
export function projectZonePaint(
  calls: readonly Extract<Constraint["expression"], { kind: "call" }>[],
  shape: (term: Term | undefined) => RequestShape,
  survey: Survey,
) {
  if (!calls.some((c) => c.op === "strata:field")) return;
  const consumed = new Set<(typeof calls)[number]>();
  const masks = new Map<string, ReadonlySet<number>>();
  const fields: ZoneField[] = [];
  for (const row of calls) {
    const [a, b, c] = row.args;
    if (row.op === "site:paint") survey.field(shape(a));
    else if (row.op === "strata:field") {
      ensure(
        a?.kind === "shape" &&
          b?.kind === "literal" &&
          c?.kind === "literal" &&
          typeof c.value === "number",
      );
      const layer = siteLayers.find((item) => item === b.value);
      ensure(layer);
      const zone = a.shape;
      if (!masks.has(zone)) {
        ensure(masks.size < 16, "BudgetExceeded");
        masks.set(zone, new Set(survey.region(shape(a))));
      }
      fields.push({ zone, layer, value: c.value });
    } else continue;
    consumed.add(row);
  }
  survey.inherit(fields, masks);
  for (const row of calls)
    if (row.op === "site:course") {
      const [a, b] = row.args;
      ensure(b?.kind === "literal" && typeof b.value === "string");
      survey.course(shape(a), b.value);
      consumed.add(row);
    }
  return consumed;
}
