import type {
  Instance,
  Issue,
  PageInput,
  Parts,
  ResolveRequest,
  Surface,
  Values,
  XZ,
} from "../contracts";
import { dice, inBounds, owner } from "../core";
import { expand, pointBounds, touches } from "../core/spatial";
import { frontages, type Parcel } from "./frontage";
import { pavementRise } from "./forecourt";
import { offset } from "./metric";
import type { streets } from "./network";

interface Kind {
  classId: string;
  params?: Values;
}
interface Slot {
  id: string;
  at: XZ;
  width: number;
  depth: number;
  options: readonly Kind[];
  step?: number;
}

/** @param lot - A physical parcel, not a named district preset.
 * @param pick - Independent channels for use, height and stock.
 * @returns Ranked classes that genuinely fit this part of the town.
 * The employment gradient affects both height and land use. Gothic finish
 * alone never converts a contemporary office into a medieval cottage. */
function zoning(lot: Parcel, pick: (key: string) => number): Kind[] {
  const { width, depth, centerScore, density, village, context } = lot;
  const use = pick("use"),
    h = pick("vertical");
  const weight = density * (0.24 + 0.76 * centerScore);
  const house = { classId: "house", params: { floors: 1 + Math.floor(h * 2.4) } };
  const inn: Kind = { classId: "tavern" };
  if (village || context.era === "medieval")
    return use < 0.06 + 0.25 * centerScore ? [inn, house] : [house];
  const tower = {
    classId: "commercial",
    params: { floors: 3 + Math.floor((8 + 40 * weight) * (0.26 + 0.74 * h)) },
  };
  const apartment = {
    classId: "apartment",
    params: { floors: 2 + Math.floor((6 + 21 * weight) * (0.28 + 0.72 * h)) },
  };
  if (lot.court || lot.exposed) {
    // Medium-height corners leave space and daylight at the large crossing.
    // The innermost wedges are public courtyards, not more curtain walls.
    const frontage = width >= 25 && depth >= 21 && use > 0.42 ? "commercial" : "apartment";
    return [
      { classId: frontage, params: { floors: 2 + Math.floor(h * (lot.court ? 5 : 7)) } },
      house,
    ];
  }
  const choices: Kind[] = [];
  if (width >= 20 && depth >= 21 && use < 0.11 * (1 - centerScore) ** 2)
    choices.push({ classId: "industrial" });
  if (width >= 25 && depth >= 21 && use > 0.98 - 0.8 * centerScore * density) choices.push(tower);
  if (width >= 20 && depth >= 16 && (weight > 0.46 || use > 0.48 - 0.6 * centerScore))
    choices.push(apartment);
  choices.push(house);
  return choices;
}

/** @param lot - Unobstructed land from kerb to rear yard.
 * @param input - Immutable drawing and seed.
 * @returns Non-intersecting strips along an entrance. Keep clear space at
 * the door centre, and give a footway a separate civic/service margin. */
