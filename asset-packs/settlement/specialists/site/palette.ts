import type { RequestShape, SymbolDefinition, Term } from "@scenurgy/contracts";
import type { Cell, SiteStyle } from "../../site/model";
import { resolveScopedFields, type ScopedField } from "../../site/zone-fields";
import type { SiteProviderPack } from "./installation";
import type { call } from "./local-rules";
import { ensure, ProjectionFault, type ProjectionBudget, type Survey } from "./survey";

const channels = [
  { layer: "period", max: 1 },
  { layer: "richness", max: 1 },
  { layer: "hue", max: 360 },
] as const;
export type PaletteAxis = (typeof channels)[number]["layer"];
const local = new Map(channels.map((row) => ["palette:" + row.layer, row]));
const regional = new Map(channels.map((row) => ["palette:" + row.layer + "In", row]));
const limits = 16;

/** The policy owns reusable scalar declarations, not a builder or a scene recipe.
 * Installing it on an existing vocabulary creates a new exact catalog. Older
 * editions do not begin accepting new predicates on replay. */
export const scopedPaletteSitePack: SiteProviderPack = {
  namespace: "palette",
  version: "1.0.0",
  symbols: [...local, ...regional].map(
    ([id, { layer }]): SymbolDefinition => ({
      id,
      kind: "operation",
      label: (regional.has(id) ? "Regional " : "Object ") + layer,
      signature: {
        args: [{ kind: regional.has(id) ? "geometry" : "entity" }, { kind: "number" }],
        result: { kind: "boolean" },
      },
    }),
  ),
  recipes: [],
  usage: Object.fromEntries(
    [...local, ...regional].map(([id, { layer, max }]) => [
      id,
      regional.has(id)
        ? "Set " + layer + " (0.." + String(max) + ") in a polygon or full-height survey box."
        : "Set " +
          layer +
          " (0.." +
          String(max) +
          ") on an individual role, or in a named parameter context.",
    ]),
  ),
};

/** @param op - Canonical admitted operation.
 * @returns The independent palette axis, only for direct or inherited role parameters. */
export const rolePaletteAxis = (op: string) => local.get(op)?.layer;

/** A missing field is separate from an explicit zero. Each resolved role gets a
 * complete ordinary style before any physical provider is invoked. */
export interface StyleDemand {
  style?: SiteStyle;
  axes?: Partial<SiteStyle>;
  inheritedAxes?: Partial<SiteStyle>;
  pin?: Cell;
  region?: readonly [number, number, number, number];
  allowed?: readonly number[];
}

/** @param axis - Linked role parameter. @param term - Validated scalar wire operand.
 * @returns Its exact declared magnitude, without normalizing through a style preset. */
export function paletteScalar(axis: PaletteAxis, term: Term | undefined): number {
  const limit = channels.find(({ layer }) => layer === axis)?.max;
  ensure(
    limit !== undefined &&
      term?.kind === "literal" &&
      typeof term.value === "number" &&
      Number.isFinite(term.value) &&
      term.value >= 0 &&
      term.value <= limit,
    "RejectedAssignment",
  );
  return term.value;
}

/** @param calls - All the admitted ordinary roots in this closure.
 * @param shape - Scoped shape read from the same immutable request.
 * @param survey - Shared coordinate projection and roof/floor-independent survey.
 * @param budget - One cumulative projection allowance, including failed branches.
 * @returns The consumed calls and a cell function, not a placement or proof of fit. */
