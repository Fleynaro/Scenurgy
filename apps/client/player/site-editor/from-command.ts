import { decodeStrictJson } from "@scenurgy/contracts";
import { isSiteFacing, siteType } from "@scenurgy/settlement-pack";
import { siteFacingOperation } from "@scenurgy/settlement-pack/specialists/site/orientation";
import type { GenerationDraft, OperandDraft, ShapeDraft, Vec2 } from "@scenurgy/contracts";
import type {
  Cell,
  ZoneField,
  SketchFeature,
  SketchCrossing,
  SketchZone,
  SketchCourse,
  SketchLink,
  SiteSample,
  SiteSketch,
  SiteStyle,
  SketchItem,
  SketchUse,
} from "@scenurgy/settlement-pack";
import { layers, relations } from "./sketch";
import { standardVocabulary, type SketchVocabulary } from "./vocabulary";
import { readSiteSketch } from "./read";

class OffGridSketchCoordinate extends Error {}

/** @param command - Already admitted wire bytes from the local installation. Returns only
 * a candidate form projection. The caller must recompile and readmit it under the original
 * root and compare the entire semantic hash before offering the user an editable sketch.
 * @param vocabulary - Constructors and activities published by this installation.
 * @param mode - Only linkage may leave exact non-sketch geometry to the raw
 * wire. A complete field round-trip and a compiled linked subset stay strict. */
