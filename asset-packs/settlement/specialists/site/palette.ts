import type { Catalog, RequestShape, SymbolDefinition, Term } from "@scenurgy/contracts";
import { addCentre, type CentreMask } from "../../site/centres";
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

/** Keep the original edition as an exact reader. The successor changes search,
 * not the author vocabulary: the same independent scalars can bind positions. */
export const spatialPaletteSitePack: SiteProviderPack = {
  ...scopedPaletteSitePack,
  version: "1.1.0",
};

/** @param catalog - Exact authenticated linked edition.
 * @returns Whether it may publish a selected palette/centre branch. */
export function supportsSpatialPalette(catalog: Catalog): boolean {
  return (
    catalog
      .packPin(spatialPaletteSitePack.namespace)
      ?.version.startsWith(spatialPaletteSitePack.version + "-") ?? false
  );
}

export interface PaletteBranch {
  /** One field value per axis; +Infinity marks a conflicting station before explicit overrides. */
  readonly field: SiteStyle;
  /** Exclusive centre-domain constraint. Never substitutes for the physical polygon. */
  readonly centres?: CentreMask;
}
const branchLimit = 16;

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

/** @param axis - Scalar typed by the catalog. @param d - Hard role constraints.
 * @returns The most specific admitted explicit override, including zero. */
function override(axis: PaletteAxis, d?: StyleDemand): number | undefined {
  const exact = d?.style?.[axis],
    single = d?.axes?.[axis];
  ensure(exact === undefined || single === undefined || exact === single, "RejectedAssignment");
  return exact ?? single ?? d?.inheritedAxes?.[axis];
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

  /** Legacy 1.0 requires a uniform field before geometry. Never settle a
   * mixed field by re-tinting already verified geometry: proportions can change. */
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
  /** @param base - Exact role fallback, including a retained finish.
   * @param d - The admitted absolute role constraints before provider-specific local rules.
   * @param observed - An existing owner's immutable lattice anchor, if any.
   * @returns A partition of allowed centres. Scan once per role, never per offer.
   * Conflicted scalars stay in their own bucket until candidate rules have
   * supplied any explicit overrides. No role is moved to repair a hard pin. */
  function alternatives(
    base: SiteStyle,
    d?: StyleDemand,
    observed?: Cell,
  ): readonly PaletteBranch[] {
    const period = override("period", d),
      richness = override("richness", d),
      hue = override("hue", d);
    if (period !== undefined && richness !== undefined && hue !== undefined)
      return [{ field: { period, richness, hue } }];
    const [x0, z0, x1, z1] = d?.region ?? [0, 0, size - 1, size - 1];
    const read = (axis: PaletteAxis, index: number, explicit?: number) => {
      if (explicit !== undefined) return explicit;
      const value = values.get(axis)?.[index] ?? NaN;
      return Number.isNaN(value) ? base[axis] : value;
    };
    const groups = new Map<string, { field: SiteStyle; centres: number[] }>();
    const visit = (x: number, z: number) => {
      if (x < x0 || x > x1 || z < z0 || z > z1) return;
      const index = z * size + x;
      debit(channels.length);
      const p = read("period", index, period),
        r = read("richness", index, richness),
        h = read("hue", index, hue);
      const key = [p, r, h].join("/");
      let group = groups.get(key);
      if (!group) {
        ensure(groups.size < branchLimit, "BudgetExceeded");
        group = { field: { period: p, richness: r, hue: h }, centres: [] };
        groups.set(key, group);
      }
      addCentre(group.centres, index);
    };
    const fixed = d?.pin ?? observed;
    if (fixed) {
      const idx = fixed[1] * size + fixed[0];
      if (!d?.allowed || d.allowed.includes(idx)) visit(...fixed);
    } else if (d?.allowed) {
      // Survey region samples are already sorted and unique; intersections keep that order.
      for (const i of d.allowed) visit(i % size, Math.floor(i / size));
    } else {
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) visit(x, z);
    }
    ensure(groups.size, "RejectedAssignment");
    // A uniform footprint domain already says which centres are admissible. The
    // optional mask is needed only when choosing one of several field buckets.
    return [...groups.values()].map(({ field, centres }) => ({
      field,
      ...(groups.size > 1 && { centres }),
    }));
  }
  return { consumed, inherited, alternatives };
}

/** @param base - Effective survey or retained style. @param d - Optional role values and exact area.
 * @param regions - Projected palette field in the same coordinate frame.
 * @param strict - Resolve all axes before geometry. Initial ranking may estimate a mixed domain.
 * @param branch - A prepartitioned scalar field at every supported candidate centre.
 * @returns The immutable three ordinary controls used by installed providers. */
export function roleStyle(
  base: SiteStyle,
  d: StyleDemand | undefined,
  regions: ReturnType<typeof projectSitePalette>,
  strict: boolean,
  branch?: PaletteBranch,
): SiteStyle {
  if (!regions && !branch && !d?.axes && !d?.inheritedAxes) return d?.style ?? base;
  const pick = (axis: PaletteAxis) => {
    const explicit = override(axis, d);
    if (explicit !== undefined) return explicit;
    const inherited = branch?.field[axis] ?? regions?.inherited(axis, base[axis], d) ?? base[axis];
    if (typeof inherited === "number" && Number.isFinite(inherited)) return inherited;
    if (strict)
      throw new ProjectionFault(inherited === "Mixed" ? "IncompleteContext" : "RejectedAssignment");
    return base[axis];
  };
  return { period: pick("period"), richness: pick("richness"), hue: pick("hue") };
}