function divide(lot: Parcel, input: PageInput): Slot[] {
  const { id, at, yaw, width, depth, verge } = lot;
  const pick = (tag: string) => dice(input.map.seed, id + ":" + tag);
  const options = zoning(lot, pick);
  const slots: Slot[] = [];
  const park = (lot.court && pick("green-space") < 0.56) || (lot.exposed && width < 25);
  const rural = lot.village || lot.context.era === "medieval";
  const step = rural ? 0 : pavementRise;
  if (park) {
    const amenity = pick("amenity");
    const civic =
      amenity < 0.32
        ? "memorial"
        : amenity < 0.55
          ? "fountain"
          : amenity < 0.8
            ? "pergola"
            : "swing";
    const garden = (tag: string, x: number, z: number, w: number, d: number, stock: Kind[]) => {
      slots.push({
        id: id + ":" + tag,
        at: offset(at, yaw, x, z),
        width: w,
        depth: d,
        options: stock,
      });
    };
    const grove = width >= 19 && depth >= 19;
    const axis = (name: string) => (name === "x" ? width : depth);
    const central = (name: string) => Math.min(10, axis(name) - (grove ? 12 : 1));
    garden("square", 0, 0, central("x"), central("z"), [
      { classId: civic },
      { classId: "street-clock" },
    ]);
    if (grove)
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          garden(
            "canopy" + String(x) + ":" + String(z),
            x * (width * 0.5 - 3),
            z * (depth * 0.5 - 3),
            5.8,
            5.8,
            [
              {
                classId: "tree",
                params: {
                  height: 8.2,
                  radius: 1.8,
                  depth: 0.85,
                  lean: 0,
                  windsweep: 0,
                  trunkRadius: 0.21,
                },
              },
              { classId: "shrub" },
            ],
          );
        }
  } else slots.push({ id, at, width, depth, options, step });
  // A single pad connects the actual door to the sidewalk regardless of
  // setbacks in the native facade. A planted garden keeps its exposed soil.
  if (step) {
    const w = lot.pavingWidth;
    const length = verge + lot.kerbReach + (park ? 0 : depth);
    slots.push({
      id: id + ":paving",
      at: offset(at, yaw, 0, depth * 0.5 + verge + lot.kerbReach - length * 0.5),
      width: w,
      depth: length,
      options: [{ classId: "public-paving", params: { width: w, depth: length, rise: step } }],
    });
  }
  const curb = (tag: string, x: number, w: number, d: number, list: Kind[]) => {
    slots.push({
      id: id + ":" + tag,
      at: offset(at, yaw, x, depth * 0.5 + verge * 0.5),
      width: w,
      depth: d,
      options: list,
      step,
    });
  };
  // Reserve a full three-metre walk between the furniture strips. A
  // manoeuvring area in front of the door must survive all stock choices.
  curb("threshold", 0, 3.2, 2.2, [{ classId: "entry-apron" }]);
  const half = Math.min(8, width * 0.5 - 2.3);
  const out = 2.1 + half * 0.5;
  const fence = {
    classId: "fence",
    params: { survey: "[]", corner: 0, rise: 0, gate: false, opening: 0, bays: 3, pitch: 2 },
  };
  const crown = {
    classId: "tree",
    params: { height: 5.8, radius: 1.2, depth: 0.8, lean: 0, windsweep: 0, trunkRadius: 0.15 },
  };
  const fallback = { classId: "shrub" };
  const street = pick("street");
  const publicSpace = rural
    ? ["draw-well", "trellis", "stock-trough", "bench", "wheelbarrow"]
    : [
        "street-clock",
        "direction-post",
        "bench",
        "shelter",
        "cycle-rack",
        "ticket-machine",
        "service-cabinet",
        "hydrant",
        "planter",
        "stair-hood",
      ];
  const index = Math.floor(pick("utility") * publicSpace.length);
  const kit = { classId: publicSpace[index] ?? "bench" };
  const planted = rural || street < 0.38;
  const west = planted ? crown : { classId: "street-light" };
  const east = pick("boundary") < (rural ? 0.68 : 0.23) ? fence : kit;
  const side = pick("side") > 0.5 ? 1 : -1;
  curb("public", -out * side, half, verge - 0.2, [west, fallback]);
  curb("service", out * side, half, verge - 0.2, [east, kit, fallback]);
  // Large frontages have two clear outer pockets beyond the two central
  // fittings. A pair of independently surveyed street trees frames a real
  // shop front even when the facing carriageway belongs to another page.
  const spare = width * 0.5 - 2.3 - half;
  if (!rural && spare >= 3.8) {
    const gap = 2.25 + half + spare * 0.5;
    curb("crown", -gap, spare - 0.1, verge - 0.15, [crown, fallback]);
    curb("light", gap, spare - 0.1, verge - 0.15, [
      { classId: planted ? "street-light" : "bench" },
      fallback,
    ]);
  }
  return slots;
}

/** @param input - Planning revision, not viewer coordinates.
 * @param lot - Oriented frontage. @param slot - Physical parcel partition.
 * @param option - One stable native stock candidate. @param context - Inherited local axes.
 * @returns One recipe shared by distant projection and measured native detail. */
function stockRequest(
  input: PageInput,
  lot: Parcel,
  slot: Slot,
  option: Kind,
  context: Parcel["context"],
): ResolveRequest {
  const { id, width, depth } = slot;
  // Shared street stock comes from a few local suppliers. Its cohort
  // and template key do not change when an adjacent page is evicted.
  const kind = option.classId;
  const cohort =
    kind === "public-paving" || kind === "entry-apron"
      ? 0
      : Math.floor(dice(input.map.seed, id + ":supplier") * (id === lot.id ? 9 : 3));
  const seed = Math.floor(
    dice(input.map.seed, lot.source + ":" + kind + ":" + String(cohort)) * 0x7fffffff,
  );

  const planted = kind === "tree" || kind === "shrub";
  const porch = kind === "house" || kind === "tavern";
  return {
    id,
    ...option,
    context,
    seed,
    lod: input.lod,
    ...(planted && { reserveLods: true }),
    // Only buildings adapt their dimensions to the lot. Reusing
    // the same kit request on wider kerbs shares e.g. a tree atlas.
    // The measured, rotated envelope test below still applies to all.
    ...(id === lot.id && { maxWidth: width, maxDepth: porch ? depth - 1 : depth }),
    ...(input.signal && { signal: input.signal }),
  };
}

