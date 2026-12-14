import {
  exactSeamPitch,
  validPublicLead,
  crossLinks,
  type PublicLead,
} from "@scenurgy/settlement-pack/frontier";
import {
  ContractFault,
  decodeStrictJson,
  parseLocalId,
  validatePolygon,
  GeometryBudget,
} from "@scenurgy/contracts";
import {
  frontageScopesConflict,
  sameDistrictOutline,
  promenadeFrame,
  validPromenadeWalks,
  samePromenade,
  type Promenade,
  fitsCollectorLane,
  isSiteFacing,
  projectRoadside,
  roadsideGapLimit,
  roadsideLimit,
  roadsideRoleLimit,
  siteFeatureKinds,
  sketchPassage,
} from "@scenurgy/settlement-pack";
import type {
  Cell,
  SiteSketch,
  SketchZone,
  SketchCourse,
  SketchRoadside,
  SketchItem,
  SketchUse,
  SiteStyle,
  ZoneField,
  SketchFeature,
  FeatureConstraint,
} from "@scenurgy/settlement-pack";
import { binaryLayer, layers, relations } from "./sketch";
import { standardVocabulary, type SketchVocabulary } from "./vocabulary";

/** @param path - Form-data location. @param message - Expected value contract. */
function invalid(path: string, message: string): never {
  throw new ContractFault("InvalidRequirement", path, message);
}
/** @param input - Already bounded, strict JSON. @param keys - All supported members.
 * @param path - Path of the object. @returns A record with no unrecognized obligations. */
function object(input: unknown, keys: readonly string[], path: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input))
    return invalid(path, "Expected an object");
  if (Object.keys(input).some((key) => !keys.includes(key)))
    return invalid(path, "Unknown sketch field");
  return input as Record<string, unknown>;
}
/** @param input - Already decoded wire node. @param limit - Largest accepted count.
 * @param path - Pointer for invalid or excessive input; validates before mapping. */
function list(input: unknown, limit: number, path: string): readonly unknown[] {
  if (!Array.isArray(input)) return invalid(path, "Expected an array");
  if (input.length > limit)
    throw new ContractFault("BudgetExceeded", path, "Sketch count exceeds the authoring limit");
  return input;
}
/** @param input - Numeric input. @param min - Inclusive lower bound. @param max - Inclusive upper bound.
 * @param path - Source pointer. @param integral - Require an exact integer, e.g. a grid index. */
function number(input: unknown, min: number, max: number, path: string, integral = false): number {
  if (
    typeof input !== "number" ||
    !Number.isFinite(input) ||
    input < min ||
    input > max ||
    (integral && !Number.isInteger(input))
  )
    return invalid(path, "Number outside the supported sketch bounds");
  return input;
}
/** @param input - Symbol identity. @param vocabulary - Installed data keys only.
 * @param path - Source pointer. @returns A known form, brush channel or relation. */
function member<T extends Record<string, string>>(
  input: unknown,
  vocabulary: T,
  path: string,
): Extract<keyof T, string> {
  if (typeof input !== "string" || !Object.hasOwn(vocabulary, input))
    return invalid(path, "Unknown sketch choice");
  return input as Extract<keyof T, string>;
}
/** @param input - Complete style record. @param path - Position in the sketch. */
function style(input: unknown, path: string): SiteStyle {
  const row = object(input, ["period", "hue", "richness"], path);
  return {
    period: number(row.period, 0, 1, path + "/period"),
    hue: number(row.hue, 0, 360, path + "/hue"),
    richness: number(row.richness, 0, 1, path + "/richness"),
  };
}

/** Decode the compound basic form before it reaches a typed TS combinator. Director JSON uses
 * the public admission path directly, preserving its exact tokens and any additional vocabulary.
 * @param raw - Serialized basic form value, possibly from an external headless caller.
 * @param vocabulary - Pinned form, functional type and unary operation choices.
 * @returns Known sketch data; hostile keys, dropped requirements and unbounded arrays are rejected. */
