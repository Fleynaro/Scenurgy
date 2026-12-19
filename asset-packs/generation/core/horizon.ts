import type { Circuits } from "../urban/fortified/lease";
import { publicWay } from "../urban/sidewalk";
import { streetGrade } from "../urban/street-lift";
import type { PageInput, Parts, XZ } from "../contracts";
import { type surfaceFor, surfaceMeshes } from "../terrain";
import { shoreSites } from "../terrain/beach";
import { spatialIndex, touches } from "./spatial";
import { groveBounds, planting } from "../terrain/vegetation";
import { streets } from "../urban";
import { frontages } from "../urban/frontage";
import { combineSharedEstates, massingOptions, sharedEstatePlans } from "../urban/infill";
import { Skyline } from "../urban/skyline";
import { offset } from "../urban/metric";
import { type SurveyInput } from "../urban/district";
import { skylineRecipe } from "../resolver/buildings";
import type { RequiredPlan } from "./placements";
import type { ParkCover } from "../urban/amusement/ground-pockets";
import type { AuthoredMeadows } from "../terrain/authored-meadow";
import type { portraits } from "../resolver/vegetation";
import { inBounds, owner, PAGE_SIZE, pageBounds } from "./geometry";
import { treeSeasonContext } from "./season";

/** @param input - Aligned 2x2 survey and the ordinary placement exclusions.
 * @param surface - The foreground land kernel. @param required - Once-per-map
 * required sites, not a second allocation of the director's quota.
 * @param crowns - Shared nursery portraits for this drawing.
 * @param circuits - Active historical enclosure bearings, if any.
 * @param entries - Enables the optional native doorway table on supported front faces.
 * @returns Non-interactive preview batches separated by owner page. Never
 * submit these as native instances, physics, picking or semantic evidence.
 *
 * Survey only once for the four pages. An entire sector is keyed by absolute
 * signed coordinates; changing the camera does not reroll any neighbour.
 * Full pavement, vegetation, required detail and proof of fit remain owned
 * by the native window when it arrives. */
