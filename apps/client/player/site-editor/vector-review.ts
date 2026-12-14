import type { JourneyEnds } from "./endpoints";
import { createTravelReview } from "./travel-map";
import {
  contradictoryCrossing,
  resolveZoneFields,
  sitePaintConflict,
  siteVectorCells,
} from "@scenurgy/settlement-pack";
import type {
  Cell,
  SiteLayer,
  SiteSketch,
  ZoneProjection,
  SketchZone,
  SketchCourse,
} from "@scenurgy/settlement-pack";

/** Names displayed by the inspector are text, never selectors. Keep the geometry kind
 * separate in the identity: a river course and a woodland parcel may have the same name. */
export type Drawing = SketchZone | SketchCourse;
/** @param sketch - One checked form snapshot. @returns Stable stacking order for map picking. */
export const drawings = (sketch: SiteSketch): readonly Drawing[] => [
  ...(sketch.zones ?? []),
  ...(sketch.courses ?? []),
];
/** @param drawing - A checked vector; only coverage paths carry a terrain layer. */
export const isCourse = (drawing: Drawing): drawing is SketchCourse => "layer" in drawing;
export const drawingKey = (d: Drawing) => ("layer" in d ? "course." : "zone.") + d.id;

/** Effective inherited requirements only, never a second editable paint list. */
export type InheritedMark = Extract<
  ZoneProjection,
  { readonly inherited: unknown }
>["inherited"][number];

/** Local readout only: placement, route feasibility, service assignment and final coverage
 * still belong to the planner. One fast check can never prove the whole request feasible. */
export interface MapReview {
  readonly cells: ReadonlyMap<string, ReadonlySet<number>>;
  readonly at: ReadonlyMap<number, readonly string[]>;
  /** Sparse exact paint after projection, shared with the signed-edge preview. */
  readonly paint: ReadonlyMap<number, Readonly<Partial<Record<SiteLayer, number>>>>;
  readonly inherited?: ReadonlyMap<number, readonly InheritedMark[]>;
  readonly warnings: ReadonlyMap<number, string>;
  readonly empty: readonly string[];
  readonly terrain: readonly string[];
  /** Ordered authored stations only; never a solver or native mobility certificate. */
  readonly section?: readonly number[];
  readonly sectionIssue?: string;
}

/** A retained ordered projection of immutable form shapes, separate from mutable-demand
 * paint and placement diagnostics. The actor can repaint without changing membership. */
interface ShapeIndex {
  readonly size: number;
  readonly step: number;
  readonly zones: SiteSketch["zones"];
  readonly courses: SiteSketch["courses"];
  readonly cells: ReadonlyMap<string, ReadonlySet<number>>;
  readonly at: ReadonlyMap<number, readonly string[]>;
  readonly courseMasks: readonly { layer: SiteLayer; cells: ReadonlySet<number> }[];
}

/** @param ends - Optional grant-specific entrance exclusions.
 * @returns A local reviewer with weak shape caches and one ordered coverage index, discarded
 * with this field. A spacing change invalidates coverage in the specialist's actual metres.
 * Preserving the index also lets the grid skip all unchanged overlapping shape labels. */