export function projectSitePalette(
  calls: readonly ReturnType<typeof call>[],
  shape: (term: Term | undefined) => RequestShape,
  survey: Survey,
  budget?: ProjectionBudget,
) {
  if (!calls.some(({ op }) => regional.has(op))) return undefined;
  const consumed = new Set<(typeof calls)[number]>(),
    masks = new Map<string, ReadonlySet<number>>(),
    fields: ScopedField<PaletteAxis>[] = [],
    { size } = survey;
  for (const row of calls) {
    const axis = regional.get(row.op)?.layer;
    if (!axis) continue;
    ensure(fields.length < limits * channels.length, "BudgetExceeded");
    const term = row.args[0];
    ensure(term?.kind === "shape");
    const zone = term.shape;
    if (!masks.has(zone)) {
      ensure(masks.size < limits, "BudgetExceeded");
      const geometry = shape(term);
      if (geometry.kind === "volume") {
        const [x0, z0, x1, z1] = survey.bounds(geometry);
        const cells = new Set<number>();
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells.add(z * size + x);
        masks.set(zone, cells);
      } else masks.set(zone, new Set(survey.region(geometry)));
    }
    fields.push({ zone, layer: axis, value: paletteScalar(axis, row.args[1]) });
    consumed.add(row);
  }
  const total = size * size;
  const debit = (n: number) => {
    if (budget) {
      budget.remaining -= n;
      ensure(budget.remaining >= 0, "BudgetExceeded");
    }
  };
  debit(total * (2 * masks.size + channels.length + fields.length));
  const projection = resolveScopedFields(
    size,
    fields,
    masks,
    [],
    channels,
    total * channels.length,
  );
  if (projection.kind === "Unsupported" || projection.kind === "BudgetExceeded")
    throw new ProjectionFault(projection.kind);
  ensure(!projection.empty.length, "RejectedAssignment");
  const values = new Map<PaletteAxis, Float64Array>();
  for (const { layer } of fields)
    if (!values.has(layer)) values.set(layer, new Float64Array(total).fill(NaN));
  for (const {
    layer,
    at: [x, z],
    value,
  } of projection.inherited) {
    const raster = values.get(layer);
    if (raster) raster[z * size + x] = value;
  }
  for (const {
    layer,
    at: [x, z],
  } of projection.conflicts) {
    const raster = values.get(layer);
    if (raster) raster[z * size + x] = Infinity;
  }

  /** A role with one uniform palette over its admitted centre domain can be
   * frozen before geometry. A varying colour can be supported later with
   * position-dependent provider domains; never settle it by re-tinting an
   * already verified shape because its proportions may depend on the era. */
  function inherited(
    axis: PaletteAxis,
    fallback: number,
    demand?: StyleDemand,
  ): number | "Conflict" | "Mixed" {
    const raster = values.get(axis);
    if (!raster) return fallback;
    let uniform: number | undefined;
    const append = (i: number) => {
      debit(1);
      const raw = raster[i] ?? NaN;
      if (raw === Infinity) return "Conflict";
      const value = Number.isNaN(raw) ? fallback : raw;
      if (uniform !== undefined && uniform !== value) return "Mixed";
      uniform = value;
      return undefined;
    };
    if (demand?.pin) {
      const [x, z] = demand.pin;
      return append(z * size + x) ?? uniform ?? fallback;
    }
    const [x0, z0, x1, z1] = demand?.region ?? [0, 0, size - 1, size - 1];
    if (demand?.allowed) {
      for (const i of demand.allowed) {
        const x = i % size,
          z = Math.floor(i / size);
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        const issue = append(i);
        if (issue) return issue;
      }
    } else {
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const issue = append(z * size + x);
          if (issue) return issue;
        }
    }
    return uniform ?? fallback;
  }
  return { consumed, inherited };
}

/** @param base - Effective survey or retained style. @param d - Optional role values and exact area.
 * @param regions - Projected palette field in the same coordinate frame.
 * @param strict - Resolve all axes before geometry. Initial ranking may estimate a mixed domain.
 * @returns The immutable three ordinary controls used by installed providers. */
export function roleStyle(
  base: SiteStyle,
  d: StyleDemand | undefined,
  regions: ReturnType<typeof projectSitePalette>,
  strict: boolean,
): SiteStyle {
  if (!regions && !d?.axes && !d?.inheritedAxes) return d?.style ?? base;
  const pick = (axis: PaletteAxis) => {
    const exact = d?.style?.[axis],
      single = d?.axes?.[axis];
    ensure(exact === undefined || single === undefined || exact === single, "RejectedAssignment");
    const explicit = exact ?? single ?? d?.inheritedAxes?.[axis];
    if (explicit !== undefined) return explicit;
    const inherited = regions?.inherited(axis, base[axis], d) ?? base[axis];
    if (typeof inherited === "number") return inherited;
    if (strict)
      throw new ProjectionFault(
        inherited === "Conflict" ? "RejectedAssignment" : "IncompleteContext",
      );
    return base[axis];
  };
  return { period: pick("period"), richness: pick("richness"), hue: pick("hue") };
}
