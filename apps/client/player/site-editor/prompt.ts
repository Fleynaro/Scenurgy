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
      "Square site JSON object. Omitted items, links and samples are empty. Include requested features only.",
      "size=25 (5..48 whole cells/side), cellSize=4 (1..10 m/cell), relief=0 (0..40 m), vegetation=0 (0..1 density), rivers=0, lakes=0 (0..3 extra generated courses/basins each). For a river in a specific position paint a continuous water line and leave rivers=0 to avoid another course. [x,z] are integer cells 0..size-1, east +x, south +z.",
      "features[] are {id,kind,area?,near?:{feature,distance?}}. Named river (continuous stream), lake, clearing, forest or rock, auto located. area=exact cell count for dry patches only. near bounds minimum cell distance to another named feature. Named waters add to anonymous rivers/lakes, max 3 per kind. Use vegetation for widespread woodland.",
      ...(vocabulary.district
        ? [
            "features[].zones=[region IDs] intersects named polygons. Whole lake or dry patch inside; river flows through. To require a real bridge, set crossing:true on such a named river. Both dry supports and the full deck stay in the intersection. Use a shared region for related goals; leave exact positions, bank and stream course to the solver.",
          ]
        : []),
      "style={period,richness,hue}. Defaults 0.2,0.58,28. Period 0..1 traditional→advanced, richness 0..1 plain→ornate, hue 0..360 degrees. Item style overrides individual site values.",
      "items[] take a form string or {form,id?,amount?,density?,coverage?,include?,terrain?,count?,uses?,pin?,region?,zones?,floors?,style?}. A goal used as form activates its function and inferred supports. Concrete stock alone stays idle. uses lists distinct goals on this item. Installed form[width x depth in cells,default/max floors]=goals (unmarked 1x1,1 floor). Use qualified external type IDs as form and registered unary operation IDs in uses. Additional entries are discoverable through the catalog. " +
        vocabulary.stockGuide +
        ".",
      "Prefer amount:[min,max] for a population, [n,n] for exact. density:[min,max] is objects per hectare of site or region. coverage:[min,max] is foundation area fraction 0..1 (e.g. 0.25..0.4 for a dense district). Top-level limits:[{form,max}] caps all providers of that form or use, even inferred ones. Zero forbids. Group bounds require at least one member. All constraints and links apply to EACH member. include:[item IDs] counts named compatible members in that total. Use count only for individually numbered copies.",
      'Item terrain[] are {kind:"near"|"apart"|"inside",feature:"feature ID",distance?}. Bound minimum Manhattan steps from footprint to that feature, default 1. inside requires all footprint cells, omit distance. E.g. {"features":[{"id":"bay","kind":"lake"}],"items":[{"form":"rest","amount":[2,4],"terrain":[{"kind":"near","feature":"bay"}]}]}.',
      "count=1. Omitted id generates form-1, form-2, etc. Qualified names use a dot in local IDs. A named batch generates id-1..id-count. Unique IDs start with an ASCII letter, then letters/digits/_.-, max 128 characters. Max 80 items including inferred supports. pin=[x,z] fixes centre. region=[minX,minZ,maxX,maxZ] contains entire footprint, inclusive. floors is whole 1..12 within stock capacity. Leave footprint and access space. Stock boats need water and a dry landing. Other providers declare their own surface requirements. Delegate positions unless required.",
      "links[] use {from,to,kind,distance?} between distinct item IDs. connect requests a walkable route, distance=1. near/apart are maximum/minimum Manhattan centre distances. west/north place from at least that many cells west/north of to, minimum one. Reverse endpoints for east/south. distance=1 by default, integer 0..96. For servedBy omit distance. Services must fit within five cell steps. Each working surface needs its own reachable seat.",
      siteUsage["site:servedBy"],
      "Optional zones:[{id,vertices:[[x,z],...]}] are simple polygons of integer grid CORNERS 0..size, implicit closure. Set item zones:[id,...] to constrain all footprint cells to every named zone including nested parents. courses:[{id,layer,vertices:[[x,z],...]}] are ordered water/road/clear/exclude lines through cell centres 0..size-1. Max 16 of each, 64 vertices each, unique names up to 120 characters.",
      "samples[] use {at:[x,z],layer,value?,lineTo?:[x,z],fillTo?:[x,z]}. Choose one point, cardinal line to endpoint, or inclusive rectangle to opposite corner. value=1. water/road/exclude/clear take 0 or 1 for absence/presence. Exclusion blocks routes and objects. clear=1 forbids forest and rock, clear=0 requires some cover. forest/rock fix density 0..1. height=0..1 times relief. Missing samples are free, zero is explicit. Layers coexist. Leave dry approaches for crossings. Max 4096 painted cell visits and 4096 links.",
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
                  .map((l) => l.from + " → " + l.to + " (" + relations[l.kind] + ")")
                  .join(" · ") + (s.links.length > 4 ? ` +${String(s.links.length - 4)}` : ""),
            }
          : {}),
      };
    },
  };
}
/** Synchronous standalone entry point for the original pinned vocabulary. */
export const sitePromptField = createSitePromptField(standardVocabulary);
