import {
  footprintOperation,
  validStreetFootprint,
  type StreetFootprint,
} from "../../site/regions/massing";
import { author, freezeData } from "@scenurgy/contracts";
import type {
  ConstraintDraft,
  GenerationIR,
  ShapeDraft,
  SymbolDefinition,
  Term,
} from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";
import { denseReadNamespace, denseAuthorNamespace } from "../../site/regions/connection-identity";
import type { FrontageZone } from "../../site/regions/contracts";
import type { Cell, SiteStyle } from "../../site/model";
import { ensure, gridRatio } from "./survey";

/** An additional host-controlled vocabulary, not a reinterpretation of a local role
 * or a different meaning for a cell of the original square. No stock is installed
 * here: the selected type must already have a measured supplier in this lock. */
const text = { kind: "text" } as const,
  scalar = { kind: "number" } as const;
const symbols: SymbolDefinition[] = [
  {
    id: "regional:survey",
    kind: "operation",
    label: "Original settlement side in stations",
    signature: { args: [scalar], result: { kind: "boolean" } },
  },
  {
    id: "regional:frontage",
    kind: "operation",
    label: "Street-facing premises outside this survey",
    signature: {
      args: [text, text, { kind: "geometry" }, scalar, scalar],
      result: { kind: "boolean" },
    },
  },
  {
    id: "regional:levels",
    kind: "operation",
    label: "Storeys on a signed frontage",
    signature: { args: [text, scalar, scalar], result: { kind: "boolean" } },
  },
  {
    id: "regional:palette",
    kind: "operation",
    label: "Local style exception on a signed frontage",
    signature: { args: [text, scalar, scalar, scalar], result: { kind: "boolean" } },
  },
];
export const regionalSitePack: SiteProviderPack = freezeData({
  namespace: "regional",
  version: "1.0.0",
  symbols,
  recipes: [],
  usage: {
    "regional:survey":
      "With frontages only: retain one square survey (side 5 to 48 stations, starting at 0,0). The metrical command scope is exactly the union envelope of this survey and all outside regions.",
    "regional:frontage":
      "Unique district key, qualified type or interface (e.g. site:Shelter), disjoint signed volume snapped to station edges with Y [-64,256], inclusive minimum and maximum new premises. Requires a continuing dry street. These are persistent terrain details, not role bindings.",
    "regional:levels":
      "District key and inclusive minimum and maximum storeys. Omit to use supplier defaults.",
    "regional:palette":
      "District key, period 0..1, richness 0..1, hue 0..360. Omit to inherit survey style.",
  },
});

/** A new exact zoning grammar, not a change to the original regional pin or page
 * capacity. A shared box asks for distinct owners in one block; it never
 * authorizes counting an apartment or a shop twice or deriving a new road. */
export const mixedFrontageSitePack: SiteProviderPack = freezeData({
  ...regionalSitePack,
  version: "1.1.0",
  usage: {
    ...regionalSitePack.usage,
    "regional:frontage":
      "Unique group key, qualified type or interface, signed volume snapped to station edges at Y [-64,256], and new premises count interval. Put multiple groups in the exact same outside volume for mixed use. Partially intersecting volumes are not supported. Each group consumes distinct premises on a continuing dry street.",
  },
});

/** Pure transport policy. It adds no author predicates and cannot replace the
 * signed grant. The linker must own this exact implementation as well as the
 * regional vocabulary. A packet cannot opt into derivation on its own. */