export function sketchCandidate(
  command: string,
  vocabulary: SketchVocabulary = standardVocabulary,
  mode: "complete" | "linkable-geometry" = "complete",
): SiteSketch | undefined {
  // Only inspect this shape after authoritative admission. Non-basic operand representations
  // (including registered aliases or alternate geometry) may have no lossless form view.
  const wire = decodeStrictJson(command) as GenerationDraft;
  const scalar = (value: OperandDraft | undefined): number => {
    if (typeof value !== "number") throw Error("Not a basic numeric operand");
    return value;
  };
  const reference = (value: OperandDraft | undefined): string => {
    if (!value || typeof value !== "object" || !("ref" in value)) throw Error("Not a direct role");
    return value.ref;
  };
  const shape = (arg: OperandDraft | undefined): ShapeDraft | undefined =>
    arg && typeof arg === "object" && "shape" in arg ? wire.shapes?.[arg.shape] : undefined;
  const palette = (args: readonly OperandDraft[]): SiteStyle => ({
    period: scalar(args[0]),
    richness: scalar(args[1]),
    hue: scalar(args[2]),
  });
  try {
    const argsOf = (op: string) => wire.constraints.find((c) => c.op === op)?.args ?? [];
    const step = scalar(argsOf("site:resolution")[0]),
      land = argsOf("site:land");
    // Snap a candidate only when division has lost a few ulps. Full re-admission
    // compares the original semantic hash before any edit can replace authored bytes.
    const grid = (v: number) => {
      const index = Math.round(v);
      if (Math.abs(v - index) > 4 * Number.EPSILON * Math.max(1, Math.abs(index)))
        throw new OffGridSketchCoordinate("Off-grid coordinate");
      return index;
    };
    // A signed frontage may enlarge the envelope, not the editable grid.
    const size = wire.constraints.some(({ op }) => op === "regional:frontage")
      ? scalar(argsOf("regional:survey")[0])
      : grid(wire.scope.max[0] / step);
    const retained = new Set<string>();
    const linked = mode === "linkable-geometry";
    /** Only the actual field-owned coordinate lattice is editable. Keep
     * foreign names and off-grid SI vertices out of this probe entirely:
     * the linker will keep their untouched bytes, not a snapped polygon. */
    const keep = (operand: OperandDraft | undefined, prefix: string) =>
      linked &&
      !!operand &&
      typeof operand === "object" &&
      "shape" in operand &&
      (!operand.shape.startsWith(prefix) || retained.has(operand.shape));
    /** @param key - Original shape identity. @param project - Exact map representation.
     * @returns Editable geometry, or leaves the original to the lossless linker.
     * Never convert a different failure into apparent successful discovery. */
    const mapGeometry = <T>(key: string, project: () => T): T | undefined => {
      if (retained.has(key)) return;
      try {
        return project();
      } catch (error) {
        if (!linked || !(error instanceof OffGridSketchCoordinate)) throw error;
        retained.add(key);
        return undefined;
      }
    };
    /** @param key - Source geometry ID. @param points - Metre X/Z pairs, not cell indices.
     * @param bias - Zero for grid corners, half a cell for centreline vertices. */
    const vertices = (
      key: string,
      points: readonly Vec2[],
      bias: number,
    ): readonly Cell[] | undefined =>
      mapGeometry(key, () =>
        points.map(([x, z]) => [grid(x / step - bias), grid(z / step - bias)] as const),
      );
    const limits: NonNullable<SiteSketch["limits"]>[number][] = [];
    const features = new Map<string, SketchFeature>(),
      decks = new Map<string, SketchCrossing>();
    const text = (arg: OperandDraft | undefined) => {
      if (typeof arg !== "string") throw Error("Expected terrain name");
      return arg;
    };
    for (const { op, args } of wire.constraints)
      if (op === "site:feature") {
        const id = text(args[0]);
        features.set(id, { id, kind: text(args[1]) as SketchFeature["kind"] });
      }
    const zones: SketchZone[] = [],
      zoneFields: ZoneField[] = [],
      courses: SketchCourse[] = [];
    // Keep standalone regions too. Names, not shape-table enumeration order, connect a
    // role to a region. Refuse off-grid edits instead of moving an author's vertices.
    for (const [key, geometry] of Object.entries(wire.shapes ?? {})) {
      if (geometry.kind !== "region" || !key.startsWith("zone.")) continue;
      const cells = vertices(key, geometry.vertices, 0);
      if (cells) zones.push({ id: key.slice(5), vertices: cells });
    }
    // Paths can be referenced by both a course and a later journey; classify
    // their geometry independently of the wire row order before projecting either.
    const pathCells = new Map<string, readonly Cell[]>();
    for (const [key, geometry] of Object.entries(wire.shapes ?? {})) {
      if (!linked || geometry.kind !== "path" || !key.startsWith("course.")) continue;
      const cells = vertices(key, geometry.vertices, 0.5);
      if (cells) pathCells.set(key, cells);
    }
    const samples: SiteSample[] = [],
      links: SketchLink[] = [],
      items = new Map<string, SketchItem>();
    const choices = Object.keys(vocabulary.items) as SketchItem["form"][];
    for (const entity of wire.entities) {
      const form = choices.find((key) => siteType(key) === entity.type);
      if (!form) return undefined;
      items.set(entity.id, { id: entity.id, form });
    }
    for (const { op, args } of wire.constraints) {
      if (op === "strata:field") {
        if (keep(args[0], "zone.")) continue;
        const region = args[0],
          name = text(args[1]);
        const layer = (Object.keys(layers) as ZoneField["layer"][]).find((key) => key === name);
        if (
          !vocabulary.strata ||
          !region ||
          typeof region !== "object" ||
          !("shape" in region) ||
          !region.shape.startsWith("zone.") ||
          shape(region)?.kind !== "region" ||
          !layer
        )
          return;
        zoneFields.push({ zone: region.shape.slice(5), layer, value: scalar(args[2]) });
        continue;
      }
      if (op === "site:course") {
        if (keep(args[0], "course.")) continue;
        const target = args[0],
          geometry = shape(target),
          layer = text(args[1]);
        if (
          !target ||
          typeof target !== "object" ||
          !("shape" in target) ||
          !target.shape.startsWith("course.") ||
          geometry?.kind !== "path" ||
          (layer !== "water" && layer !== "road" && layer !== "clear" && layer !== "exclude")
        )
          return;
        const cells = pathCells.get(target.shape) ?? vertices(target.shape, geometry.vertices, 0.5);
        if (cells) courses.push({ id: target.shape.slice(7), layer, vertices: cells });
        continue;
      }
      if (op === "reach:cross") {
        if (keep(args[2], "zone.")) continue;
        const id = text(args[0]),
          river = text(args[1]),
          region = args[2],
          prior = decks.get(id);
        if (
          !vocabulary.decks ||
          (prior && prior.river !== river) ||
          !region ||
          typeof region !== "object" ||
          !("shape" in region) ||
          !region.shape.startsWith("zone.")
        )
          return;
        decks.set(id, { id, river, zones: [...(prior?.zones ?? []), region.shape.slice(5)] });
        continue;
      }
      if (op === "site:limit") {
        limits.push({ form: text(args[0]) as SketchItem["form"], max: scalar(args[1]) });
        continue;
      }
      if (op === "district:contains" || op === "district:through" || op === "district:cross") {
        if (keep(args[1], "zone.")) continue;
        const f = features.get(text(args[0])),
          target = args[1];
        if (
          !vocabulary.district ||
          !f ||
          !target ||
          typeof target !== "object" ||
          !("shape" in target) ||
          !target.shape.startsWith("zone.") ||
          (op === "district:contains" ? f.kind === "river" : f.kind !== "river")
        )
          return;
        features.set(f.id, {
          ...f,
          zones: [...(f.zones ?? []), target.shape.slice(5)],
          ...(op === "district:cross" && { crossing: true }),
        });
        continue;
      }
      if (op === "site:area" || op === "site:featureNear") {
        const f = features.get(text(args[0]));
        if (!f) return;
        features.set(
          f.id,
          op === "site:area"
            ? { ...f, area: scalar(args[1]) }
            : { ...f, near: { feature: text(args[1]), distance: scalar(args[2]) } },
        );
        continue;
      }
      if (
        [
          "site:count",
          "site:coverage",
          "site:density",
          "site:include",
          "site:by",
          "site:away",
          "site:within",
        ].includes(op)
      ) {
        const id = reference(args[0]),
          item = items.get(id);
        if (!item) return;
        if (op === "site:count")
          items.set(id, { ...item, amount: [scalar(args[1]), scalar(args[2])] });
        else if (op === "site:coverage")
          items.set(id, { ...item, coverage: [scalar(args[1]), scalar(args[2])] });
        else if (op === "site:density")
          items.set(id, { ...item, density: [scalar(args[1]), scalar(args[2])] });
        else if (op === "site:include")
          items.set(id, { ...item, include: [...(item.include ?? []), reference(args[1])] });
        else
          items.set(id, {
            ...item,
            terrain: [
              ...(item.terrain ?? []),
              {
                kind: op === "site:by" ? "near" : op === "site:away" ? "apart" : "inside",
                feature: text(args[1]),
                distance: op === "site:within" ? 0 : scalar(args[2]),
              },
            ],
          });
        continue;
      }
      const use = op.startsWith("site:use.") ? op.slice(9) : op;
      if (Object.hasOwn(vocabulary.uses, use)) {
        const id = reference(args[0]);
        const item = items.get(id);
        if (!item) return undefined;
        items.set(id, { ...item, uses: [...(item.uses ?? []), use as SketchUse] });
        continue;
      }
      if (op === "traverse:via" || op === "reach:via") {
        links.push({
          from: reference(args[0]),
          to: reference(args[1]),
          kind: "connect",
          distance: 1,
          via: text(args[2]),
        });
        continue;
      }
      const kind = (Object.keys(relations) as SketchLink["kind"][]).find(
        (key) => "site:" + key === op,
      );
      if (kind) {
        const pair = { from: reference(args[0]), to: reference(args[1]) };
        links.push(
          kind === "servedBy" ? { ...pair, kind } : { ...pair, kind, distance: scalar(args[2]) },
        );
      }
      if (op === "site:paint") {
        const field = shape(args[0]);
        if (field?.kind !== "field") return undefined;
        // Field samples are coordinates in the field's own raster. Copying
        // them directly is valid only for the exact full map raster emitted
        // by the form. A coarse/shifted/narrow field remains raw in linkage;
        // flattening it would relocate or discard the original obligation.
        if (
          field.unit !== "1" ||
          field.cellSize !== step ||
          field.origin.some((origin) => origin !== 0) ||
          field.bounds.some((bound, axis) => bound !== (axis < 2 ? 0 : size))
        ) {
          if (linked) continue;
          return undefined;
        }
        const layer = (Object.keys(layers) as SiteSample["layer"][]).find(
          (key) => "site:paint." + key === field.channel,
        );
        if (!layer) return undefined;
        for (const [x, z, value] of field.samples) samples.push({ at: [x, z], layer, value });
      }
      if (
        !["site:at", "site:inside", "site:floors", "site:finish", siteFacingOperation].includes(op)
      )
        continue;
      const id = reference(args[0]),
        item = items.get(id),
        geometry = shape(args[1]);
      if (!item) return undefined;
      if (op === "site:at" && geometry?.kind === "point")
        items.set(id, {
          ...item,
          pin: [grid(geometry.position[0] / step - 0.5), grid(geometry.position[2] / step - 0.5)],
        });
      if (op === "site:inside" && geometry?.kind === "region") {
        if (keep(args[1], "zone.")) continue;
        const target = args[1];
        if (
          !target ||
          typeof target !== "object" ||
          !("shape" in target) ||
          !target.shape.startsWith("zone.")
        )
          return;
        items.set(id, { ...item, zones: [...(item.zones ?? []), target.shape.slice(5)] });
      }
      if (op === "site:inside" && geometry?.kind === "volume") {
        const target = args[1];
        if (!target || typeof target !== "object" || !("shape" in target)) return;
        const region = mapGeometry(target.shape, () => {
          const left = grid(geometry.min[0] / step),
            top = grid(geometry.min[2] / step),
            right = grid(geometry.max[0] / step - 1),
            bottom = grid(geometry.max[2] / step - 1);
          // A survey can constrain complete cells inside a precise box, or
          // intersect it with the survey's boundary. The editable rectangle
          // denotes its actual full box, not that rounded/clipped cell set.
          if (
            geometry.min[1] !== -64 ||
            geometry.max[1] !== 256 ||
            left < 0 ||
            top < 0 ||
            right >= size ||
            bottom >= size ||
            left > right ||
            top > bottom
          )
            throw new OffGridSketchCoordinate("Footprint extends beyond the editable survey");
          return [left, top, right, bottom] as const;
        });
        if (region) items.set(id, { ...item, region });
      }
      if (op === siteFacingOperation) {
        const facing = args[1];
        if (!vocabulary.facing || !isSiteFacing(facing) || (item.facing && item.facing !== facing))
          return undefined;
        items.set(id, { ...item, facing });
      }
      if (op === "site:floors") items.set(id, { ...item, floors: scalar(args[1]) });
      if (op === "site:finish") items.set(id, { ...item, style: palette(args.slice(1)) });
    }
    // A journey is an independent obligation on exactly one directed link.
    // Decode it after the full link list: the IR need not put the pair first.
    const journeys = wire.constraints.filter(
      (c) => c.op === "promenade:along" && !keep(c.args[2], "course."),
    );
    const journey = journeys[0];
    if (journey) {
      const [a, b, road, first, last] = journey.args;
      if (
        !vocabulary.journeys ||
        journeys.length !== 1 ||
        !road ||
        typeof road !== "object" ||
        !("shape" in road) ||
        !road.shape.startsWith("course.")
      )
        return;
      const from = reference(a),
        to = reference(b);
      const index = links.findIndex((l) => l.from === from && l.to === to && l.kind === "connect");
      const link = links[index];
      if (link?.kind !== "connect") return;
      links[index] = {
        ...link,
        along: { course: road.shape.slice(7), first: scalar(first), last: scalar(last) },
      };
    }
    // Decode sparse signed boxes separately. Never mistake the distance
    // to a far district for the size of the local cell grid.
    const frontages: NonNullable<SiteSketch["frontages"]>[number][] = [];
    for (const { op, args } of wire.constraints) {
      if (op !== "regional:frontage") continue;
      const id = text(args[0]),
        box = shape(args[2]);
      if (box?.kind !== "volume" || frontages.length >= 16) return;
      const extra = (key: string) =>
        wire.constraints.find((c) => c.op === key && c.args[0] === id)?.args;
      const link = extra("urbanrims:crossLink");
      const crossing = link && shape(link[1]);
      if (link && (crossing?.kind !== "path" || crossing.vertices.length !== 2)) return;
      const [u, v] =
        crossing?.kind === "path"
          ? crossing.vertices.map(([x, z]) => [grid(x / step - 0.5), grid(z / step - 0.5)] as const)
          : [];
      const lead = extra("urbanrims:lead");
      const projected = lead && shape(lead[1]);
      if (lead && (projected?.kind !== "path" || projected.vertices.length !== 2)) return;
      const [a, b] =
        projected?.kind === "path"
          ? projected.vertices.map(
              ([x, z]) => [grid(x / step - 0.5), grid(z / step - 0.5)] as const,
            )
          : [];
      const share = extra("urbanrims:wallShare");
      const gap = extra("urbanrims:maxWallGap");
      const sidewalk = extra("urbanrims:sidewalk");
      const axis = extra("urbanrims:promenade");
      const alignment = axis && shape(axis[1]);
      if (axis && (alignment?.kind !== "path" || alignment.vertices.length !== 2)) return;
      const [start, end] =
        alignment?.kind === "path"
          ? alignment.vertices.map(
              ([x, z]) => [grid(x / step - 0.5), grid(z / step - 0.5)] as const,
            )
          : [];
      const boundary = extra("urbanrims:boundary");
      const ring = boundary && shape(boundary[1]);
      if (boundary && ring?.kind !== "region") return;
      const collector = extra("streetlanes:collector"),
        transverse = extra("streetjunctions:transverse"),
        levels = extra("regional:levels"),
        colors = extra("regional:palette");
      frontages.push({
        id,
        type: text(args[1]),
        min: [grid(box.min[0] / step), grid(box.min[2] / step)],
        end: [grid(box.max[0] / step), grid(box.max[2] / step)],
        count: [scalar(args[3]), scalar(args[4])],
        ...(extra("urbanrims:continuity") && { continuity: true as const }),
        ...(share && { wallShare: scalar(share[1]) }),
        ...(gap && { maxWallGap: scalar(gap[1]) }),
        ...(sidewalk && { walkWidth: scalar(sidewalk[1]) }),
        ...(u && v && { crossLink: [u, v] as const }),
        ...(a && b && { publicLead: [a, b] as const }),
        ...(start && end && { promenade: [start, end] as const }),
        ...(ring?.kind === "region" && {
          outline: ring.vertices.map(([x, z]) => [grid(x / step), grid(z / step)] as const),
        }),
        ...(extra("urbanpairs:sidegrade") && { sharedGrade: true as const }),
        ...(extra("urbanpairs:lateral") && { sideSeam: true as const }),
        ...(extra("urbanpairs:seam") && { pageSeam: true as const }),
        ...(extra("urbanpairs:subdivide") && { subdivide: true as const }),
        ...(collector && { collectorLane: scalar(collector[1]) }),
        ...(transverse && { transverseLane: scalar(transverse[1]) }),
        ...(levels && { floors: [scalar(levels[1]), scalar(levels[2])] as const }),
        ...(colors && { style: palette(colors.slice(1)) }),
      });
    }
    const sketch: SiteSketch = {
      ...(frontages.length && { frontages }),
      size,
      cellSize: step,
      style: palette(argsOf("site:palette")),
      relief: scalar(land[0]),
      vegetation: scalar(land[1]),
      rivers: scalar(land[2]),
      lakes: scalar(land[3]),
      ...(limits.length && { limits }),
      ...(features.size && { features: [...features.values()] }),
      ...(decks.size && { decks: [...decks.values()] }),
      ...(zones.length && { zones }),
      ...(zoneFields.length && { zoneFields }),
      ...(courses.length && { courses }),
      samples,
      items: [...items.values()],
      links,
    };
    return readSiteSketch(JSON.stringify(sketch), vocabulary);
  } catch {
    // A previously admitted request can be more expressive than the player controls.
    return undefined;
  }
}
