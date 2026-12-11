import type { GenerationIR } from "@scenurgy/contracts";
import type { WorldView } from "@scenurgy/world";
import { owner, type Offer, type Plan } from "./demand";
import type { Inventory } from "./inventory";

/** Each alternative owns exact durable endpoints at admission, so sibling grants cannot
 * combine a new mount from one trial with a retained owner's edge from another trial.
 * Deterministic new names avoid live bodies and tombstones even when command-local names repeat. */
export function* identityPlans(
  plan: Plan,
  ir: GenerationIR,
  view: WorldView,
  frame: Inventory,
  work: { remaining: number },
): Generator<Plan> {
  const allocated = new Set<string>();
  const choices = plan.domains.map((domain) => {
    const role = ir.entities.find((r) => r.id === domain[0]?.role);
    if (!role) throw Error("Missing construction role");
    const groups: Offer[][] = [];
    if (role.reuse !== "new") {
      for (const saved of frame.saved) {
        const item = saved.offer;
        if (role.worldRef && role.worldRef !== item.owner) continue;
        const compatible = domain.find((p) => p.provider === item.provider && p.type === item.type);
        if (compatible && item.fixed)
          groups.push([
            { ...compatible, owner: saved.binding.owner, size: item.size, fixed: item.fixed },
          ]);
      }
    }
    if (role.reuse !== "existing-only" && !role.worldRef) {
      for (let i = 0; i < 256; ++i) {
        const suffix = i ? "." + String(i) : "",
          id = owner(role.id.slice(0, 128 - suffix.length) + suffix);
        if (view.entity(id) || allocated.has(id)) continue;
        allocated.add(id);
        groups.push(domain.map((p) => ({ ...p, owner: id })));
        break;
      }
    }
    return groups;
  });
  function* assign(depth: number, selected: Offer[][]): Generator<Plan> {
    if (depth === choices.length) {
      yield { ...plan, domains: selected };
      return;
    }
    for (const options of choices[depth] ?? []) {
      if (--work.remaining < 0) return;
      if (selected.some((group) => group[0]?.owner === options[0]?.owner)) continue;
      yield* assign(depth + 1, [...selected, options]);
    }
  }
  yield* assign(0, []);
}