export const feederSitePack: SiteProviderPack = freezeData({
  namespace: "feeder",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Shared dry trunks add a reader right without changing any street role,
 * command vocabulary, station packet or predecessor-era disjoint recipe. */
export const feederBranchesSitePack: SiteProviderPack = freezeData({
  namespace: "feederbranches",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Add dry district rings, cross streets and multiple service obligations
 * in a single half-open volume. No geometry or role is encoded by the pin. */
export const blockStreetSitePack: SiteProviderPack = freezeData({
  namespace: "blockstreet",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Additional receiver for a larger address directory, not larger pages.
 * Only explicitly owner-invariant native surveys can share envelope proofs. */
export const urbanBlocksSitePack: SiteProviderPack = freezeData({
  namespace: "urbanblocks",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Planning only: under hard land pressure align street stations to a page
 * boundary and rank self-contained aprons ahead of competing shoulders.
 * This changes no measured packet, terrain receipt or occupancy permission. */
export const parcelInfillSitePack: SiteProviderPack = freezeData({
  namespace: "parcelinfill",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Independently verified hardscape inside issued signed urban domains.
 * The retained survey, wet crossings and uncommissioned streets stay unchanged. */
export const streetSectionSitePack: SiteProviderPack = freezeData({
  namespace: "streetsections",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Both contact and rendering consumers must own this edition. A lone
 * visual ribbon cannot replace a previous hard-edged walking receipt. */
export const streetRibbonSitePack: SiteProviderPack = freezeData({
  namespace: "streetribbons",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Signed metric frontage bearings use a verified door joint, never a
 * hidden renderer tilt or a reinterpretation of the quarter-turn grid. */
export const streetFrontSitePack: SiteProviderPack = freezeData({
  namespace: "streetfronts",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** A district may require real opposing lanes. The road remains independent
 * of demand for simulation, particular vehicles or even a local vehicle pack. */
export const streetLaneSitePack: SiteProviderPack = freezeData({
  namespace: "streetlanes",
  version: "1.0.0",
  symbols: [
    {
      id: "streetlanes:collector",
      kind: "operation",
      label: "Two-way signed collector: lane width in metres",
      signature: { args: [text, scalar], result: { kind: "boolean" } },
    },
  ],
  recipes: [],
  usage: {
    "streetlanes:collector":
      "Signed frontage group key and width per lane (2.8–3.75 m). Build two opposing lanes on each longitudinal block collector. Leave at least 1.12 m per side within the survey pitch for a flush kerb and clear sidewalk. No vehicle or traffic request.",
  },
});

/** A transverse is an independently commissioned profile, never an inference
 * from two touching pedestrian arms. It can be requested by a different
 * service in the same footprint as the longitudinal collector grant. */
export const streetJunctionSitePack: SiteProviderPack = freezeData({
  namespace: "streetjunctions",
  version: "1.0.0",
  symbols: [
    {
      id: "streetjunctions:transverse",
      kind: "operation",
      label: "Two-way transverse streets: lane width in metres",
      signature: { args: [text, scalar], result: { kind: "boolean" } },
    },
  ],
  recipes: [],
  usage: {
    "streetjunctions:transverse":
      "Signed frontage group and width in metres per lane (2.8–3.75). Connect all collectors in this volume by opposed lanes along each interior cross street with at-grade T and four-way junctions. Requires a streetlanes:collector width for this volume. Allow at least another 1.12 m per side at each profile; terminal streets remain pedestrian.",
  },
});

/** Fresh bilateral consent. Retained T junctions never implicitly acquire
 * a fourth arm, even if their measured heights happen to agree. */
export const collectorBankSitePack: SiteProviderPack = freezeData({
  ...streetJunctionSitePack,
  version: "1.1.0",
  symbols: [
    ...streetJunctionSitePack.symbols,
    {
      id: "streetjunctions:bank",
      kind: "operation",
      label: "Opposing dry collector termini",
      signature: { args: [text, { kind: "geometry" }, text], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...streetJunctionSitePack.usage,
    "streetjunctions:bank":
      "Frontage key, two opposing outer junction centres and the intervening named river. Use once in each of two adjacent subdivided collector districts. Both must request the same transverse lane width and already level dry ground. The two short road ends stop before the water; no span, earthworks or retained edits.",
  },
});
/** The permission applies only to the exact named land, not every page in
 * this world. Counts, native dimensions and independent entrances still bind. */
export const urbanPairSitePack: SiteProviderPack = freezeData({
  namespace: "urbanpairs",
  version: "1.0.0",
  symbols: [
    {
      id: "urbanpairs:subdivide",
      kind: "operation",
      label: "Allow two independent lots on a block page",
      signature: { args: [text], result: { kind: "boolean" } },
    },
  ],
  recipes: [],
  usage: {
    "urbanpairs:subdivide":
      "Signed frontage group key. Commission block streets and permit two distinct buildings per signed page in that exact district (including groups with identical bounds). Each lot keeps a separate dry foundation, full grading collar and street entrance. Set frontage minima separately; no guaranteed sharing and no footprint shrinking.",
  },
});

/** The new permission authorizes only lateral dry earthworks. It never
 * grants a larger owner count, a narrower public walk or a smaller pad.
 * Both services opt in; it is not inherited via the common street bounds. */
export const urbanGradeSitePack: SiteProviderPack = freezeData({
  ...urbanPairSitePack,
  version: "1.1.0",
  symbols: [
    ...urbanPairSitePack.symbols,
    {
      id: "urbanpairs:sidegrade",
      kind: "operation",
      label: "Allow a common lateral grading strip for consenting lots",
      signature: { args: [text], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanPairSitePack.usage,
    "urbanpairs:sidegrade":
      "Signed frontage group key. Also request urbanpairs:subdivide for this role. Allow one lateral earthwork strip in common with another consenting lot on this exact street side and identical grade. Exclusive dry foundations and separate entrances still required. No guaranteed sharing or increase to page capacity.",
  },
});

/** Two exact native page fragments, one stable receipt and one service
 * owner. Both pages separately spend the unchanged physical allowance. */
export const urbanSeamSitePack: SiteProviderPack = freezeData({
  ...urbanGradeSitePack,
  version: "1.2.0",
  symbols: [
    ...urbanGradeSitePack.symbols,
    {
      id: "urbanpairs:seam",
      kind: "operation",
      label: "Allow the front foundation strip to cross one signed page seam",
      signature: { args: [text], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanGradeSitePack.usage,
    "urbanpairs:seam":
      "Signed frontage group key. Also request urbanpairs:subdivide for this role. Station pitch must be a multiple of 1/32768 m (e.g. 7.5 m). Allow one row of a measured building foundation across a signed boundary towards its entrance. The doorway must stay whole. Both pages pay for the owner and may refuse it. Does not require crossing.",
  },
});

/** The lateral option never widens an existing grant. In particular, the
 * legacy seam still belongs to the public-entry end of the foundation. */
export const urbanLateralSitePack: SiteProviderPack = freezeData({
  ...urbanSeamSitePack,
  version: "1.3.0",
  symbols: [
    ...urbanSeamSitePack.symbols,
    {
      id: "urbanpairs:lateral",
      kind: "operation",
      label: "Allow a side foundation cut with the entrance intact at home",
      signature: { args: [text], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanSeamSitePack.usage,
    "urbanpairs:lateral":
      "Signed frontage group key. Also request urbanpairs:seam and urbanpairs:subdivide for that group. Alternatively allow one cross-page side of a real foundation. The entire registered door, its paved approach and landing must stay on the centre page. No corner, rear or combined cuts. Both pages must pay and carry solid support.",
  },
});

/** Restrict a grant with an ordinary region shape, independent of services,
 * floor counts, relative abundance, style or assumed landmark identities. */
export const urbanRimSitePack: SiteProviderPack = freezeData({
  namespace: "urbanrims",
  version: "1.0.0",
  symbols: [
    {
      id: "urbanrims:boundary",
      kind: "operation",
      label: "Clip a district to a surveyed outline",
      signature: { args: [text, { kind: "geometry" }], result: { kind: "boolean" } },
    },
  ],
  recipes: [],
  usage: {
    "urbanrims:boundary":
      "Frontage group key and a simple region of 3–24 station-corner vertices within its signed survey box. Restricts all groups sharing those bounds. Entire dry building collars and road shoulders must fit. Walking collectors may shorten at obstructions; motor streets must keep their complete profiles.",
  },
});

/** One addressable walking artery, not a designer-specific road recipe. */
export const urbanAxisSitePack: SiteProviderPack = freezeData({
  ...urbanRimSitePack,
  version: "1.1.0",
  symbols: [
    ...urbanRimSitePack.symbols,
    {
      id: "urbanrims:promenade",
      kind: "operation",
      label: "Face an oblique neighbourhood promenade",
      signature: { args: [text, { kind: "geometry" }], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanRimSitePack.usage,
    "urbanrims:promenade":
      "Street group and a two-point path between signed station centres. Connect both ends to a dry parallel public approach. Require all premises in these exact bounds to face the metric diagonal. Walking only, 6–10 m pitch, period above 0.39. Long run minus four return cells supports a 1:4 or shallower exact heading with denominator 8, 12 or 16, lateral offset at least six cells. Maximum axis extent 128 cells. Do not combine with motor lanes or subdivision.",
  },
});

/** Preserve the station-wide 1.1 writer on omission. Only this exact
 * edition can authorize inward-set pavement and the corresponding flares. */
export const urbanWalkSitePack: SiteProviderPack = freezeData({
  ...urbanAxisSitePack,
  version: "1.2.0",
  symbols: [
    ...urbanAxisSitePack.symbols,
    {
      id: "urbanrims:sidewalk",
      kind: "operation",
      label: "Clear sidewalk width along a promenade (metres per side)",
      signature: { args: [text, scalar], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanAxisSitePack.usage,
    "urbanrims:promenade":
      "Signed frontage group and path through two station centres. Both ends must connect to the same parallel public road. All premises in these bounds face the oblique walking street. Use 6–10 m pitch and period above 0.39. Maximum run 128 cells, offset at least six. Offset divided by run minus four must be at most 1:4 and exact in eighths, twelfths or sixteenths. No motor lanes. Paired lots require measured sidewalks.",
    "urbanrims:sidewalk":
      "Signed frontage group and clear metres per side, normal to the promenade. A line must be commissioned in the exact same bounds. At least 0.9 m each. Allow 0.247 pitch plus 0.12 m per side for walking core and kerb, then this width. Multiply by the diagonal stretch and stay at least 2 cm inside half pitch. Entry flares and end transitions can be wider. Omit for the original station-wide setback.",
  },
});

/** Planning preference, never a new construction grant. One opted-in
 * service in an exact shared volume applies the same order to every use. */
export const urbanContinuitySitePack: SiteProviderPack = freezeData({
  ...urbanWalkSitePack,
  version: "1.3.0",
  symbols: [
    ...urbanWalkSitePack.symbols,
    {
      id: "urbanrims:continuity",
      kind: "operation",
      label: "Prefer smaller gaps on both sides of this measured promenade",
      signature: { args: [text], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanWalkSitePack.usage,
    "urbanrims:continuity":
      "Signed frontage group key. Declare at most once per common district with a promenade and measured sidewalk. Prefer entrances splitting the largest open stretches on either side. This is search order, not a density guarantee. Exclusions and hard constraints are never weakened.",
  },
});

/** Separately pinned readback of at most two independent premises on one
 * signed page. It introduces no new request vocabulary or generation writer. */
export const densePageSitePack: SiteProviderPack = freezeData({
  namespace: denseReadNamespace,
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Exact authoring of the same bounded signed page format. This is a new
 * catalog lock, not a different meaning for any existing reader or demand. */
export const densePageAuthorSitePack: SiteProviderPack = freezeData({
  namespace: denseAuthorNamespace,
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** New exterior circulation is a capability of this specific implementation.
 * It does not loosen earlier dry frontage grants or reinterpret stored roads. */
export const avenueSitePack: SiteProviderPack = freezeData({
  namespace: "avenue",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** Explicit permission to join two independent derivations. Merely linking
 * the feeder and avenue implementations never creates this authority. */
export const connectorSitePack: SiteProviderPack = freezeData({
  namespace: "connector",
  version: "1.0.0",
  symbols: [],
  recipes: [],
});

/** @param size - Original side, never derived from the distance to a remote zone.
 * @param step - Metres per station. @param zones - Bounded independent additions.
 * @returns Tight envelope, not permission to fill the empty interval between regions. */
function envelope(size: number, step: number, zones: readonly FrontageZone[]) {
  let x = 0,
    z = 0,
    right = size,
    bottom = size;
  for (const box of zones) {
    x = Math.min(x, box.min[0]);
    z = Math.min(z, box.min[1]);
    right = Math.max(right, box.end[0]);
    bottom = Math.max(bottom, box.end[1]);
  }
  return { min: [x * step, -64, z * step], max: [right * step, 256, bottom * step] } as const;
}
/** @param size - Original survey. @param step - Cell pitch in metres.
 * @param zones - Signed, half-open independent zoning declarations.
 * @param shapes - Editable public geometry. @param constraints - The same hard
 * predicate array as local roles, terrain and services. @returns Metric scope. */
export function regionalDraft(
  size: number,
  step: number,
  zones: readonly FrontageZone[],
  shapes: Record<string, ShapeDraft>,
  constraints: ConstraintDraft[],
) {
  if (zones.length) constraints.push(author.require("surveySide", "regional:survey", size));
  for (const [i, zone] of zones.entries()) {
    const key = "frontage" + String(i);
    shapes[key] = {
      kind: "volume",
      min: [zone.min[0] * step, -64, zone.min[1] * step],
      max: [zone.end[0] * step, 256, zone.end[1] * step],
    };
    constraints.push(
      author.require(
        key,
        "regional:frontage",
        zone.id,
        zone.type,
        author.shape(key),
        ...zone.count,
      ),
    );
    if (zone.continuity !== undefined) {
      ensure(Object.is(zone.continuity, true));
      constraints.push(author.require(key + "Continuity", "urbanrims:continuity", zone.id));
    }
    if (zone.maxWallGap !== undefined)
      constraints.push(
        author.require(key + "MaxWallGap", "urbanrims:maxWallGap", zone.id, zone.maxWallGap),
      );
    if (zone.wallShare !== undefined)
      constraints.push(
        author.require(key + "WallShare", "urbanrims:wallShare", zone.id, zone.wallShare),
      );
    if (zone.walkWidth !== undefined)
      constraints.push(
        author.require(key + "Sidewalk", "urbanrims:sidewalk", zone.id, zone.walkWidth),
      );
    if (zone.bank !== undefined) {
      const path = key + "Bank";
      shapes[path] = {
        kind: "path",
        vertices: zone.bank.between.map(([x, z]) => [(x + 0.5) * step, (z + 0.5) * step]),
      };
      constraints.push(
        author.require(path, "streetjunctions:bank", zone.id, author.shape(path), zone.bank.river),
      );
    }
    if (zone.crossLink !== undefined) {
      const path = key + "CrossLink";
      shapes[path] = {
        kind: "path",
        vertices: zone.crossLink.map(([x, z]) => [(x + 0.5) * step, (z + 0.5) * step]),
      };
      constraints.push(author.require(path, "urbanrims:crossLink", zone.id, author.shape(path)));
    }
    if (zone.publicLead !== undefined) {
      const path = key + "Lead";
      shapes[path] = {
        kind: "path",
        vertices: zone.publicLead.map(([x, z]) => [(x + 0.5) * step, (z + 0.5) * step]),
      };
      constraints.push(author.require(path, "urbanrims:lead", zone.id, author.shape(path)));
    }
    if (zone.promenade !== undefined) {
      const path = key + "Promenade";
      shapes[path] = {
        kind: "path",
        vertices: zone.promenade.map(([x, z]) => [(x + 0.5) * step, (z + 0.5) * step]),
      };
      constraints.push(author.require(path, "urbanrims:promenade", zone.id, author.shape(path)));
    }
    if (zone.outline !== undefined) {
      const boundary = key + "Boundary";
      shapes[boundary] = {
        kind: "region",
        vertices: zone.outline.map(([x, z]) => [x * step, z * step]),
      };
      constraints.push(
        author.require(boundary, "urbanrims:boundary", zone.id, author.shape(boundary)),
      );
    }
    if (zone.sharedGrade !== undefined) {
      ensure(Object.is(zone.sharedGrade, true) && Object.is(zone.subdivide, true));
      constraints.push(author.require(key + "Sidegrade", "urbanpairs:sidegrade", zone.id));
    }
    if (zone.pageSeam !== undefined) {
      ensure(Object.is(zone.pageSeam, true) && Object.is(zone.subdivide, true));
      constraints.push(author.require(key + "Seam", "urbanpairs:seam", zone.id));
    }
    if (zone.sideSeam !== undefined) {
      ensure(Object.is(zone.sideSeam, true) && Object.is(zone.pageSeam, true));
      constraints.push(author.require(key + "Lateral", "urbanpairs:lateral", zone.id));
    }
    if (zone.subdivide !== undefined) {
      ensure(Object.is(zone.subdivide, true));
      constraints.push(author.require(key + "Subdivide", "urbanpairs:subdivide", zone.id));
    }
    if (zone.collectorLane !== undefined)
      constraints.push(
        author.require(key + "Collector", "streetlanes:collector", zone.id, zone.collectorLane),
      );
    if (zone.transverseLane !== undefined)
      constraints.push(
        author.require(
          key + "Transverse",
          "streetjunctions:transverse",
          zone.id,
          zone.transverseLane,
        ),
      );
    if (zone.floors)
      constraints.push(author.require(key + "Levels", "regional:levels", zone.id, ...zone.floors));
    if (zone.footprint)
      constraints.push(
        author.require(key + "Footprint", footprintOperation, zone.id, ...zone.footprint),
      );
    if (zone.style)
      constraints.push(
        author.require(
          key + "Palette",
          "regional:palette",
          zone.id,
          zone.style.period,
          zone.style.richness,
          zone.style.hue,
        ),
      );
  }
  return envelope(size, step, zones);
}

function number(term?: Term) {
  ensure(term?.kind === "literal" && typeof term.value === "number");
  return term.value;
}
function label(term?: Term) {
  ensure(term?.kind === "literal" && typeof term.value === "string");
  return term.value;
}

/** @param ir - Admitted immutable intent, including spatial scopes.
 * @param step - Metres per station. @returns Original survey side in stations,
 * unaffected by remote buildings when computing density or parcel coverage. */
export function localSide(ir: GenerationIR, step: number) {
  const side = ir.constraints.find(
    (c) => c.expression.kind === "call" && c.expression.op === "regional:survey",
  )?.expression;
  return side?.kind === "call" ? number(side.args[0]) : gridRatio(ir.scope.max[0] / step);
}

/** @param ir - Authenticated scope, calls and geometry in the ground frame.
 * @param step - Metres per station, shared with the original terrain.
 * @returns Normalized zones after exact closure over sparse signed declarations.
 * Floor and palette clauses can precede or follow their zone; orphan clauses,
 * partial-station rounding or enlarging the scope confer no authority. */
export function projectRegions(ir: GenerationIR, step: number) {
  const size = localSide(ir, step),
    zones: FrontageZone[] = [];
  const outlines = new Map<string, readonly Cell[]>();
  const banks = new Map<string, readonly [Cell, Cell]>();
  const rivers = new Map<string, string>();
  const links = new Map<string, readonly [Cell, Cell]>();
  const leads = new Map<string, readonly [Cell, Cell]>();
  const axes = new Map<string, readonly [Cell, Cell]>();
  // Region shapes in the common IR are metric, even west/north of the
  // survey origin. Reject off-grid vertices rather than silently snapping.
  const cell = (v: number) => {
    const n = gridRatio(v / step);
    ensure(Number.isSafeInteger(n) && n * step === v);
    return n;
  };
  const continuity = new Set<string>();
  const grades = new Set<string>();
  const seams = new Set<string>();
  const lateral = new Set<string>();
  const subdivisions = new Set<string>();
  const shares = new Map<string, number>();
  const gaps = new Map<string, number>();
  const sidewalks = new Map<string, number>();
  const collectors = new Map<string, number>(),
    transverses = new Map<string, number>();
  const styles = new Map<string, SiteStyle>(),
    floors = new Map<string, Cell>();
  const footprints = new Map<string, StreetFootprint>();
  let surveys = 0;
  for (const clause of ir.constraints) {
    const { expression: t } = clause;
    if (t.kind !== "call") continue;
    if (t.op === footprintOperation) {
      const key = label(t.args[0]);
      const bounds = t.args.slice(1).map(number);
      ensure(clause.strength === "hard" && !clause.inherited && !t.connective);
      ensure(!footprints.has(key) && validStreetFootprint(bounds));
      footprints.set(key, bounds);
      continue;
    }
    if (
      t.op === "streetjunctions:bank" ||
      t.op === "urbanrims:crossLink" ||
      t.op === "urbanrims:promenade" ||
      t.op === "urbanrims:lead"
    ) {
      const lines =
        t.op === "streetjunctions:bank"
          ? banks
          : t.op === "urbanrims:crossLink"
            ? links
            : t.op === "urbanrims:lead"
              ? leads
              : axes;
      const key = label(t.args[0]),
        ref = t.args[1];
      ensure(!lines.has(key) && ref?.kind === "shape");
      const path = ir.shapes[ref.shape];
      ensure(path?.kind === "path" && path.vertices.length === 2);
      const station = (v: number) => {
        const n = gridRatio(v / step - 0.5);
        ensure(Number.isSafeInteger(n) && (n + 0.5) * step === v);
        return n;
      };
      const [a, b] = path.vertices.map(([x, z]) => [station(x), station(z)] as const);
      ensure(a && b);
      if (t.op === "streetjunctions:bank") {
        rivers.set(key, label(t.args[2]));
        lines.set(key, a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a]);
      } else lines.set(key, [a, b]);
      continue;
    }
    if (t.op === "urbanrims:boundary") {
      const key = label(t.args[0]),
        ref = t.args[1];
      ensure(!outlines.has(key) && ref?.kind === "shape");
      const region = ir.shapes[ref.shape];
      ensure(
        region?.kind === "region" && region.vertices.length >= 3 && region.vertices.length <= 24,
      );
      outlines.set(
        key,
        region.vertices.map(([x, z]) => [cell(x), cell(z)] as const),
      );
      continue;
    }
    if (t.op === "urbanrims:continuity") {
      const key = label(t.args[0]);
      ensure(!continuity.has(key));
      continuity.add(key);
      continue;
    }
    if (t.op === "urbanpairs:sidegrade") {
      const key = label(t.args[0]);
      ensure(!grades.has(key));
      grades.add(key);
      continue;
    }
    if (t.op === "urbanpairs:seam") {
      const key = label(t.args[0]);
      ensure(!seams.has(key));
      seams.add(key);
      continue;
    }
    if (t.op === "urbanpairs:lateral") {
      const key = label(t.args[0]);
      ensure(!lateral.has(key));
      lateral.add(key);
      continue;
    }
    if (t.op === "urbanpairs:subdivide") {
      const key = label(t.args[0]);
      ensure(!subdivisions.has(key));
      subdivisions.add(key);
      continue;
    }
    if (
      t.op === "urbanrims:maxWallGap" ||
      t.op === "urbanrims:wallShare" ||
      t.op === "urbanrims:sidewalk" ||
      t.op === "streetlanes:collector" ||
      t.op === "streetjunctions:transverse"
    ) {
      const key = label(t.args[0]);
      const target =
        t.op === "urbanrims:maxWallGap"
          ? gaps
          : t.op === "urbanrims:wallShare"
            ? shares
            : t.op === "urbanrims:sidewalk"
              ? sidewalks
              : t.op === "streetlanes:collector"
                ? collectors
                : transverses;
      ensure(!target.has(key));
      target.set(key, number(t.args[1]));
      continue;
    }
    if (!t.op.startsWith("regional:")) continue;
    if (t.op === "regional:survey") {
      surveys++;
      continue;
    }
    const a = t.args,
      id = label(a[0]);
    if (t.op === "regional:palette") {
      ensure(!styles.has(id));
      styles.set(id, { period: number(a[1]), richness: number(a[2]), hue: number(a[3]) });
    } else if (t.op === "regional:levels") {
      ensure(!floors.has(id));
      floors.set(id, [number(a[1]), number(a[2])]);
    } else {
      ensure(t.op === "regional:frontage" && a[2]?.kind === "shape");
      const s = ir.shapes[a[2].shape];
      ensure(s?.kind === "volume" && s.min[1] === -64 && s.max[1] === 256);
      zones.push({
        id,
        type: label(a[1]),
        min: [cell(s.min[0]), cell(s.min[2])],
        end: [cell(s.max[0]), cell(s.max[2])],
        count: [number(a[3]), number(a[4])],
      });
    }
  }
  ensure(surveys === (zones.length ? 1 : 0));
  const expected = envelope(size, step, zones);
  const { min, max } = ir.scope;
  if (zones.length)
    ensure(
      expected.min.every((v, i) => v === min[i]) && expected.max.every((v, i) => v === max[i]),
    );
  else {
    // Preserve previous square-scope admission exactly, including the existing
    // four-ulp ratio policy for e.g. a hand-entered decimal metric edge.
    ensure(min[0] === 0 && min[1] === -64 && min[2] === 0 && max[0] === max[2] && max[1] === 256);
  }
  const frontages = zones.map((z) => {
    ensure(!grades.has(z.id) || subdivisions.has(z.id));
    ensure(!lateral.has(z.id) || seams.has(z.id));
    ensure(!seams.has(z.id) || subdivisions.has(z.id));
    const maxWallGap = gaps.get(z.id);
    gaps.delete(z.id);
    const wallShare = shares.get(z.id);
    shares.delete(z.id);
    const walkWidth = sidewalks.get(z.id);
    sidewalks.delete(z.id);
    const between = banks.get(z.id),
      river = rivers.get(z.id);
    banks.delete(z.id);
    const crossLink = links.get(z.id);
    links.delete(z.id);
    const publicLead = leads.get(z.id);
    leads.delete(z.id);
    const promenade = axes.get(z.id);
    axes.delete(z.id);
    const outline = outlines.get(z.id);
    outlines.delete(z.id);
    const collectorLane = collectors.get(z.id);
    collectors.delete(z.id);
    const transverseLane = transverses.get(z.id);
    transverses.delete(z.id);
    const style = styles.get(z.id),
      levels = floors.get(z.id);
    styles.delete(z.id);
    floors.delete(z.id);
    const footprint = footprints.get(z.id);
    footprints.delete(z.id);
    return {
      ...z,
      ...(footprint && { footprint }),
      ...(wallShare !== undefined && { wallShare }),
      ...(maxWallGap !== undefined && { maxWallGap }),
      ...(walkWidth !== undefined && { walkWidth }),
      ...(between && river !== undefined && { bank: { between, river } }),
      ...(crossLink && { crossLink }),
      ...(publicLead && { publicLead }),
      ...(promenade && { promenade }),
      ...(outline && { outline }),
      ...(continuity.delete(z.id) && { continuity: true as const }),
      ...(grades.delete(z.id) && { sharedGrade: true as const }),
      ...(lateral.delete(z.id) && { sideSeam: true as const }),
      ...(seams.delete(z.id) && { pageSeam: true as const }),
      ...(subdivisions.delete(z.id) && { subdivide: true as const }),
      ...(collectorLane !== undefined && { collectorLane }),
      ...(transverseLane !== undefined && { transverseLane }),
      ...(style && { style }),
      ...(levels && { floors: levels }),
    };
  });
  ensure(
    gaps.size === 0 &&
      shares.size === 0 &&
      sidewalks.size === 0 &&
      banks.size === 0 &&
      links.size === 0 &&
      leads.size === 0 &&
      axes.size === 0 &&
      outlines.size === 0 &&
      continuity.size === 0 &&
      grades.size === 0 &&
      lateral.size === 0 &&
      seams.size === 0 &&
      subdivisions.size === 0 &&
      styles.size === 0 &&
      floors.size === 0 &&
      collectors.size === 0 &&
      transverses.size === 0 &&
      footprints.size === 0,
  );
  return { size, frontages };
}

/** Signed sidewalk scopes can prove a diagonal exterior against the actual
 * native body instead of the corners of its axis-aligned bounding box.
 * No new author symbol and no added right to share land or consume work. */
export const urbanSupportSitePack: SiteProviderPack = freezeData({
  ...urbanContinuitySitePack,
  version: "1.4.0",
});

/** A director may require the projection of a public outlet through a
 * surveyed district. This is a finite geometric demand, NOT an instruction
 * to change the world's general road randomness or an existing save. */
export const urbanLeadSitePack: SiteProviderPack = freezeData({
  ...urbanSupportSitePack,
  version: "1.5.0",
  symbols: [
    ...urbanSupportSitePack.symbols,
    {
      id: "urbanrims:lead",
      kind: "operation",
      label: "Hold a public road on its outlet axis between signed limits",
      signature: { args: [text, { kind: "geometry" }], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanSupportSitePack.usage,
    "urbanrims:lead":
      "One existing public approach in this street district. Two signed station centres on its projected axis, 6–128 cells apart, with dry shoulders in the district. First and last two rows are transition allowances. Do not use to make a new outlet or edit a retained road.",
  },
});

/** The exact checked prefix of a signed neighborhood can prove unchanged
 * pages on one additional infill step. This changes optional capacity,
 * not authored geometry or the meaning of previously issued permits. */
export const urbanCapacitySitePack: SiteProviderPack = freezeData({
  ...urbanLeadSitePack,
  version: "1.6.0",
  // Usage is part of the immutable catalog. Correct the historical v1.5
  // description here, retaining its exact archived wire meaning. Both
  // editions enforce the original full 10–128 station validator.
  usage: {
    ...urbanLeadSitePack.usage,
    "urbanrims:lead":
      "One existing public approach in this street district. Two signed station centres on its projected axis, 10–128 cells apart, with dry shoulders in the district. Each end keeps one original join, one tangent and two transition rows. Do not use to make a new outlet or edit a retained road.",
  },
});

/** An opt-in search order for real addresses along one shared oblique street.
 * Uses the same operation and physical grants. Only the new catalog can draw
 * a different arrangement from the same explicitly requested preference. */
export const urbanSpacingSitePack: SiteProviderPack = freezeData({
  ...urbanCapacitySitePack,
  version: "1.7.0",
  usage: {
    ...urbanCapacitySitePack.usage,
    "urbanrims:continuity":
      "Signed frontage group key. Declare at most once per common district with a promenade and measured sidewalk. Prefer distributing the required premises across both sides using available lot widths and unoccupied lengths. This is a bounded preference, not a density guarantee. It grants no subdivision, page cut or right to build on protected ground.",
  },
});

/** Measured coverage restricts already requested street uses. It grants
 * no extra station, partition, storey, source or right to change a road. */
export const urbanWallShareSitePack: SiteProviderPack = freezeData({
  ...urbanSpacingSitePack,
  version: "1.8.0",
  symbols: [
    ...urbanSpacingSitePack.symbols,
    {
      id: "urbanrims:wallShare",
      kind: "operation",
      label: "Minimum measured ground-wall share per street side",
      signature: { args: [text, scalar], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanSpacingSitePack.usage,
    "urbanrims:wallShare":
      "Signed frontage group key and minimum fraction above zero through 1. Require this much ground-floor building frontage on EACH side of the entire surveyed promenade. Count both end hubs, transitions and all gaps in its length. Set once per district with a measured sidewalk; specify exact counts for all services sharing these bounds. A missing physical wall witness cannot satisfy the requirement. No implied permissions or extra buildings.",
  },
});

/** Do not upgrade the interpretation of archived road geometry. For an
 * independently pinned installation, the exact displacement of the two
 * interior cuts is now itself an admissible integer tangent. */
export const urbanBearingSitePack: SiteProviderPack = freezeData({
  ...urbanWallShareSitePack,
  version: "1.9.0",
  usage: {
    ...urbanWallShareSitePack.usage,
    "urbanrims:promenade":
      "Signed frontage group and two integer station centres. Both ends must connect to the same parallel public road. All premises in these bounds face the surveyed walking street. Use 6–10 m pitch, period above 0.39. Offset at least six cells and at most one quarter of the long run minus four return cells. Maximum run 128 cells. The exact interior bearing is mandatory, without snapping. No motor lanes. Paired lots require measured sidewalks.",
  },
});

/** Distinct from area coverage: two streets with the same occupied
 * fraction can have radically different uninterrupted blank distances. */
export const urbanGapSitePack: SiteProviderPack = freezeData({
  ...urbanBearingSitePack,
  version: "1.10.0",
  symbols: [
    ...urbanBearingSitePack.symbols,
    {
      id: "urbanrims:maxWallGap",
      kind: "operation",
      label: "Maximum street-wall gap per side (m)",
      signature: { args: [text, scalar], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanBearingSitePack.usage,
    "urbanrims:maxWallGap":
      "Signed frontage group key and positive metres. Bound each blank interval of the full straight promenade tangent on EACH side, including both ends of that tangent. Count parks and protected gaps, never fill them without authorization. Excludes turning hubs and tapers. Require at least one measured ground-floor front on each side. Specify once per district with a measured sidewalk and exact counts for every service. Can combine with wallShare, which still uses the longer full street including both returns.",
  },
});

/** Existing public lines remain independent until both grants name
 * the same dry transverse. Never infer a crossing from proximity. */
export const urbanLinkSitePack: SiteProviderPack = freezeData({
  ...urbanGapSitePack,
  version: "1.11.0",
  symbols: [
    ...urbanGapSitePack.symbols,
    {
      id: "urbanrims:crossLink",
      kind: "operation",
      label: "Shared walking route between two surveyed public leads",
      signature: { args: [text, { kind: "geometry" }], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanGapSitePack.usage,
    "urbanrims:crossLink":
      "Signed frontage group key and two station centres 10–128 cells apart. Specify the same transverse in EACH neighbouring street district, once per district. Both must have measured promenades and parallel public leads. Join the straight public axes at least five stations inside both lead limits. The grants must abut, with a dry graded path and one free station either side. No water, traffic, bridge or retained-world edits.",
  },
});

/** Same Director operations. Only the local reservation for an independently
 * measured single-page contact changes, so do not revise older draws. */
export const urbanContactSitePack: SiteProviderPack = freezeData({
  ...urbanLinkSitePack,
  version: "1.12.0",
});

/** New typed group constraint on already measurable native bodies. Buildings,
 * parcel and page authorities still come from their exact installed contracts. */
export const urbanFootprintSitePack: SiteProviderPack = freezeData({
  ...urbanContactSitePack,
  version: "1.13.0",
  symbols: [
    ...urbanContactSitePack.symbols,
    {
      id: footprintOperation,
      kind: "operation",
      label: "Bound the native building width and depth of each frontage premise",
      signature: { args: [text, scalar, scalar, scalar, scalar], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...urbanContactSitePack.usage,
    [footprintOperation]:
      "Signed frontage group, minimum and maximum width, then minimum and maximum depth. Positive integer millimetres, inclusive. Width follows the local façade; depth follows its approach direction. Bounds each actual native building body including bays and overhangs, not its plot, sidewalk or access strip. Specify once per group.",
  },
});
