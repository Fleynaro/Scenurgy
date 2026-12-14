import type { GenerationIR, RequestShape, Vec2 } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";
import { ensure, ProjectionFault, type Survey, type ProjectionBudget } from "./survey";

export const technologyAvailability = "technology:availableIn";

/** This compiler adds no builders and no technical era. Individual stock
 * providers declare which exact capabilities their native recipes need. */
export const regionalTechnologySitePack: SiteProviderPack = {
  namespace: "technology",
  version: "1.0.0",
  symbols: [
    {
      id: technologyAvailability,
      kind: "operation",
      label: "Set technical availability in a surveyed polygon",
      signature: {
        args: [{ kind: "geometry" }, { kind: "text" }, { kind: "boolean" }],
        result: { kind: "boolean" },
      },
    },
  ],
  usage: {
    [technologyAvailability]:
      "Set a declared technical capability true or false inside a polygon. An uncertified or forbidden cell cannot supply the capability. Appearance and wealth are independent.",
  },
  recipes: [],
};

type Known = ReadonlySet<string>;
type FloorArea = Extract<RequestShape, { readonly vertices: readonly Vec2[] }>;
type AreaMask = { readonly contained: readonly number[]; readonly touched: readonly number[] };

/** @param a - Polygon edge start. @param b - Edge end. @param x - Cell left.
 * @param z - Cell top. @param step - Metre cell width.
 * @returns Whether a nonzero interval of the edge crosses the open square.
 * Touching only a corner or lying exactly along a seam does not enter it. */
function cuts(a: Vec2, b: Vec2, x: number, z: number, step: number) {
  let low = 0,
    high = 1;
  for (const axis of [0, 1] as const) {
    const start = a[axis],
      delta = b[axis] - start,
      min = axis === 0 ? x : z;
    if (delta === 0) {
      if (start <= min || start >= min + step) return false;
      continue;
    }
    const i = (min - start) / delta,
      j = (min + step - start) / delta;
    low = Math.max(low, Math.min(i, j));
    high = Math.min(high, Math.max(i, j));
    if (low >= high) return false;
  }
  return true;
}

/** @param ir - Original admitted or reconstructed roots, not a worker shape.
 * @param survey - The existing bounded site chart.
 * @param known - Every installed pack-declared required capability.
 * @param budget - Cumulative work shared by alternatives and original replay.
 * @returns Exact whole-cell permits by capability. Any touched denial wins
 * independent of input order. Unspecified evidence never licenses technology. */
export function projectRegionalTechnology(
  ir: GenerationIR,
  survey: Survey,
  known: Known,
  budget?: ProjectionBudget,
) {
  const fields = new Map<string, { yes: Set<number>; no: Set<number> }>();
  const masks = new Map<FloorArea, AreaMask>();
  const used = new Set<string>();
  let remaining = 1_000_000;
  const debit = (n: number) => {
    remaining -= n;
    if (budget) budget.remaining -= n;
    ensure(remaining >= 0 && (!budget || budget.remaining >= 0), "BudgetExceeded");
  };
  function mask(shape: FloorArea): AreaMask {
    const prior = masks.get(shape);
    if (prior) return prior;
    const inside = new Set(survey.region(shape));
    const { step, size } = survey,
      total = size * size;
    // The centre is sufficient only when no polygon edge enters the
    // square. This covers subdivided, concave and slanted boundaries.
    debit(total * shape.vertices.length);
    const contained: number[] = [],
      touched: number[] = [];
    for (let i = 0; i < total; i++) {
      const x = (i % size) * step,
        z = Math.floor(i / size) * step;
      let prev = shape.vertices.at(-1);
      ensure(prev);
      let intersected = false;
      for (const next of shape.vertices) {
        if (cuts(prev, next, x, z, step)) {
          intersected = true;
          break;
        }
        prev = next;
      }
      const centre = inside.has(i);
      if (centre && !intersected) contained.push(i);
      if (centre || intersected) touched.push(i);
    }
    const result = { contained, touched };
    masks.set(shape, result);
    return result;
  }
  for (const { id, expression, strength, inherited } of ir.constraints) {
    if (expression.kind !== "call" || expression.op !== technologyAvailability) continue;
    const [area, capability, value] = expression.args;
    ensure(
      strength === "hard" &&
        !inherited &&
        !expression.connective &&
        area?.kind === "shape" &&
        capability?.kind === "literal" &&
        typeof capability.value === "string" &&
        known.has(capability.value) &&
        value?.kind === "literal" &&
        typeof value.value === "boolean",
    );
    const region = ir.shapes[area.shape];
    ensure(region?.kind === "region");
    ensure(used.size < 16, "BudgetExceeded");
    used.add(id);
    const areaMask = mask(region);
    const set = fields.get(capability.value) ?? { yes: new Set<number>(), no: new Set<number>() };
    const cells = value.value ? areaMask.contained : areaMask.touched;
    debit(cells.length);
    for (const cell of cells) (value.value ? set.yes : set.no).add(cell);
    fields.set(capability.value, set);
  }
  const permits = new Map<
    string,
    {
      readonly cells: readonly number[];
      readonly permitted: ReadonlySet<number>;
      readonly denied: ReadonlySet<number>;
    }
  >();
  for (const [capability, { yes, no }] of fields) {
    debit(yes.size + no.size);
    const cells = [...yes].filter((i) => !no.has(i)).sort((a, b) => a - b);
    permits.set(capability, { cells, permitted: new Set(cells), denied: no });
  }
  return {
    forRequirement(capability: string) {
      const permit = permits.get(capability);
      if (!permit) throw new ProjectionFault("IncompleteContext");
      return permit;
    },
  };
}