export function horizon(
  input: PageInput & SurveyInput,
  surface: ReturnType<typeof surfaceFor>,
  required: RequiredPlan,
  crowns: ReturnType<typeof portraits>,
  circuits?: Circuits,
  entries = false,
  ground = surface,
  parkCover?: ParkCover,
  meadow?: AuthoredMeadows,
): Parts {
  const { bounds, signal, contextAt } = input;
  signal?.throwIfAborted();
  const network = streets(input, surface);
  const { pavement, layout } = publicWay(network, input, surface);
  const ordinary = frontages(network, layout, surface);
  const survey = { plan: network, surface, lots: ordinary };
  const offered = sharedEstatePlans(ordinary, layout, survey);
  // Check the same protected amenities as native stock. Only a candidate
  // block pays for the additional complete fitness survey.
  const complete = offered.length ? frontages(network, layout, surface, true) : undefined;
  const joined = complete ? sharedEstatePlans(complete, layout,
    { ...survey, lots: complete.filter(lot => !lot.fitness) }) : offered;
  const lots = combineSharedEstates(ordinary, joined);
  const estateSlots = new Map(joined.map(group => [group.plot.lot.id, group.slots]));
  const reservations = [
    ...input.reservations,
    ...pavement,
    ...lots.map(({ id, bounds }) => ({ id, bounds })),
  ];
  const batches = new Map<number, Skyline>();
  // The quadrant partition never hashes a global metre coordinate to 32 bits.
  const batch = (at: XZ) => {
    const p = owner(at);
    const key = (p.x - input.page.x) * 2 + (p.z - input.page.z);
    let b = batches.get(key);
    if (!b) {
      b = new Skyline(pageBounds(p).min, entries);
      batches.set(key, b);
    }
    return b;
  };
  if (circuits)
    for (const { piece } of circuits.structures) {
      if (inBounds(bounds, piece.at)) batch(piece.at).enclosure(piece);
    }
  const grade = streetGrade(input.map, surface);
  for (const piece of network.pieces)
    if (inBounds(bounds, piece.at)) {
      signal?.throwIfAborted();
      const context = (input.streetContextAt ?? contextAt)(piece.at);
      batch(piece.at).road(
        piece,
        network.heritage.has(piece.id) ? { ...context, era: "medieval" } : context,
        grade,
        input.map.seed,
      );
    }
  for (const site of network.depots)
    if (inBounds(bounds, site.at))
      batch(site.at).building(site.id, { ...site.at, y: 5.08 }, site.yaw, {
        width: 26,
        depth: 34,
        wallHeight: 7.8,
        wallColour: 0xa59985,
        roofColour: 0x626566,
      });
  for (const lot of lots)
    for (const { slot, options } of massingOptions(lot, input, { plan: network, surface }, estateSlots.get(lot.id))) {
      signal?.throwIfAborted();
      for (const option of options) {
        if (option.classId === "tree") {
          const tree = crowns(
            option.seed,
            option.context?.warmth,
            option.params,
            treeSeasonContext(option.context),
          );
          if (tree.width <= slot.width * 0.5 + 0.0001 && tree.depth <= slot.depth * 0.5 + 0.0001)
            batch(slot.at).tree(
              slot.id,
              { ...slot.at, y: slot.y ?? surface.groundAt(slot.at) + (slot.step ?? 0) },
              lot.yaw,
              tree,
            );
          // The boulevard nursery deliberately retries smaller crowns.
          // Preserve that native order only in signed modern Russian
          // public walks. A failed tree may not reveal a non-tree offer.
          else if (
            lot.promenade && slot.streetside === "square" &&
            option.context?.region === "russia" &&
            (option.context.era === undefined || option.context.era === "modern") &&
            options[options.indexOf(option) + 1]?.classId === "tree"
          )
            continue;
          break;
        }
        const values = skylineRecipe(option);
        if (!values) continue;
        const porch = option.classId === "house" || option.classId === "tavern";
        // A work apron may move the home across a signed page boundary.
        // Keep the same owner, bearing and setback as native placement.
        const base = offset(slot.at, lot.yaw, 0, porch ? -0.5 : 0);
        batch(slot.at).building(
          slot.id,
          { ...base, y: slot.y ?? surface.groundAt(slot.at) + (slot.step ?? 0) },
          lot.yaw + (slot.perpendicular || slot.horizonMass ? slot.turn ?? 0 : 0),
          values,
          option.sheetCourses,
        );
        break;
      }
    }
  for (const p of required.placements)
    if (inBounds(bounds, p.pivot)) {
      const values = skylineRecipe(p.request);
      if (values) batch(p.pivot).building(p.reservation.id, p.at, p.yaw, values);
    }
  const blockers = spatialIndex(reservations.map((r) => ({ bounds: r.bounds, value: r.id })));
  for (const { id, p, site, context } of planting(
    { ...input, reservations },
    ground,
    true,
    blockers,
  )) {
    const tree = crowns(site.seed, context.warmth, site.params, treeSeasonContext(context));
    if (site.params) {
      const box = groveBounds(p, site.yaw, tree.width, tree.depth);
      if (blockers(box).length || surface.works.some((w) => touches(box, w.bounds))) continue;
    }
    batch(p).tree(id, { ...p, y: site.groundY ?? ground.groundAt(p) }, site.yaw, tree);
  }
  // Both representations use the same strand invitations and exclusions.
  // Emit only supported shade silhouettes; booths, nets and terraces
  // remain native. Sort the optional queue before applying each owner's
  // cap; one address always carries both canopies of a paired shade.
  if (surface.landscape.marine) {
    const shades = [];
    for (const site of shoreSites({ ...input, reservations }, surface, false)) {
      const { id, p, yaw, seed, classId, context, params } = site;
      if (!inBounds(bounds, p)) continue;
      if (classId === "tree")
        batch(p).tree(
          id,
          { ...p, y: surface.groundAt(p) },
          yaw,
          crowns(seed, context.warmth, params, treeSeasonContext(context)),
        );
      else if (Number(params.shades) > 0) shades.push(site);
    }
    // On very busy shores, keep colour and coverage along the whole
    // shore instead of exhausting the cap in one high-ranked group.
    const cellWidth = PAGE_SIZE / 4;
    const pockets = new Map<string, number>();
    const ranked = shades
      .sort((a, b) => b.rank - a.rank || (a.id < b.id ? -1 : Number(a.id > b.id)))
      .map((site) => {
        // 32 m divides every signed 128 m owner. Each cell gets its best
        // site before any gets a second, independent of observer order.
        const key =
          String(Math.floor(site.p.x / cellWidth)) + ":" + String(Math.floor(site.p.z / cellWidth));
        const pass = pockets.get(key) ?? 0;
        pockets.set(key, pass + 1);
        return { site, pass };
      });
    for (const {
      site: { id, p, yaw, params },
    } of ranked.sort((a, b) => a.pass - b.pass))
      batch(p).shoreShade(id, { ...p, y: surface.groundAt(p) }, yaw, params);
  }
  const instances = [];
  for (let x = bounds.min.x; x < bounds.max.x; x += PAGE_SIZE)
    for (let z = bounds.min.z; z < bounds.max.z; z += PAGE_SIZE) {
      const at = { x, y: 0, z };
      const b = pageBounds(owner(at));
      const relief = surfaceMeshes(b, ground, () => false, signal, contextAt, true, undefined,
        parkCover, meadow?.(b, reservations));
      const mass = batch(at).finish();
      const meshes = relief.flatMap((i) => i.meshes);
      if (mass) meshes.push(mass);
      instances.push({
        id: JSON.stringify(["horizon", x, z]),
        at,
        yaw: 0,
        classId: "survey",
        providerId: "generation:horizon",
        meshes,
      });
    }
  return {
    instances,
    reservations: [],
    dependencies: [],
    issues: [...surface.issues, ...network.issues],
  };
}