export function readSiteSketch(
  raw: string,
  vocabulary: SketchVocabulary = standardVocabulary,
): SiteSketch {
  const root = object(
    decodeStrictJson(raw),
    [
      "size",
      "cellSize",
      "style",
      "relief",
      "vegetation",
      "rivers",
      "lakes",
      "samples",
      "items",
      "links",
      "features",
      "zones",
      "courses",
      "roadside",
      "limits",
      ...(vocabulary.decks ? ["decks"] : []),
      ...(vocabulary.strata ? ["zoneFields"] : []),
      ...(vocabulary.streetTypes ? ["frontages"] : []),
    ],
    "",
  );
  const size = number(root.size, 5, 48, "/size", true);
  const coordinate = (input: unknown, path: string) => number(input, 0, size - 1, path, true);
  const cell = (input: unknown, path: string): Cell => {
    const pair = list(input, 2, path);
    if (pair.length !== 2) return invalid(path, "Expected an X/Z grid coordinate");
    return [coordinate(pair[0], path + "/0"), coordinate(pair[1], path + "/1")];
  };
  // A bounded, exact preflight for local edits and text translations. The gateway still
  // revalidates the final metre geometry. A course visits cells; polygons use cell edges.
  const shapes = new GeometryBudget(32768);
  const vertices = (value: unknown, path: string, polygon: boolean): Cell[] => {
    const points = list(value, 64, path).map((v, i): Cell => {
      const at = path + "/" + String(i);
      if (!polygon) return cell(v, at);
      const pair = list(v, 2, at);
      return [number(pair[0], 0, size, at + "/0", true), number(pair[1], 0, size, at + "/1", true)];
    });
    if (points.length < (polygon ? 3 : 2)) return invalid(path, "Not enough vertices");
    if (polygon) validatePolygon(points, path, shapes);
    else if (points.some(([x, z], i) => points[i - 1]?.[0] === x && points[i - 1]?.[1] === z))
      return invalid(path, "A course needs distinct consecutive vertices");
    return points;
  };
  const zoneIds = new Set<string>(),
    courseIds = new Set<string>();
  const vectorId = (value: unknown, seen: Set<string>, path: string) => {
    const id = parseLocalId(value, path);
    // The shape prefix and name share the 128-character command-local identity budget.
    if (id.length > 120 || seen.has(id))
      return invalid(path, "Expected a unique shape name, up to 120 characters");
    seen.add(id);
    return id;
  };
  const zones: SketchZone[] =
    root.zones === undefined
      ? []
      : list(root.zones, 16, "/zones").map((input, i) => {
          const path = "/zones/" + String(i),
            row = object(input, ["id", "vertices"], path);
          return {
            id: vectorId(row.id, zoneIds, path + "/id"),
            vertices: vertices(row.vertices, path + "/vertices", true),
          };
        });
  const strength = (value: unknown, layer: ZoneField["layer"], path: string) =>
    number(value, 0, 1, path + "/value", binaryLayer(layer));
  const keys = new Set<string>();
  const zoneFields: ZoneField[] =
    root.zoneFields === undefined
      ? []
      : list(root.zoneFields, 16 * Object.keys(layers).length, "/zoneFields").map((entry, i) => {
          const path = "/zoneFields/" + String(i),
            row = object(entry, ["zone", "layer", "value"], path);
          const zone = parseLocalId(row.zone, path + "/zone"),
            layer = member(row.layer, layers, path + "/layer");
          if (!zoneIds.has(zone)) return invalid(path + "/zone", "Choose an existing region");
          const key = zone + "/" + layer;
          if (keys.has(key)) return invalid(path, "Use one default per region and layer");
          keys.add(key);
          return { zone, layer, value: strength(row.value, layer, path) };
        });
  const courses: SketchCourse[] =
    root.courses === undefined
      ? []
      : list(root.courses, 16, "/courses").map((input, i) => {
          const path = "/courses/" + String(i),
            row = object(input, ["id", "vertices", "layer"], path);
          const layer = row.layer;
          if (layer !== "water" && layer !== "road" && layer !== "clear" && layer !== "exclude")
            return invalid(path + "/layer", "Unknown course layer");
          return {
            id: vectorId(row.id, courseIds, path + "/id"),
            layer,
            vertices: vertices(row.vertices, path + "/vertices", false),
          };
        });
  const selectedZones = (input: unknown, path: string) => {
    const ids =
      input === undefined ? [] : list(input, 16, path).map((id) => parseLocalId(id, path));
    if (new Set(ids).size !== ids.length || ids.some((id) => !zoneIds.has(id)))
      return invalid(path, "Choose distinct named zones on this survey");
    return ids;
  };
  const features: SketchFeature[] =
    root.features === undefined
      ? []
      : list(root.features, 16, "/features").map((entry, i) => {
          const path = "/features/" + String(i),
            row = object(
              entry,
              ["id", "kind", "area", "near", ...(vocabulary.district ? ["zones", "crossing"] : [])],
              path,
            );
          const kind = siteFeatureKinds.find((k) => k === row.kind);
          if (!kind) return invalid(path, "Unknown feature kind");
          if ((kind === "river" || kind === "lake") && row.area !== undefined)
            return invalid(path, "Area applies to dry patches");
          const within = selectedZones(row.zones, path + "/zones");
          if (
            row.crossing !== undefined &&
            (row.crossing !== true || !within.length || kind !== "river")
          )
            return invalid(
              path + "/crossing",
              "A bridge needs a named river and at least one region",
            );
          const near =
            row.near === undefined
              ? undefined
              : object(row.near, ["feature", "distance"], path + "/near");
          return {
            id: parseLocalId(row.id, path + "/id"),
            kind,
            ...(within.length && { zones: within }),
            ...(row.crossing === true && { crossing: true as const }),
            ...(row.area !== undefined && {
              area: number(row.area, 1, size * size, path + "/area", true),
            }),
            ...(near && {
              near: {
                feature: parseLocalId(near.feature, path + "/near/feature"),
                distance: number(
                  near.distance === undefined ? 1 : near.distance,
                  0,
                  96,
                  path + "/near/distance",
                  true,
                ),
              },
            }),
          };
        });
  const names = new Set(features.map((f) => f.id));
  if (
    names.size !== features.length ||
    features.some((f) => f.near && (!names.has(f.near.feature) || f.near.feature === f.id))
  )
    return invalid("/features", "Check feature names and references");
  for (const kind of ["river", "lake"] as const)
    if (
      features.filter((f) => f.kind === kind).length +
        number(root[kind + "s"], 0, 3, "/" + kind + "s", true) >
      3
    )
      return invalid("/features", "At most three natural features of each water kind");
  const deckNames = new Set<string>();
  const decks =
    root.decks === undefined
      ? []
      : list(root.decks, 16, "/decks").map((input, i) => {
          const path = "/decks/" + String(i);
          const row = object(input, ["id", "river", "zones"], path);
          const id = parseLocalId(row.id, path + "/id"),
            river = parseLocalId(row.river, path + "/river"),
            within = selectedZones(row.zones, path + "/zones");
          if (names.has(id) || deckNames.has(id))
            return invalid(
              path + "/id",
              "Choose a deck name distinct from other decks and terrain features",
            );
          if (!features.some((f) => f.id === river && f.kind === "river"))
            return invalid(path + "/river", "Choose a named river for this deck");
          if (!within.length)
            return invalid(
              path + "/zones",
              "Choose at least one region for the entire deck and both landings",
            );
          deckNames.add(id);
          return { id, river, zones: within };
        });
  const limits =
    root.limits === undefined
      ? []
      : list(root.limits, 64, "/limits").map((e) => {
          const row = object(e, ["form", "max"], "/limits");
          return {
            form: member(row.form, vocabulary.items, "/limits/form") as SketchItem["form"],
            max: number(row.max, 0, 80, "/limits/max", true),
          };
        });
  const range = (
    value: unknown,
    path: string,
    density = false,
    ceiling = density ? 10000 : 80,
  ): readonly [number, number] => {
    const pair = list(value, 2, path);
    const lo = number(pair[0], density ? 0 : 1, ceiling, path, !density);
    return [lo, number(pair[1], lo, ceiling, path, !density)];
  };
  const cellSize = number(root.cellSize, 1, 10, "/cellSize");
  const frontages: NonNullable<SiteSketch["frontages"]>[number][] = [];
  let stations = 0,
    premises = 0;
  if (root.frontages !== undefined && vocabulary.streetTypes) {
    const rows = list(root.frontages, 16, "/frontages");
    for (const [index, input] of rows.entries()) {
      const path = "/frontages/" + String(index);
      const row = object(
        input,
        [
          "id",
          "type",
          "min",
          "end",
          "count",
          "floors",
          "style",
          ...(vocabulary.streetLanes ? ["collectorLane"] : []),
          ...(vocabulary.streetJunctions ? ["transverseLane"] : []),
          ...(vocabulary.urbanPairs ? ["subdivide"] : []),
          ...(vocabulary.sharedGrades ? ["sharedGrade"] : []),
          ...(vocabulary.sideSeams ? ["sideSeam"] : []),
          ...(vocabulary.pageSeams ? ["pageSeam"] : []),
          ...(vocabulary.urbanAxes ? ["promenade"] : []),
          ...(vocabulary.urbanLink ? ["crossLink"] : []),
          ...(vocabulary.publicLeads ? ["publicLead"] : []),
          ...(vocabulary.urbanContinuity ? ["continuity"] : []),
          ...(vocabulary.urbanWallShare ? ["wallShare"] : []),
          ...(vocabulary.urbanGap ? ["maxWallGap"] : []),
          ...(vocabulary.urbanWalks ? ["walkWidth"] : []),
          ...(vocabulary.urbanRims ? ["outline"] : []),
        ],
        path,
      );
      if (row.continuity !== undefined && row.continuity !== true)
        return invalid(
          path + "/continuity",
          "Omit the preference, or set it to true on one service of a measured promenade.",
        );
      if (row.sharedGrade !== undefined && (row.sharedGrade !== true || row.subdivide !== true))
        return invalid(
          path + "/sharedGrade",
          "Set subdivision on this role first, then opt in to lateral grading with another consenting role.",
        );
      if (
        row.pageSeam !== undefined &&
        (row.pageSeam !== true || row.subdivide !== true || !exactSeamPitch(cellSize))
      )
        return invalid(
          path + "/pageSeam",
          "Enable subdivision here and use an exactly representable station pitch (whole, half or quarter metres work).",
        );
      if (row.sideSeam !== undefined && (row.sideSeam !== true || row.pageSeam !== true))
        return invalid(
          path + "/sideSeam",
          "Enable page seams for this role first, then allow a side cut with the entry at home.",
        );
      if (row.subdivide !== undefined && row.subdivide !== true)
        return invalid(
          path + "/subdivide",
          "Omit this permission or set it to true to allow two complete lots per page.",
        );
      const transverse = row.transverseLane;
      if (transverse !== undefined && !fitsCollectorLane(cellSize, transverse))
        return invalid(
          path + "/transverseLane",
          "Use 2.8–3.75 m per cross-street lane plus at least 1.12 m per side for a kerb and sidewalk.",
        );
      const lane = row.collectorLane;
      if (lane !== undefined && !fitsCollectorLane(cellSize, lane))
        return invalid(
          path + "/collectorLane",
          "Use 2.8–3.75 m per lane, plus at least 1.12 m per side for a kerb and sidewalk. Increase cell size or narrow the lanes.",
        );
      const signed = (key: string, input: unknown = row[key]): Cell => {
        const point = path + "/" + key,
          pair = list(input, 2, point);
        const value = (v: unknown) => {
          const station = number(v, -(2 ** 24), 2 ** 24, point, true);
          if (Math.abs(station * cellSize) > 2 ** 24)
            return invalid(point, "District exceeds the signed metric grant");
          return station;
        };
        return [value(pair[0]), value(pair[1])];
      };
      const id = parseLocalId(row.id, path + "/id"),
        min = signed("min"),
        end = signed("end");
      const box = { min, end };
      let crossLink: PublicLead | undefined;
      if (row.crossLink !== undefined) {
        const line = list(row.crossLink, 2, path + "/crossLink");
        const a = [signed("crossLink/0", line[0]), signed("crossLink/1", line[1])] as const;
        if (!validPublicLead(a))
          return invalid(path + "/crossLink", "Use two axial stations separated by 10–128 cells.");
        crossLink = a;
      }
      let publicLead: PublicLead | undefined;
      if (row.publicLead !== undefined) {
        const line = list(row.publicLead, 2, path + "/publicLead");
        const axis = [signed("publicLead/0", line[0]), signed("publicLead/1", line[1])] as const;
        if (
          !validPublicLead(axis) ||
          axis.some(([x, z]) => x < min[0] || x >= end[0] || z < min[1] || z >= end[1])
        )
          return invalid(
            path + "/publicLead",
            "Use two signed points in this district on one public outlet axis 10–128 cells apart.",
          );
        publicLead = axis;
      }
      let promenade: Promenade | undefined;
      if (row.promenade !== undefined) {
        const line = list(row.promenade, 2, path + "/promenade");
        if (line.length !== 2)
          return invalid(path + "/promenade", "Enter exactly two station centres.");
        promenade = [signed("promenade/0", line[0]), signed("promenade/1", line[1])];
        if (
          !promenadeFrame(promenade, vocabulary.urbanBearing) ||
          promenade.some(([x, z]) => x < min[0] || x >= end[0] || z < min[1] || z >= end[1])
        )
          return invalid(
            path + "/promenade",
            "Enter two signed station centres inside the bounds. Offset at least six cells; run up to 128 cells. Subtract four from the run: offset ÷ adjusted run must be at most 1:4" +
              (vocabulary.urbanBearing ? "." : ", exact in eighths, twelfths or sixteenths."),
          );
        if (cellSize < 6 || style(root.style, "/style").period <= 0.39)
          return invalid(
            path + "/promenade",
            "A paved promenade requires 6–10 m cells and a period above 0.39.",
          );
      }
      const outline =
        row.outline !== undefined
          ? list(row.outline, 24, path + "/outline").map((v, i) =>
              signed("outline/" + String(i), v),
            )
          : undefined;
      if (outline) {
        if (
          outline.length < 3 ||
          outline.some(([x, z]) => x < min[0] || x > end[0] || z < min[1] || z > end[1])
        )
          return invalid(
            path + "/outline",
            "Use 3–24 station corners inside the signed district bounds.",
          );
        validatePolygon(outline, path + "/outline", shapes);
        if (
          frontages.some(
            (z) =>
              z.outline &&
              z.min[0] === min[0] &&
              z.min[1] === min[1] &&
              z.end[0] === end[0] &&
              z.end[1] === end[1] &&
              !sameDistrictOutline(z.outline, outline),
          )
        )
          return invalid(path + "/outline", "Groups sharing a survey must agree on one outline.");
      }
      if (id.length > 32 || id.includes(".") || frontages.some((z) => z.id === id))
        return invalid(
          path + "/id",
          "Choose a unique district name: up to 32 letters, digits, hyphens or underscores",
        );
      if (min[0] >= end[0] || min[1] >= end[1])
        return invalid(path, "District end must exceed its start along both axes");
      if (
        frontageScopesConflict(box, { min: [0, 0], end: [size, size] }) ||
        frontages.some((z) => frontageScopesConflict(box, z, vocabulary.mixedFrontages))
      )
        return invalid(
          path,
          vocabulary.mixedFrontages
            ? "Mixed street groups may share identical outside bounds but cannot partly overlap"
            : "Street districts must not overlap the local map or each other",
        );
      const count = range(row.count, path + "/count", false, 48);
      premises += count[1];
      stations += (end[0] - min[0]) * (end[1] - min[1]);
      const total = vocabulary.blockPremises ?? 48;
      if (stations > 16384 || premises > total)
        return invalid(
          path,
          "All signed districts share 16,384 stations and " + String(total) + " new premises",
        );
      if (
        lane !== undefined &&
        frontages.some(
          (z) =>
            z.collectorLane !== undefined &&
            z.collectorLane !== lane &&
            z.min[0] === min[0] &&
            z.min[1] === min[1],
        )
      )
        return invalid(path + "/collectorLane", "Shared districts must agree on the lane width.");
      if (
        transverse !== undefined &&
        frontages.some(
          (z) =>
            z.transverseLane !== undefined &&
            z.transverseLane !== transverse &&
            z.min[0] === min[0] &&
            z.min[1] === min[1],
        )
      )
        return invalid(
          path + "/transverseLane",
          "Shared districts must agree on the cross-street lane width.",
        );
      const same = frontages.filter((z) => z.min[0] === min[0] && z.min[1] === min[1]);
      if (publicLead && same.some((z) => z.publicLead))
        return invalid(path + "/publicLead", "One projected public approach per district.");
      const other = same.find((z) => z.promenade)?.promenade;
      if (promenade && other && !samePromenade(promenade, other))
        return invalid(
          path + "/promenade",
          "One shared district may have only one promenade alignment.",
        );
      if (
        (promenade || other) &&
        (lane !== undefined ||
          transverse !== undefined ||
          same.some((z) => z.collectorLane !== undefined || z.transverseLane !== undefined))
      )
        return invalid(
          path + "/promenade",
          "An oblique walking street cannot also carry motor lanes.",
        );
      frontages.push({
        ...(crossLink && { crossLink }),
        ...(publicLead && { publicLead }),
        ...(row.continuity && { continuity: true as const }),
        ...(row.maxWallGap !== undefined && {
          maxWallGap: number(row.maxWallGap, 0, Number.MAX_SAFE_INTEGER, path + "/maxWallGap"),
        }),
        ...(row.wallShare !== undefined && {
          wallShare: number(row.wallShare, 0, 1, path + "/wallShare"),
        }),
        ...(row.walkWidth !== undefined && {
          walkWidth: number(row.walkWidth, 0.9, 2.5, path + "/walkWidth"),
        }),
        ...(promenade && { promenade }),
        ...(outline && { outline }),
        ...(row.sharedGrade && { sharedGrade: true as const }),
        ...(row.sideSeam && { sideSeam: true as const }),
        ...(row.pageSeam && { pageSeam: true as const }),
        ...(row.subdivide && { subdivide: true as const }),
        ...(lane !== undefined && { collectorLane: lane }),
        ...(transverse !== undefined && { transverseLane: transverse }),
        id,
        min,
        end,
        type: member(row.type, vocabulary.streetTypes, path + "/type"),
        count,
        ...(row.floors !== undefined && { floors: range(row.floors, path + "/floors", false, 12) }),
        ...(row.style !== undefined && { style: style(row.style, path + "/style") }),
      });
    }
  }
  if (!crossLinks(frontages))
    return invalid(
      "/frontages",
      "Specify the same transverse once in each adjacent measured promenade district. Both straight public leads must extend at least five stations past their junction.",
    );
  if (!validPromenadeWalks(frontages, cellSize, vocabulary.urbanBearing))
    return invalid(
      "/frontages",
      frontages.some((z) => z.maxWallGap !== undefined)
        ? "Require one positive maximum gap per measured promenade with exact counts. Give each wall-share minimum once and specify a feasible sidewalk."
        : frontages.some((z) => z.wallShare !== undefined)
          ? "Use one wall share above 0 through 1 in a district with exact counts, a measured sidewalk and an oblique promenade."
          : frontages.some((z) => z.continuity)
            ? "Use the gap preference once per aligned district, with a feasible promenade and a measured sidewalk."
            : "Provide one feasible sidewalk width per aligned district. Paired oblique lots require a measured sidewalk.",
    );
  for (const z of frontages)
    if (
      z.transverseLane !== undefined &&
      !frontages.some(
        (g) => g.collectorLane !== undefined && z.min[0] === g.min[0] && z.min[1] === g.min[1],
      )
    )
      return invalid("/frontages", "Cross streets need two-way collectors in the same district.");
  const roadside =
    root.roadside === undefined
      ? []
      : list(root.roadside, roadsideLimit, "/roadside").map((input, i): SketchRoadside => {
          const path = "/roadside/" + String(i),
            row = object(input, ["course", "segment", "side", "gap", "roles"], path),
            pair = list(row.gap, 2, path + "/gap");
          const side = row.side;
          if (side !== "north" && side !== "east" && side !== "south" && side !== "west")
            return invalid(path + "/side", "Choose a compass side of the course");
          return {
            course: parseLocalId(row.course, path + "/course"),
            segment: number(row.segment, 0, 62, path + "/segment", true),
            side,
            gap: [
              number(pair[0], 0, roadsideGapLimit, path + "/gap/0"),
              number(pair[1], 0, roadsideGapLimit, path + "/gap/1"),
            ],
            roles: list(row.roles, roadsideRoleLimit, path + "/roles").map((id) =>
              parseLocalId(id, path + "/roles"),
            ),
          };
        });
  const sketch: SiteSketch = {
    ...(roadside.length && { roadside }),
    ...(decks.length && { decks }),
    ...(frontages.length && { frontages }),
    ...(limits.length && { limits }),
    ...(features.length && { features }),
    ...(zones.length && { zones }),
    ...(zoneFields.length && { zoneFields }),
    ...(courses.length && { courses }),
    size,
    cellSize,
    style: style(root.style, "/style"),
    relief: number(root.relief, 0, 40, "/relief"),
    vegetation: number(root.vegetation, 0, 1, "/vegetation"),
    rivers: number(root.rivers, 0, 3, "/rivers", true),
    lakes: number(root.lakes, 0, 3, "/lakes", true),
    samples: list(root.samples, 4096, "/samples").map((entry, i) => {
      const path = "/samples/" + String(i),
        row = object(entry, ["at", "layer", "value"], path);
      const layer = member(row.layer, layers, path + "/layer");
      return {
        at: cell(row.at, path + "/at"),
        layer,
        value: strength(row.value, layer, path),
      };
    }),
    items: list(root.items, 80, "/items").map((entry, i) => {
      const path = "/items/" + String(i),
        row = object(
          entry,
          [
            "id",
            "form",
            "uses",
            "pin",
            ...(vocabulary.facing ? ["facing"] : []),
            "region",
            "zones",
            "floors",
            "style",
            "amount",
            "density",
            "coverage",
            "include",
            "terrain",
          ],
          path,
        );
      const facing = row.facing;
      if (facing !== undefined && !isSiteFacing(facing))
        return invalid(path + "/facing", "Choose a cardinal front: north, east, south or west");
      const uses =
        row.uses === undefined
          ? []
          : list(row.uses, Object.keys(vocabulary.uses).length, path + "/uses").map(
              (use, index) =>
                member(use, vocabulary.uses, path + "/uses/" + String(index)) as SketchUse,
            );
      if (new Set(uses).size !== uses.length)
        return invalid(path + "/uses", "Duplicate functional use");
      const within = selectedZones(row.zones, path + "/zones");
      let region: readonly [number, number, number, number] | undefined;
      if (row.region !== undefined) {
        const values = list(row.region, 4, path + "/region");
        if (values.length !== 4) return invalid(path + "/region", "Expected complete grid bounds");
        region = [
          coordinate(values[0], path + "/region/0"),
          coordinate(values[1], path + "/region/1"),
          coordinate(values[2], path + "/region/2"),
          coordinate(values[3], path + "/region/3"),
        ];
        if (region[0] > region[2] || region[1] > region[3])
          return invalid(path + "/region", "Expected ordered grid bounds");
      }
      const terrain: FeatureConstraint[] =
        row.terrain === undefined
          ? []
          : list(row.terrain, 32, path + "/terrain").map((entry) => {
              const rel = object(entry, ["feature", "kind", "distance"], path + "/terrain");
              const feature = parseLocalId(rel.feature, path + "/terrain/feature"),
                kind = rel.kind;
              if (
                !names.has(feature) ||
                !(kind === "near" || kind === "apart" || kind === "inside")
              )
                return invalid(path + "/terrain", "Unknown terrain relation or feature");
              return {
                kind,
                feature,
                distance: number(
                  rel.distance === undefined ? (kind === "inside" ? 0 : 1) : rel.distance,
                  0,
                  kind === "inside" ? 0 : 96,
                  path + "/terrain/distance",
                  true,
                ),
              };
            });
      if (
        row.include !== undefined &&
        row.amount === undefined &&
        row.density === undefined &&
        row.coverage === undefined
      )
        return invalid(path, "Only populations can include named roles");
      return {
        id: parseLocalId(row.id, path + "/id"),
        ...(row.amount !== undefined && { amount: range(row.amount, path + "/amount") }),
        ...(row.coverage !== undefined && {
          coverage: range(row.coverage, path + "/coverage", true, 1),
        }),
        ...(row.density !== undefined && { density: range(row.density, path + "/density", true) }),
        ...(row.include !== undefined && {
          include: list(row.include, 80, path + "/include").map((id) =>
            parseLocalId(id, path + "/include"),
          ),
        }),
        ...(terrain.length && { terrain }),
        form: member(row.form, vocabulary.items, path + "/form") as SketchItem["form"],
        ...(uses.length && { uses }),
        ...(row.pin !== undefined && { pin: cell(row.pin, path + "/pin") }),
        ...(facing !== undefined && { facing }),
        ...(region && { region }),
        ...(within.length && { zones: within }),
        ...(row.floors !== undefined && {
          floors: number(row.floors, 1, 12, path + "/floors", true),
        }),
        ...(row.style !== undefined && { style: style(row.style, path + "/style") }),
      };
    }),
    links: list(root.links, 4096, "/links").map((entry, i) => {
      const path = "/links/" + String(i),
        row = object(
          entry,
          [
            "from",
            "to",
            "kind",
            "distance",
            ...(vocabulary.traverse || vocabulary.decks ? ["via"] : []),
            ...(vocabulary.journeys ? ["along"] : []),
          ],
          path,
        );
      const pair = {
        from: parseLocalId(row.from, path + "/from"),
        to: parseLocalId(row.to, path + "/to"),
      };
      const kind = member(row.kind, relations, path + "/kind");
      const via = row.via === undefined ? undefined : parseLocalId(row.via, path + "/via");
      if (
        via !== undefined &&
        (kind !== "connect" ||
          pair.from === pair.to ||
          (!deckNames.has(via) &&
            !(
              vocabulary.traverse &&
              features.some((f) => f.id === via && f.kind === "river" && f.crossing)
            )))
      )
        return invalid(
          path + "/via",
          vocabulary.decks
            ? "Choose a declared crossing for a walk between two distinct roles"
            : "Connect two distinct roles via a river with a required bridge",
        );
      if (row.along !== undefined && kind !== "connect")
        return invalid(path + "/along", "Only a walkable route can follow a required road");
      const slice =
        row.along === undefined
          ? undefined
          : object(row.along, ["course", "first", "last"], path + "/along");
      if (kind === "servedBy") {
        if (row.distance !== undefined)
          return invalid(path, "Specify a distance as a separate spatial constraint");
        return { ...pair, kind };
      }
      return {
        ...pair,
        kind,
        ...(via !== undefined && { via }),
        ...(slice && {
          along: {
            course: parseLocalId(slice.course, path + "/along/course"),
            first: number(slice.first, 0, 63, path + "/along/first", true),
            last: number(slice.last, 0, 63, path + "/along/last", true),
          },
        }),
        distance: number(
          row.distance,
          kind === "connect" ? 1 : 0,
          kind === "connect" ? 1 : 96,
          path + "/distance",
          true,
        ),
      };
    }),
  };
  if (roadside.length) {
    try {
      projectRoadside(sketch);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return invalid("/roadside", error.message);
    }
  }
  if (vocabulary.journeys) {
    try {
      sketchPassage(sketch);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return invalid("/links", error.message);
    }
  }
  return sketch;
}