export function createMapReview(ends?: JourneyEnds) {
  const travel = createTravelReview(ends);
  const cache = new WeakMap<Drawing, { size: number; step: number; cells: Set<number> }>();
  let indexed: ShapeIndex | undefined;
  /** @param sketch - Immutable snapshot. @returns The exact stacking order and cached masks. */
  const indexShapes = (sketch: SiteSketch): ShapeIndex => {
    const { size, cellSize: step, zones, courses } = sketch;
    if (
      indexed?.size === size &&
      indexed.step === step &&
      indexed.zones === zones &&
      indexed.courses === courses
    )
      return indexed;
    const cells = new Map<string, Set<number>>(),
      at = new Map<number, string[]>(),
      courseMasks: ShapeIndex["courseMasks"][number][] = [];
    for (const d of drawings(sketch)) {
      let cached = cache.get(d);
      if (!cached || cached.size !== size || cached.step !== step) {
        cached = { size, step, cells: new Set(siteVectorCells(sketch, d)) };
        cache.set(d, cached);
      }
      const key = drawingKey(d);
      cells.set(key, cached.cells);
      for (const i of cached.cells) {
        const labels = at.get(i) ?? [];
        labels.push(key);
        at.set(i, labels);
      }
      if (isCourse(d)) courseMasks.push({ layer: d.layer, cells: cached.cells });
    }
    indexed = { size, step, zones, courses, cells, at, courseMasks };
    return indexed;
  };
  return (sketch: SiteSketch): MapReview => {
    const { size } = sketch;
    const { cells, at, courseMasks } = indexShapes(sketch);
    const warnings = new Map<number, string>(),
      empty: string[] = [];
    const address = ([x, z]: Cell) => z * size + x;
    const paint = new Map<number, Partial<Record<SiteLayer, number>>>();
    const put = (i: number, layer: SiteLayer, value: number) => {
      const mark = paint.get(i) ?? {};
      if (mark[layer] !== undefined && mark[layer] !== value)
        warnings.set(i, "Conflicting " + layer + " requirements.");
      mark[layer] = value;
      paint.set(i, mark);
    };
    for (const s of sketch.samples) put(address(s.at), s.layer, s.value);
    // Apply repeated course layers in the same author order as before. Sharing
    // the coverage index never hides a new disagreement with live paint.
    for (const course of courseMasks) for (const i of course.cells) put(i, course.layer, 1);
    const terrain: string[] = [];
    let inherited: Map<number, InheritedMark[]> | undefined;
    if (sketch.zoneFields?.length) {
      // The cache already uses the specialist sampler in physical metres.
      // Do not infer parental priority from vertex order or pixel area.
      const masks = new Map<string, ReadonlySet<number>>();
      for (const { id } of sketch.zones ?? []) {
        const mask = cells.get("zone." + id);
        if (mask) masks.set(id, mask);
      }
      const projection = resolveZoneFields(size, sketch.zoneFields, masks, sketch.samples);
      if (projection.kind === "BudgetExceeded")
        terrain.push("Region defaults and paint exceed 4,096 cell layers. Reduce their coverage.");
      else if (projection.kind === "Unsupported")
        terrain.push("Check the region, layer and value of each default.");
      else {
        inherited = new Map();
        for (const zone of projection.empty)
          terrain.push(zone + ": the default covers no cell centres.");
        for (const row of projection.inherited) {
          const i = address(row.at);
          const assigned = inherited.get(i) ?? [];
          assigned.push(row);
          inherited.set(i, assigned);
          // A course is independently mandatory, NOT a paint exception.
          // Direct points have already shadowed their own channel only.
          const line = paint.get(i)?.[row.layer];
          if (line !== undefined && line !== row.value)
            warnings.set(
              i,
              "Course requires " +
                row.layer +
                " " +
                String(line) +
                " but " +
                row.zones.join(", ") +
                " supplies " +
                String(row.value) +
                ".",
            );
          else put(i, row.layer, row.value);
        }
        for (const { at, layer, zones } of projection.conflicts) {
          if (!zones.length) continue; // Direct duplicates were recorded above.
          const i = address(at);
          const prior = warnings.get(i);
          warnings.set(
            i,
            (prior ? prior + " " : "") +
              zones.join(", ") +
              " disagree on " +
              layer +
              ". Paint this layer or adjust the regions.",
          );
        }
      }
    }
    for (const [i, p] of paint) {
      const conflict = sitePaintConflict(p, sketch.relief);
      if (conflict && !warnings.has(i)) warnings.set(i, conflict);
    }
    for (const item of sketch.items) {
      const masks = (item.zones ?? []).map((id) => cells.get("zone." + id));
      const [x, z, u, v] = item.region ?? [0, 0, size - 1, size - 1];
      const permitted = (i: number) =>
        i % size >= x &&
        i % size <= u &&
        Math.floor(i / size) >= z &&
        Math.floor(i / size) <= v &&
        masks.every((m) => m?.has(i));
      if (item.pin) {
        const i = address(item.pin);
        if (!permitted(i)) warnings.set(i, item.id + " is pinned outside its required region.");
        else if (paint.get(i)?.exclude) warnings.set(i, item.id + " is pinned in an exclusion.");
      } else if (masks.length) {
        // An empty intersection is a sound conflict. Never predict the still-unknown
        // width, orientation or capacity of a functional supplier from its UI label.
        let found = false;
        for (const i of masks[0] ?? [])
          if (permitted(i)) {
            found = true;
            break;
          }
        if (!found) empty.push(item.id);
      }
    }
    const cycle = contradictoryCrossing({
      links: sketch.links,
      ...(sketch.decks && { crossings: sketch.decks }),
    });
    if (cycle)
      terrain.push(
        cycle +
          ": crossing routes make a loop that cannot alternate banks. Change one relationship or its river.",
      );
    for (const feature of sketch.features ?? []) {
      if (!feature.zones?.length) continue;
      const [primary, ...rest] = feature.zones.map((id) => cells.get("zone." + id));
      const permitted = new Set<number>();
      for (const i of primary ?? []) if (rest.every((m) => m?.has(i))) permitted.add(i);
      if (!permitted.size) {
        empty.push(feature.id);
        continue;
      }
      // Cheap necessary conditions only. Real reachability, grade, banks and topology
      // require the solver. Never convert this preview into an affirmative witness.
      if (feature.area && permitted.size < feature.area)
        terrain.push(feature.id + ": the requested patch is larger than its selected region.");
      if (
        feature.kind === "lake" &&
        ![...permitted].some(
          (i) =>
            i % size < size - 1 &&
            permitted.has(i + 1) &&
            permitted.has(i + size) &&
            permitted.has(i + size + 1),
        )
      )
        terrain.push(feature.id + ": a lake needs a 2 × 2 nucleus in the region.");
      if (feature.crossing) {
        const open = (i: number) =>
          permitted.has(i) && !paint.get(i)?.exclude && paint.get(i)?.road !== 0;
        if (
          ![...permitted].some(
            (i) =>
              open(i) &&
              paint.get(i)?.water !== 0 &&
              ((i % size > 0 && i % size < size - 1 && open(i - 1) && open(i + 1)) ||
                (open(i - size) && open(i + size))),
          )
        )
          terrain.push(
            feature.id + ": a bridge needs a channel and two road approaches in a straight line.",
          );
      }
    }
    const progress = travel(sketch, cells, paint, terrain);
    return {
      cells,
      at,
      paint,
      warnings,
      empty,
      terrain,
      ...(inherited && { inherited }),
      ...progress,
    };
  };
}

