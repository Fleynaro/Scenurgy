import { canonicalJson, ContractFault, parseLocalId } from "@scenurgy/contracts";
import { siteUsage } from "@scenurgy/settlement-pack";
import type { Cell, SiteSketch, SketchItem } from "@scenurgy/settlement-pack";
import type { PromptField } from "../capabilities/contract";
import { readSiteSketch } from "./read";
import { standardVocabulary, type SketchVocabulary } from "./vocabulary";
import { addItems, cellBounds, cellKey, cellMeasure, layers, lineCells, relations } from "./sketch";

// The manual editor opens a creek example. A description starts with an unmarked site.
const empty: SiteSketch = {
  size: 25,
  cellSize: 4,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style: { period: 0.2, richness: 0.58, hue: 28 },
  items: [],
  links: [],
  samples: [],
};
/** @param input - Canonical JSON node. @param path - Location in the field.
 * @returns The supplied record, preserving unknown keys for the ordinary sketch reader. */
function record(input: unknown, path: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ContractFault("InvalidRequirement", path, "Expected a sketch object");
  return input as Record<string, unknown>;
}

/** @param input - Canonical JSON node. @param limit - Form budget before expansion.
 * @param path - Array location. @returns Input entries in author order. */
function entries(input: unknown, limit: number, path: string): readonly unknown[] {
  if (!Array.isArray(input))
    throw new ContractFault("InvalidRequirement", path, "Expected an array");
  if (input.length > limit)
    throw new ContractFault("BudgetExceeded", path, "Sketch array is too large");
  return input;
}

/** @param input - Coordinate of a compact paint stroke. @param size - Validated grid width.
 * @param path - Endpoint location. @returns Integer X/Z bounded before rasterizing any stroke. */
