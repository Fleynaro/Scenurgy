import { canonicalJson, ContractFault, parseLocalId } from "@scenurgy/contracts";
import { siteServicePairs } from "@scenurgy/settlement-pack";
import type { Cell, SiteSketch, SketchItem } from "@scenurgy/settlement-pack";
import type { PromptField } from "../capabilities/contract";
import { readSiteSketch } from "./read";
import { standardVocabulary, type SketchVocabulary } from "./vocabulary";
import {
  addItems,
  addScopedPopulationRoles,
  cellBounds,
  cellKey,
  cellMeasure,
  layers,
  lineCells,
  relations,
} from "./sketch";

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
      count,
      eachZone,
      style: finish,
      ...options
    } = record(typeof entry === "string" ? { form: entry } : entry, path);
    if (typeof form !== "string" || !Object.hasOwn(vocabulary.items, form))
      throw new ContractFault("InvalidRequirement", path + "/form", "Unknown site goal or form");
    if (count !== undefined && typeof count !== "number")
      throw new ContractFault(
        "InvalidRequirement",
        path + "/count",
        "Expected an integer quantity",
      );
    const name = id === undefined ? "" : parseLocalId(id, path + "/id");
    let next: SiteSketch;
    if (eachZone === undefined)
      next = addItems(named, name, form as SketchItem["form"], count ?? 1);
    else {
      const source = path + "/eachZone";
      // This shorthand is a scope choice, not a replacement for an explicit
      // pinned member, another scope, or separately addressable numbered copies.
      if (
        count !== undefined ||
        ["zones", "pin", "include"].some((key) => Object.hasOwn(options, key)) ||
        !["amount", "density", "coverage"].some((key) => Object.hasOwn(options, key))
      )
        throw new ContractFault(
          "InvalidRequirement",
          source,
          "Separate regional populations need a range and cannot share scope, a pin, a named member or numbered copies",
        );
      const regions = entries(eachZone, 16, source).map((zone, i) =>
        parseLocalId(zone, source + "/" + String(i)),
      );
      next = addScopedPopulationRoles(named, name, form as SketchItem["form"], regions, source);
    }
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
    // The automatic selector shares one page with all other installations.
    // Its short guide can describe common sketches without sampling away a
    // pack name or implying that a more detailed field is unavailable.
    overview: [
      "Site JSON: size int 5..48,cellSize 1..10m,relief 0..40m,vegetation 0..1,rivers/lakes ≤3 each incl named. Cells [x,z] east/south. Omit unstated.",
      "features[]:{id,kind,area?,near?:{feature,distance?}} river/lake/forest/rock/clearing.",
      ...(vocabulary.district
        ? ["features[].zones; river crossing:true adds supported bridge."]
        : []),
      ...(vocabulary.traverse ? ["connect via?:river."] : []),
      ...(vocabulary.decks ? ["decks[]:{id,river,zones}; connect via?:deck."] : []),
      ...(vocabulary.journeys ? ["along:{course,first,last}."] : []),
      "items[]:{form,id?,count?,amount?,density?,coverage?,include?,terrain?,uses?,pin?,region?,zones?,eachZone?,floors?,style?" +
        (vocabulary.facing ? ",facing?" : "") +
        "}. limits[]:{form,max}. terrain[]:{kind,feature,distance?}.",
      "amount/density/coverage=[min,max] (number/per ha/parcel share). pin=[x,z],region=[x0,z0,x1,z1],floors 1..12. style:{period,richness,hue}. Use qualified extension IDs.",
      "links[]:{from,to,kind,distance?} connect/near/apart/west/north/servedBy.",
      ...(vocabulary.streetTypes ? ["frontages[]:{id,type,min,end,count,floors?,style?}."] : []),
      "zones[]:{id,vertices}; courses[]:{id,layer,vertices}.",
      ...(vocabulary.strata ? ["zoneFields[]:{zone,layer,value}."] : []),
      "samples[]:{at:[x,z],layer,value?,lineTo?,fillTo?}.",
      "Request catalog for the full form or specify packs for detailed Director grammar.",
    ].join(" "),
    guide: [
      "Site JSON. Omit unstated; lists=[].",
      "size=25 int[5..48], cellSize=4m[1..10], relief=0m[0..40], canopy vegetation=0[0..1]. [x,z] east/south, 0..size-1. Extra rivers/lakes=0, ≤3 each incl named. Paint exact water.",
      "features[]:{id,kind,area?,near?:{feature,distance?}}; river/lake/clearing/forest/rock. area=exact dry cells; near=max cell gap.",
      ...(vocabulary.district
        ? [
            "features[].zones: patch/lake inside, river through all. River crossing:true adds supported bridge.",
          ]
        : []),
      ...(vocabulary.traverse
        ? ["connect via?:river (crossing:true); opposite banks/share deck."]
        : []),
      ...(vocabulary.decks
        ? ["decks[]:{id,river,zones}; all zones contain deck+dry ends. connect via?:deck."]
        : []),
      ...(vocabulary.journeys
        ? [
            "One individual connect: along:{course,first,last}, road vertex indices 0-based/distinct/ordered; map≤32. " +
              (vocabulary.decks ? "Wet: via deck and dry ends." : "dry only."),
          ]
        : []),
      "style={period,richness,hue}=(0.2,0.58,28), [0..1] traditional→advanced/plain→ornate, [0..360]°. Per-item overrides.",
      "items[]: form or {form,id?,amount?,density?,coverage?,include?,terrain?,count?,uses?,pin?,region?,zones?,eachZone?,floors?,style?" +
        (vocabulary.facing ? ",facing?" : "") +
        "}. Goals active; stock idle without uses. Qualified ext IDs. Partial stock hints: form[cell W×D,default/max floors]=goals (1×1,1); lone IDs are also forms: " +
        vocabulary.stockGuide,
      ...(vocabulary.facing
        ? [
            "facing: north, east, south, west. Fixes the object's front, not its position. Leave omitted if unstated.",
          ]
        : []),
      "amount/density/coverage=[min,max] (≥1,/ha,occupied parcel 0..1); members inherit rules. include=named IDs. count=numbered copies(1). limits:[{form,max}] incl inferred,0 forbids. eachZone:[IDs] repeats group; no zones/count/pin/include. zones intersect.",
      "Item terrain[]:{kind,feature,distance?}; near/apart=max/min Manhattan gap(1); inside=whole footprint, no distance.",
      "IDs letter-led [A-Za-z0-9_.-] ≤128; auto form-1 or batch suffix. ≤80 incl inferred. pin=[x,z] centre, region=[x0,z0,x1,z1] inclusive footprint; floors 1..12. Boats water+dry landing.",
      "links[]:{from,to,kind,distance?}; distinct roles, int[0..96] default1. connect=walk(1); near/apart=max/min Manhattan centre gap; west/north≥1 (swap east/south); servedBy≤5, no distance.",
      "servedBy consumer→provider sets its slot: " +
        siteServicePairs.map(({ parent, dependency }) => parent + "/" + dependency).join(",") +
        ". Omit to infer.",
      ...(vocabulary.streetTypes
        ? [
            "frontages[]:{id,type:qualified,min:[x,z],end:[x,z],count:[lo,hi],floors?:[lo,hi],style?}; " +
              (vocabulary.mixedFrontages
                ? "Signed cells outside map, end exclusive. Reuse exactly the same bounds for mixed uses; no partial overlaps. "
                : "disjoint signed cells outside map, end exclusive. ") +
              (vocabulary.feeders
                ? "Local road/connect link can feed dry approach; omit unstated edge pins."
                : "Require a road to edge."),
          ]
        : []),
      ...(vocabulary.blockPremises
        ? [
            "Street blocks: each group ≤48 premises, ≤" +
              String(vocabulary.blockPremises) +
              " across districts, ≤16,384 total signed stations counting shared boxes per group. Dense blocks need a public dry road, room for lanes and physical parcels.",
          ]
        : []),
      "zones:[{id,vertices:[[x,z],...]}], simple polygons at corners 0..size. courses:[{id,vertices,layer}], cell centres/water|road|clear|exclude. ≤16 each,≤64 points,unique IDs ≤120.",
      ...(vocabulary.strata
        ? [
            "zoneFields[]:{zone,layer,value}, live defaults/one per layer+zone. Point paint wins then strict sampled subset; ties agree. Hard courses stay. ≤4096.",
          ]
        : []),
      "samples[]:{at:[x,z],layer,value?=1,lineTo?,fillTo?}; cell/cardinal line/inclusive box. Binary water/road/exclude(no stock/routes)/clear(1 no cover,0 requires). forest/rock=density, height=relief share,0..1. Combine layers; dry bridge ends. ≤4096 visits/links.",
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
      const trip = s.links.find((link) => link.along);
      const marks = Array.from(new Set(s.samples.map((p) => layers[p.layer])));
      return {
        Survey: `${String(span)} × ${String(span)} m · ${String(s.size)} cells per side`,
        Terrain: `${String(s.relief)} m relief · ${String(Number((s.vegetation * 100).toFixed(2)))}% background vegetation`,
        "Generated water": `${String(rivers)} river${rivers === 1 ? "" : "s"} · ${String(lakes)} lake${lakes === 1 ? "" : "s"}`,
        ...(s.frontages?.length && {
          "Beyond the map": s.frontages
            .map(
              (f) =>
                f.id +
                ": " +
                f.count.join("–") +
                " × " +
                f.type +
                " [" +
                f.min.join(",") +
                "] to [" +
                f.end.join(",") +
                ")" +
                (f.floors ? " · " + f.floors.join("–") + " storeys" : "") +
                (f.style ? " · " + [f.style.period, f.style.richness, f.style.hue].join("/") : ""),
            )
            .join("; "),
        }),
        ...(s.zones?.length && {
          Regions: s.zones
            .map(
              (z) =>
                z.id +
                " · " +
                ([...s.items, ...(s.features ?? [])]
                  .filter((i) => i.zones?.includes(z.id))
                  .map((i) => i.id)
                  .join(", ") ||
                  (s.zoneFields?.some((row) => row.zone === z.id)
                    ? "local defaults"
                    : "unassigned")),
            )
            .join("; "),
        }),
        ...(s.zoneFields?.length && {
          // Keep these distinct from authored points. Report each original
          // scalar once, never a misleading count of generated trees or roads.
          "Region defaults": (s.zones ?? [])
            .flatMap(({ id }) => {
              const fields = s.zoneFields
                ?.filter((row) => row.zone === id)
                .map((row) => layers[row.layer] + " " + String(row.value));
              return fields?.length ? [id + " · " + fields.join(", ")] : [];
            })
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
        ...(s.decks?.length && {
          "Distinct bridges": s.decks
            .map((d) => d.id + " over " + d.river + " in " + d.zones.join(" ∩ "))
            .join("; "),
        }),
        // Do not hide the exact directed obligation in the truncated list of general links.
        ...(trip?.along && {
          // Like the map and selectors, display vertex numbers from 1. Only field data uses indices.
          "Required walk":
            trip.from +
            " → " +
            trip.to +
            " on " +
            trip.along.course +
            " · vertices " +
            String(trip.along.first + 1) +
            " → " +
            String(trip.along.last + 1) +
            (trip.via ? " via " + trip.via : " · dry"),
        }),
        ...(s.items.some((i) => i.facing !== undefined) && {
          "Required fronts": s.items
            .flatMap((i) => (i.facing ? [i.id + ": " + i.facing] : []))
            .join(" · "),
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
