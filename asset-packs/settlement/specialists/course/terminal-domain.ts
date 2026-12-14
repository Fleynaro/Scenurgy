import type { GenerationIR } from "@scenurgy/contracts";
import { defaultSiteStock, type SiteStockRegistry } from "../../builders/site/stock";
import { sitePlacement } from "../../site/contact";
import { address, directions } from "../../site/lattice";
import type { SitePlacement, SitePlan, SiteRequest } from "../../site/model";
import type { CourseDomain } from "./domain";

const placementTerms = new Set(["site:at", "site:inside", "site:floors", "site:finish"]);
const plainItem = new Set([
  "id",
  "form",
  "width",
  "depth",
  "floors",
  "style",
  "support",
  "entrance",
  "allowedCells",
  "pin",
  "region",
]);

/** A point binds the centre, not the orientation. Positive evidence matters here:
 * do not rely on the absence of a few familiar spellings of an orientation goal.
 * @param ir - The author or the constructive closure. @param id - A named endpoint.
 * @returns True only for flat, fresh root calls with known pose semantics. */
function independent(ir: GenerationIR, id: string) {
  const role = ir.entities.find((r) => r.id === id);
  if (
    !role ||
    role.reuse !== "new" ||
    role.worldRef !== undefined ||
    role.subject !== undefined ||
    role.design !== undefined ||
    ir.overrides.length ||
    ir.rules.length
  )
    return false;
  for (const c of ir.constraints) {
    const e = c.expression;
    if (e.kind !== "call" || c.strength !== "hard") return false;
    for (const arg of e.args) {
      if (arg.kind === "shape" || arg.kind === "quantity" || arg.kind === "literal") continue;
      if (arg.kind !== "role" || arg.path.length) return false;
      if (arg.ref !== id) continue;
      // The two root clauses were already authenticated together. The
      // projected request must still expose exactly this one incident link.
      if (e.op !== "reach:via" && e.op !== "promenade:along" && !placementTerms.has(e.op))
        return false;
    }
  }
  return true;
}

/** Inputs are owned by the writer. An observed role, service pair, mapped
 * district or directional peer cannot supply a new turning degree of freedom. */
export interface TerminalDomain {
  readonly command: GenerationIR;
  readonly expanded: GenerationIR;
  readonly road: CourseDomain;
  readonly request: SiteRequest;
  readonly proposed: SitePlan;
  readonly stock: SiteStockRegistry;
  /** @param id - Named endpoint. @returns Whether it has any directed service binding. */
  readonly serves: (id: string) => boolean;
}

/** @param input - One ordinary verified proposal and its authenticated terms.
 * @param id - Endpoint role. @param target - Exact declared first/last stroke station.
 * @returns At most one *different* facing. Both the old and new mouths must be
 * ordinary dry ground, not deck bearings. Never adjust a pose to fit a nearby road. */
export function facingTerminal(input: TerminalDomain, id: string, target: number | undefined) {
  const {
    request,
    proposed,
    road: { goal },
    stock,
  } = input;
  const item = request.items.find((p) => p.id === id),
    old = proposed.placed.find((p) => p.id === id);
  if (
    target === undefined ||
    !item ||
    !old ||
    !item.entrance ||
    item.width !== item.depth ||
    item.support !== "land" ||
    !Object.keys(item).every((k) => plainItem.has(k)) ||
    !Object.keys(old).every((k) => plainItem.has(k) || k === "at" || k === "turn" || k === "y")
  )
    return;
  // Stock entrance recipes enumerate all four turns at new positions. A
  // foreign provider may require a particular axis even for a square parcel.
  const base = defaultSiteStock.form(item.form),
    recipe = stock.form(item.form);
  if (
    !base ||
    !recipe ||
    base.provider !== recipe.provider ||
    base.type !== recipe.type ||
    recipe.design !== undefined ||
    recipe.parcel ||
    recipe.pavedSill ||
    recipe.groundJoint ||
    !(base.entrance || base.useApproach)
  )
    return;
  const links = request.links.filter((l) => l.from === id || l.to === id);
  const link = links[0];
  if (
    links.length !== 1 ||
    !link ||
    link.kind !== "connect" ||
    link.from !== goal.from ||
    link.to !== goal.to ||
    link.via !== goal.crossing ||
    link.distance !== 1 ||
    request.items.some((p) => p.bay?.owner === id || p.joint?.peer === id) ||
    request.populations?.some((p) => p.ids.includes(id)) ||
    request.featureLinks?.some((p) => p.role === id) ||
    input.serves(id) ||
    !independent(input.command, id) ||
    !independent(input.expanded, id)
  )
    return;
  const n = proposed.size,
    reach = (item.depth + 1) / 2,
    [x, z] = old.at;
  const mouth = (turn: SitePlacement["turn"]) => {
    const [dx, dz] = directions[turn];
    return address(x + dx * reach, z + dz * reach, n);
  };
  const prior = mouth(old.turn);
  if (
    target === prior ||
    !proposed.crossings ||
    proposed.crossings.some((c) =>
      [c.start, c.end].some((p) => {
        const i = address(...p, n);
        return i === target || i === prior;
      }),
    )
  )
    return;
  for (const turn of [0, 1, 2, 3] as const)
    if (mouth(turn) === target) return sitePlacement(item, old.at, turn, old.y);
  return undefined;
}