/** @param sketch - Current draft. @param key - Original drawing key, absent for a new shape.
 * @param next - Replacement or explicit deletion. @returns A single undoable change;
 * renaming carries every assignment, deletion never drops a hard requirement implicitly. */
export function changeDrawing(
  sketch: SiteSketch,
  key: string | undefined,
  next?: Drawing,
): SiteSketch {
  const original = drawings(sketch).find((d) => drawingKey(d) === key);
  if (key && !original) throw Error("This shape is no longer in the draft.");
  if (!original && !next) return sketch;
  const course = original ? isCourse(original) : next && isCourse(next);
  if (next && course !== isCourse(next)) throw Error("Shape kinds cannot change.");
  if (course) {
    const courses = (sketch.courses ?? []).filter((d) => drawingKey(d) !== key);
    if (next && "layer" in next) courses.push(next);
    if (!original || !sketch.links.some((l) => l.along?.course === original.id))
      return { ...sketch, courses };
    // Vertex indices travel with a deliberate name edit. Inserting,
    // removing or reordering points can silently redirect an indexed trip.
    if (
      !next ||
      !("layer" in next) ||
      next.layer !== "road" ||
      next.vertices.length !== original.vertices.length ||
      next.vertices.some(
        ([x, z], i) => original.vertices[i]?.[0] !== x || original.vertices[i]?.[1] !== z,
      )
    )
      throw Error("Release the required road section before changing or deleting this course.");
    const links = sketch.links.map((l) =>
      l.kind === "connect" && l.along?.course === original.id
        ? { ...l, along: { ...l.along, course: next.id } }
        : l,
    );
    return { ...sketch, courses, links };
  }
  const zones = (sketch.zones ?? []).filter((d) => drawingKey(d) !== key);
  if (next) zones.push(next);
  if (!original || original.id === next?.id) return { ...sketch, zones };
  const items = sketch.items.map((item) => {
    if (!item.zones?.includes(original.id)) return item;
    if (!next) throw Error("Release " + item.id + " from this region before deleting it.");
    return { ...item, zones: item.zones.map((id) => (id === original.id ? next.id : id)) };
  });
  const features = sketch.features?.map((feature) => {
    if (!feature.zones?.includes(original.id)) return feature;
    if (!next) throw Error("Release " + feature.id + " from this region before deleting it.");
    return { ...feature, zones: feature.zones.map((id) => (id === original.id ? next.id : id)) };
  });
  const decks = sketch.decks?.map((d) => {
    if (!d.zones.includes(original.id)) return d;
    if (!next) throw Error("Release bridge " + d.id + " from this region before deleting it.");
    return { ...d, zones: d.zones.map((z) => (z === original.id ? next.id : z)) };
  });
  const zoneFields = sketch.zoneFields?.map((rule) => {
    if (rule.zone !== original.id) return rule;
    if (!next) throw Error("Release local defaults before deleting this region.");
    return { ...rule, zone: next.id };
  });
  return {
    ...sketch,
    zones,
    items,
    ...(features && { features }),
    ...(decks && { decks }),
    ...(zoneFields && { zoneFields }),
  };
}

/** @param sketch - Current draft. @param owner - Named role or population.
 * @param zone - Named envelope. @returns An intersection with an extra polygon
 * or a deliberate release of just this one predicate. Sibling assignments survive. */
export function toggleRegion(sketch: SiteSketch, owner: string, zone: string): SiteSketch {
  if (!sketch.zones?.some((d) => d.id === zone)) throw Error("Choose a region.");
  return {
    ...sketch,
    items: sketch.items.map((item) => {
      if (item.id !== owner) return item;
      const { zones = [], ...rest } = item;
      const next = zones.includes(zone) ? zones.filter((id) => id !== zone) : [...zones, zone];
      return next.length ? { ...rest, zones: next } : rest;
    }),
  };
}