function cell(input: unknown, size: number, path: string): Cell {
  if (
    !Array.isArray(input) ||
    input.length !== 2 ||
    !input.every((n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < size)
  )
    throw new ContractFault("InvalidRequirement", path, "Expected an X/Z cell inside the site");
  return [input[0] as number, input[1] as number];
}

/** @param rows - Untrusted point, line or rectangle samples. @param size - Validated square width.
 * @returns Sparse samples. Touching strokes can share endpoints. Conflicting values are rejected.
 * Each touched station spends the same budget, including repeated visits to earlier marks. */
function expandSamples(rows: unknown, size: number) {
  const marks = new Map<string, { at: Cell; layer: string; value: unknown }>();
  let visits = 0;
  for (const [index, input] of entries(rows, 4096, "/samples").entries()) {
    const path = "/samples/" + String(index);
    const { at, layer, value = 1, lineTo, fillTo, ...extra } = record(input, path);
    if (Object.keys(extra).length || typeof layer !== "string" || !Object.hasOwn(layers, layer))
      throw new ContractFault("InvalidRequirement", path, "Unknown sample field or layer");
    if (lineTo !== undefined && fillTo !== undefined)
      throw new ContractFault("InvalidRequirement", path, "Choose one paint stroke shape");
    const start = cell(at, size, path + "/at");
    const mark = (point: Cell) => {
      if (++visits > 4096)
        throw new ContractFault("BudgetExceeded", path, "Paint exceeds 4,096 cell visits");
      const key = layer + "/" + cellKey(point);
      const previous = marks.get(key);
      if (previous && previous.value !== value)
        throw new ContractFault(
          "InvalidRequirement",
          path,
          "Conflicting values for the same layer and cell",
        );
      marks.set(key, { at: point, layer, value });
    };
    if (lineTo !== undefined) {
      for (const point of lineCells(start, cell(lineTo, size, path + "/lineTo"))) mark(point);
    } else if (fillTo !== undefined) {
      const [left, top, right, bottom] = cellBounds(start, cell(fillTo, size, path + "/fillTo"));
      for (let z = top; z <= bottom; z++) for (let x = left; x <= right; x++) mark([x, z]);
    } else mark(start);
  }
  return [...marks.values()];
}

/** @param input - Untrusted provider field. @param vocabulary - Pinned, data-only authoring choices.
 * @returns Valid basic-form bytes. Bound JSON before
 * copying optional fields or expanding counts. The shared reader checks each ordinary field,
 * and the caller still submits the compiled request to the installed admission gateway. */
function encode(input: unknown, vocabulary: SketchVocabulary): string {
  canonicalJson(input);
  const { items = [], links = [], samples = [], style = {}, ...landscape } = record(input, "");
  const base = readSiteSketch(
    canonicalJson({
      ...empty,
      ...landscape,
      style: { ...empty.style, ...record(style, "/style") },
    }),
    vocabulary,
  );
  let named = base;
  const expanded: Record<string, unknown>[] = [];
  for (const [index, entry] of entries(items, 80, "/items").entries()) {
    const path = "/items/" + String(index);
    const {
      form,
      id,
      count = 1,
      style: finish,
      ...options
    } = record(typeof entry === "string" ? { form: entry } : entry, path);
    if (typeof form !== "string" || !Object.hasOwn(vocabulary.items, form))
      throw new ContractFault("InvalidRequirement", path + "/form", "Unknown site goal or form");
    if (typeof count !== "number")
      throw new ContractFault(
        "InvalidRequirement",
        path + "/count",
        "Expected an integer quantity",
      );
    const next = addItems(
      named,
      id === undefined ? "" : parseLocalId(id, path + "/id"),
      form as SketchItem["form"],
      count,
    );
    const appearance =
      finish === undefined ? {} : { style: { ...base.style, ...record(finish, path + "/style") } };
    for (const role of next.items.slice(named.items.length))
      expanded.push({ ...role, ...options, ...appearance });
    named = next;
  }
  const relationships = entries(links, 4096, "/links").map((entry, index) => {
    const row = record(entry, "/links/" + String(index));
    return row.kind === "servedBy" ? row : { distance: 1, ...row };
  });
  const raw = canonicalJson({
    ...base,
    items: expanded,
    samples: expandSamples(samples, base.size),
    links: relationships,
  });
  const checked = readSiteSketch(raw, vocabulary);
  const ids = new Set(checked.items.map((item) => item.id));
  for (const [index, { from, to }] of checked.links.entries())
    if (from === to || !ids.has(from) || !ids.has(to))
      throw new ContractFault(
        "InvalidRequirement",
        "/links/" + String(index),
        "Choose two distinct named items",
      );
  return raw;
}

/** @param vocabulary - Same installed offers and operations as the manual field.
 * @returns A bounded guide, strict field encoder and lossless selection summary. */
export function createSitePromptField(vocabulary: SketchVocabulary): PromptField {
  return {
    guide: [
      "Site JSON. Omit unrequested fields. Empty items/links/samples by default.",
      "size=25 (5..48 integer), cellSize=4 (1..10 m), relief=0 (0..40 m), vegetation=0 (0..1), rivers/lakes=0 (0..3 extra each). Cells [x,z]=0..size-1. +x east,+z south. To locate a river exactly, paint water and do not request another.",
      "features[]:{id,kind,area?,near?:{feature,distance?}}. Kinds river/lake/clearing/forest/rock. area=exact dry patch cells. near=maximum minimum cell distance. Named water adds to anonymous water within per-kind limits. vegetation is the general canopy.",
      ...(vocabulary.district
        ? [
            "features[].zones=[polygon IDs]. Lake or dry patch stays inside; river passes through. crossing:true requires a supported bridge across that river in the common region. Delegate stream/bank/deck positions.",
          ]
        : []),
      ...(vocabulary.traverse
        ? [
            "connect via?:river ID with crossing:true. Opposite banks; all pairs via this river share a deck.",
          ]
        : []),
      "style={period,richness,hue} (0.2,0.58,28). First two 0..1 (traditional→advanced, plain→ornate); hue 0..360. Override item style independently.",
      "items[]: form or {form,id?,amount?,density?,coverage?,include?,terrain?,count?,uses?,pin?,region?,zones?,floors?,style?}. Abstract form activates that function; concrete stock stays idle unless uses lists goals. Codes: form[width×depth in cells,default/max floors]=goals. Unmarked=1×1 and one floor. Use qualified external IDs and unary uses. " +
        vocabulary.stockGuide,
      "Population amount:[min,max] (exact [n,n]); density=objects per hectare, coverage=foundation fraction 0..1 (both same range shape). Group minimum≥1; include counts named compatible members; obligations apply to each. limits:[{form,max}] counts all stock/use matches incl inferred; 0 forbids. count=1 is individually numbered copies.",
      'Item terrain[]:{kind:"near"|"apart"|"inside",feature,distance?}. Manhattan cells from footprint. near=max, apart=min, default 1; inside=whole footprint, no distance.',
      "IDs: ASCII letter then letters/digits/_.-, max 128; omit for form-1, etc. Batch ids append -1,... Max 80 items incl inferred. pin=[x,z] fixes centre. region=[minX,minZ,maxX,maxZ] is inclusive footprint. floors integer 1..12 if compatible. Boats need water + dry landing.",
      "links[]:{from,to,kind,distance?}. Distinct IDs. connect=walkable route, distance=1. near/apart=max/min Manhattan centre distance. west/north at least 1 cell, invert endpoints for east/south. Default 1, integer 0..96. servedBy no distance, within 5 steps; dedicated reachable seating per work surface.",
      siteUsage["site:servedBy"],
      "zones:[{id,vertices:[[x,z],...]}] are simple implicit-closed polygons of grid corners 0..size. Item zones intersects all polygons. courses:[{id,layer,vertices:[[x,z],...]}] ordered water/road/clear/exclude polylines on cell centres. 16 each, 64 points, unique IDs ≤120.",
      "samples[]:{at:[x,z],layer,value?,lineTo?,fillTo?}. Cell, cardinal stroke or inclusive rectangle; value=1. Binary water/road/exclude/clear, or 0..1 forest/rock density and height fraction of relief. exclude blocks stock+routes; clear=1 forbids forest/rock; clear=0 requires cover. Layers coexist, omitted is free. Dry approaches for crossings. Max 4096 painted visits and links.",
      'Example {"items":[{"id":"desk","form":"table","uses":["work"]}]}.',
    ].join("\n"),
    encode: (input) => encode(input, vocabulary),
    summary(encoded) {
      const s = readSiteSketch(encoded, vocabulary),
        span = Number((s.size * s.cellSize).toFixed(3));
      const counts = new Map<string, number>();
      for (const item of s.items) {
        if (item.amount || item.density || item.coverage) continue;
        const name = vocabulary.items[item.form] ?? item.form;
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      const rivers = s.rivers + (s.features?.filter((f) => f.kind === "river").length ?? 0),
        lakes = s.lakes + (s.features?.filter((f) => f.kind === "lake").length ?? 0);
      const selections = s.items.filter(
        (i) => i.amount || i.density || i.coverage || i.terrain?.length,
      );
      const marks = Array.from(new Set(s.samples.map((p) => layers[p.layer])));
      return {
        Survey: `${String(span)} × ${String(span)} m · ${String(s.size)} cells per side`,
        Terrain: `${String(s.relief)} m relief · ${String(Number((s.vegetation * 100).toFixed(2)))}% background vegetation`,
        "Generated water": `${String(rivers)} river${rivers === 1 ? "" : "s"} · ${String(lakes)} lake${lakes === 1 ? "" : "s"}`,
        ...(s.zones?.length && {
          Regions: s.zones
            .map(
              (z) =>
                z.id +
                " · " +
                ([...s.items, ...(s.features ?? [])]
                  .filter((i) => i.zones?.includes(z.id))
                  .map((i) => i.id)
                  .join(", ") || "unassigned"),
            )
            .join("; "),
        }),
        ...(s.courses?.length && {
          Courses: s.courses
            .map(
              (c) =>
                c.id + " · " + layers[c.layer] + " · " + String(c.vertices.length) + " vertices",
            )
            .join("; "),
        }),
        ...(s.limits?.length && {
          "Maximum totals": s.limits.map((l) => l.form + " ≤ " + String(l.max)).join(", "),
        }),
        ...(s.features?.length && {
          "Named terrain": s.features
            .map(
              (f) =>
                f.id +
                " · " +
                f.kind +
                (f.crossing ? " with bridge" : "") +
                (f.zones?.length
                  ? (f.kind === "river" ? " through " : " inside ") + f.zones.join(" ∩ ")
                  : "") +
                (f.area ? " × " + cellMeasure(f.area) : "") +
                (f.near ? " within " + cellMeasure(f.near.distance) + " of " + f.near.feature : ""),
            )
            .join(", "),
        }),
        ...(selections.length && {
          "Group and terrain constraints": selections
            .map((i) =>
              [
                i.id,
                vocabulary.items[i.form] ?? i.form,
                i.amount?.join("–"),
                i.coverage && i.coverage.join("–") + " foundation fraction",
                i.density && i.density.join("–") + "/ha",
                i.include && "including " + i.include.join(", "),
                ...(i.terrain?.map(
                  (t) =>
                    t.kind +
                    " " +
                    t.feature +
                    (t.kind === "inside" ? "" : " " + cellMeasure(t.distance)),
                ) ?? []),
              ]
                .filter(Boolean)
                .join(" "),
            )
            .join(" · "),
        }),
        ...(counts.size
          ? {
              "Requested objects and uses": Array.from(
                counts,
                ([name, n]) => `${name} × ${String(n)}`,
              ).join(" · "),
            }
          : {}),
        ...(marks.length ? { "Painted layers": marks.join(", ") } : {}),
        ...(s.links.length
          ? {
              Connections:
                s.links
                  .slice(0, 4)
                  .map(
                    (l) =>
                      l.from +
                      " → " +
                      l.to +
                      " (" +
                      relations[l.kind] +
                      (l.via ? " across " + l.via : "") +
                      ")",
                  )
                  .join(" · ") + (s.links.length > 4 ? ` +${String(s.links.length - 4)}` : ""),
            }
          : {}),
      };
    },
  };
}
/** Synchronous standalone entry point for the original pinned vocabulary. */
export const sitePromptField = createSitePromptField(standardVocabulary);
