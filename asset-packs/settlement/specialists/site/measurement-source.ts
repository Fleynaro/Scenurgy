import type { GenerationIR, Term } from "@scenurgy/contracts";
import type { SiteStockRegistry } from "@scenurgy/settlement-pack";
import { measuredSiteKey, siteMeasuredLimit, type SiteMeasuredDemand } from "../../site/measured";
import { ensure } from "./survey";

/** @param ir - Exact admitted hard calls, not worker output. @param stock - Installed readers.
 * @returns Canonical direct measurement obligations with independently re-checkable local operands.
 * Dynamic guards, rule-derived calls and a population selector do not get measurement authority. */
export function projectSiteMeasurements(
  ir: GenerationIR,
  stock: SiteStockRegistry,
): readonly SiteMeasuredDemand[] {
  if (!stock.hasMeasurements) return [];
  const known = (t: Term) => t.kind === "call" && stock.measurement(t.op) !== undefined;
  ensure(!ir.rules.some((r) => r.derive.some((c) => known(c.expression))));
  const roles = new Set(ir.entities.filter((r) => r.reuse === "new").map((r) => r.id));
  const required = new Map<string, SiteMeasuredDemand>();
  for (const { strength, expression } of ir.constraints) {
    if (expression.kind !== "call" || !known(expression)) continue;
    const [target, raw] = expression.args;
    ensure(
      strength === "hard" &&
        target?.kind === "role" &&
        !target.path.length &&
        roles.has(target.ref) &&
        raw?.kind === "quantity" &&
        raw.value.unit === "m",
    );
    const metres = raw.value.value;
    ensure(Number.isFinite(metres) && metres >= 0 && metres <= 1024);
    const demand = { operation: expression.op, role: target.ref, metres };
    required.set(measuredSiteKey(demand), demand);
    ensure(required.size <= siteMeasuredLimit, "BudgetExceeded");
  }
  return [...required.values()];
}