/** @param lot - Exact same site as the active generator.
 * @param input - Local survey. @returns Unbuilt candidates; a tree across
 * the page line belongs to its root, not to the centre of the parcel. */
export function* massingOptions(lot: Parcel, input: PageInput) {
  for (const slot of divide(lot, input)) {
    if (slot.id !== lot.id && slot.options[0]?.classId !== "tree") continue;
    if (!inBounds(input.bounds, slot.at)) continue;
    const context = input.contextAt(slot.at);
    yield { slot, options: slot.options.map((k) => stockRequest(input, lot, slot, k, context)) };
  }
}

/**
 * @param input - Current page and class resolver.
 * @param surface - Bank cuts and graded land.
 * @param plan - Connected and retained physical street spans.
 * @returns Realized native stock. Reserve full plots on all observers, but
 * only the owner resolves each slot. No neighbour requests are recursive.
 */
export async function infill(
  input: PageInput,
  surface: Surface,
  plan: ReturnType<typeof streets>,
): Promise<Parts> {
  const lots = frontages(plan, input, surface);
  const issues: Issue[] = [],
    instances: Instance[] = [];
  const required = new Map<string, XZ>();
  for (const lot of lots) {
    if (!touches(lot.bounds, input.bounds)) continue;
    for (const slot of divide(lot, input)) {
      const { at, id, width, depth, options } = slot;
      if (!inBounds(input.bounds, at)) {
        const page = owner(at);
        required.set(JSON.stringify(page), page);
        continue;
      }
      // The same clearance test below rejects any slot protrusion > 0.1 mm.
      // Its circumcircle includes asymmetric anchors at any frontage yaw.
      if (
        input.crop &&
        !touches(input.crop, expand(pointBounds(at), Math.hypot(width, depth) / 2 + 0.001))
      )
        continue;
      input.signal?.throwIfAborted();
      const context = input.contextAt(at);
      for (const option of options) {
        const kind = option.classId;
        const porch = kind === "house" || kind === "tavern";
        const result = await input.resolve(stockRequest(input, lot, slot, option, context));
        if (result.issue) {
          if (result.issue.code === "unsupported" || result.issue.code === "conflict") continue;
          issues.push({ ...result.issue, source: lot.source });
          break;
        }
        const { providerId, meshes, params, min, max, frontYaw, anchor, contact } = result.asset;
        // A sparse BBox is not an anchor. A native trunk/base or nominal
        // origin stays at the same position if the roof, lamp head or
        // foliage changes silhouette between render tiers. Set a porch back
        // by a constant half-metre to clear the front landing.
        const yaw = lot.yaw - (frontYaw ?? 0);
        const local = anchor ?? { x: 0, y: 0, z: 0 };
        const base = offset(at, lot.yaw, 0, porch ? -0.5 : 0);
        const pivot = offset(base, yaw, -local.x, -local.z);
        const y = surface.groundAt(at) - local.y + (slot.step ?? 0);
        // Test the displaced, rotated corners rather than assuming that
        // centring a nominal rectangle also centres an asymmetric eave.
        const clearance = offset(
          { x: 0, z: porch ? -0.5 : 0 },
          -(frontYaw ?? 0),
          -local.x,
          -local.z,
        );
        const outside = (x: number, z: number) => {
          const p = offset(clearance, -(frontYaw ?? 0), x, z);
          return Math.abs(p.x) > width * 0.5 + 0.0001 || Math.abs(p.z) > depth * 0.5 + 0.0001;
        };
        if (
          outside(min.x, min.z) ||
          outside(min.x, max.z) ||
          outside(max.x, min.z) ||
          outside(max.x, max.z)
        )
          continue;
        instances.push({
          id,
          source: lot.source,
          at: { ...pivot, y },
          yaw,
          providerId,
          classId: kind,
          meshes,
          params,
          context,
          ...(contact ? { contact } : {}),
        });
        break;
      }
    }
  }
  return {
    instances,
    issues,
    reservations: lots.map(({ id, bounds }) => ({ id, bounds })),
    dependencies: [...required.values()],
  };
}
