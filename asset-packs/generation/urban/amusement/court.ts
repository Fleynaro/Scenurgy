import type { Asset, Instance, Resolve, ResolveRequest, Resolved, Values, XYZ } from "../../contracts";
import { boundsOf, dice } from "../../core/geometry";
import { courtTrees } from "../garden";
import { offset } from "../metric";
import { carouselThreshold, dock } from "./dock";
import { footprint, landscape, type Part } from "./landscape";
import { picnicCourt, tableOnPad } from "./picnic";
import { gardenLoop } from "./garden-loop";
import { familyJoins, familyOnPad, familyPlayCourt } from "./family-play";
import { districtFitting, districtGrounds } from "./district";
import type { ParkGroundLandscape, ParkGroundPocket } from "./ground-pockets";

const producer = "urban.amusement-court";
export const amusementCourt = "amusement-court";
type Site = Readonly<{
  asset: Omit<Asset, "meshes">;
  children: readonly Part[];
  /** True terrain wearing/planting zones in the admitted park frame. */
  groundPockets?: readonly ParkGroundPocket[];
  groundLandscape?: ParkGroundLandscape;
  issue?: never;
}>;
const origin = { x: 0, y: 0, z: 0 };

/** @param request - Signed exact pin. A regional default is only a suggested
 * circulation pattern. The same two plans can be authored in either locale.
 * Different station counts, orbit radii and ticket frontage are physical
 * choices, not arbitrary palette changes. Stock validates dimensional limits. */
function programme(request: ResolveRequest) {
  const v = request.params ?? {};
  if (Object.keys(v).some((k) => !["layout","radius","cabins","mirror","length","carousel","landscape","picnic","gardenLoop","familyPlay","grounds","bumperCars","siteGreens"].includes(k))) return;
  const grounds = v.grounds ?? "compact";
  if (grounds !== "compact" && grounds !== "district") return;
  const district = grounds === "district";
  if ((v.bumperCars !== undefined && typeof v.bumperCars !== "boolean") ||
      (v.siteGreens !== undefined && typeof v.siteGreens !== "boolean") ||
      (!district && (v.bumperCars === true || v.siteGreens === true))) return;
  // These opt-ins belong to the original tight programme. The district
  // owns its own continuous routes, food terrace and play area; reject a
  // contradictory explicit lease rather than silently dropping a request.
  if (district && (v.carousel === false || v.familyPlay === false ||
      v.landscape === true || v.gardenLoop === true || v.picnic === true)) return;
  const second = district || v.carousel === true;
  const layout = v.layout ?? (request.context?.region === "russia" ? "garden" : "pier");
  if (layout !== "pier" && layout !== "garden") return;
  const pier = layout === "pier";
  const pick = (key: string) => dice(request.seed, "amusement:" + key);
  const cabins = v.cabins ?? (pier ? 16 : 12 + Math.floor(pick("capacity") * 3));
  const radius = v.radius ?? (pier ? 18 : 14) + Math.floor(24 * pick("orbit")) / 10;
  const length = v.length ?? (pier ? 7.8 : 5.8) + Math.floor(11 * pick("ticket")) / 10;
  const mirror = v.mirror ?? pick("side") < 0.5;
  if ((v.familyPlay !== undefined && typeof v.familyPlay !== "boolean") ||
      (v.gardenLoop !== undefined && typeof v.gardenLoop !== "boolean") ||
      (v.picnic !== undefined && typeof v.picnic !== "boolean") ||
      (v.landscape !== undefined && typeof v.landscape !== "boolean") ||
      (v.carousel !== undefined && typeof v.carousel !== "boolean") ||
      typeof mirror !== "boolean" || typeof length !== "number" ||
      typeof radius !== "number" || typeof cabins !== "number") return;
  const finish = {
    stone: 0xc4b9a0, polish: pier ? 0.54 : 0.34, wear: pier ? 0.08 : 0.17,
    deck: pier ? 0.48 : 0.41, glass: 0x7f9eac, trim: 0x414c57,
  };
  return {
    pier, district, params: { layout, radius, cabins, length, mirror,
      ...(district && { grounds }), ...(second && { carousel: true }),
      ...(v.bumperCars===true && { bumperCars:true }),
      ...(v.siteGreens===true && { siteGreens:true }),
      ...(v.landscape === true && { landscape: true }), ...(v.picnic === true && { picnic: true }),
      ...(v.gardenLoop === true && { gardenLoop: true }), ...(v.familyPlay === true && { familyPlay: true }) },
    // The garden favours small parties in saloons and a fluted raised
    // lantern. A passing frontage favours a dense ring of short-stride
    // mounts below a broad low marquee. Pin each geometric control rather
    // than mixing an unrelated random Models example into this programme.
    pavilion: !second ? undefined : {
      radius: ((pier ? 515 : 440) + 5 * Math.floor(pick("apron") * 5)) / 100,
      stations: pier ? 10 : 7 + Math.floor(2 * pick("round")),
      coaches: pier ? 1 : 2 + Math.floor(2 * pick("benches")),
      deck: pier ? 0.38 : 0.34, steps: 3, aisle: pier ? 1.92 : 1.6,
      setback: pier ? 0.97 : 0.81, jumpers: true, stroke: pier ? 0.21 : 0.28,
      flying: !pier, skirts: !pier, headroom: pier ? 3.27 : 2.98,
      bays: pier ? 16 : 12, rise: pier ? 1.02 : 1.61, overhang: pier ? 0.41 : 0.31,
      lantern: !pier, medallions: true, lamps: true, light: 0xffdb99, emission: 0.75,
      stone: finish.stone, wear: finish.wear, polish: finish.polish,
      metal: 0xf4e2c8, timber: 0x895132, trim: 0xba8841,
      pad: 0x432b29, paint: pier ? 0x285878 : 0x933531,
    },
    wheel: {
      ...finish, cabins, radius, spread: pier ? 0.68 : 0.61, gauge: pier ? 1.97 : 1.7,
      web: pier ? 1.02 : 0.71, tube: 0.102, tie: true, laced: pier || cabins > 12,
      width: pier ? 2.26 : 2.08, height: 2.16, drop: 0.51, sill: pier ? 0.45 : 0.54,
      mullions: pier ? 10 : 8, seatBack: true, metal: 0xe5e8e1, pad: 0x384c5a, paint: pier ? 0x285878 : 0x933531,
    },
    entry: {
      ...finish, lane: pier ? 1.23 : 1.19, switchback: pier, mirror, length, steps: pier ? 4 : 3, tread: 0.35,
      rail: 1.05, bays: pier ? 7 : 5, lower: true, booth: true, depth: pier ? 2.17 : 1.73, hatch: 0.96,
      canopy: pier, siding: pier ? "metal" : "timber", timber: 0x945736, metal: 0x344e54,
      paint: pier ? 0x2b6087 : 0xc88639,
    },
    width: pier ? 45 + 2 * Math.floor(3 * pick("forecourt")) : 6.5,
    depth: pier ? 5.25 : 17 + Math.floor(4 * pick("avenue")),
  };
}

/** @param children - Wheel, signed dock and separate public programme.
 * Only the docked pair has a narrow phase: its port registration and clear
 * swept volume were proved together. Everything else must have disjoint
 * measured ground bounds, even the outer leaves of a reserved tree. */
function envelope(children: readonly Part[]) {
  const bounds = children.map(footprint);
  for (const [i, a] of bounds.entries()) for (const [j, b] of bounds.entries()) {
    if (j <= i || (i === 0 && j === 1)) continue;
    const first = children[i], second = children[j];
    if (first && second && (tableOnPad(first, second) || tableOnPad(second, first) ||
        familyOnPad(first, second) || familyOnPad(second, first) ||
        familyJoins(first, second) || familyJoins(second, first) ||
        districtFitting(first, second) || districtFitting(second, first))) continue;
    if (a.min.x < b.max.x - 1e-4 && b.min.x < a.max.x - 1e-4 &&
        a.min.z < b.max.z - 1e-4 && b.min.z < a.max.z - 1e-4) return;
  }
  const { min, max } = boundsOf(bounds.flatMap((b) => [b.min,b.max]));
  return {
    min: { ...min, y: Math.min(...children.map((p) => p.at.y + p.asset.min.y)) },
    max: { ...max, y: Math.max(...children.map((p) => p.at.y + p.asset.max.y)) },
  };
}

/** @param request - Parent source, not itself a geometry provider.
 * @param resolve - Installed per-job resolver for every individual stock.
 * @returns All-or-nothing independent members, not one fused mega-mesh. */
async function assemble(request: ResolveRequest, resolve: Resolve): Promise<Resolved | Site> {
  const fail = (message: string, code: "unsupported" | "conflict" = "conflict"): Resolved =>
    ({ issue: { source: request.id, code, message } });
  const programmeAtPin = programme(request);
  if (!programmeAtPin || (request.providerId !== undefined && request.providerId !== producer))
    return fail("Unknown amusement court programme, control or provider.", "unsupported");
  if (programmeAtPin.params.gardenLoop && (programmeAtPin.pier || !programmeAtPin.pavilion))
    return fail("A garden loop needs a Garden layout with the second attraction.", "unsupported");
  if ((request.context?.era && request.context.era !== "modern") ||
      request.context?.landUse === "industrial" || request.context?.landUse === "service")
    return fail("A public amusement court needs modern, non-service land.");
  const { pier, district, wheel, entry, params, width, depth: nominalRun } = programmeAtPin;
  // Joining larger grounds uses the same native paving with square
  // metre joints, while the old compact court retains its stone rim.
  const verge = district ? { side: 1, skew: 0 } : {};
  const stock = (key: string, classId: string, providerId: string, values: Values, lod = request.lod) => resolve({
    id: "court:" + key + ":" + request.id, classId, providerId, params: values, lod,
    seed: 1 + Math.floor(dice(request.seed, key) * 2147483646),
    // A crown can be wider at Mid than at Near. Even a visible projection
    // needs the same measured union here: otherwise the trunk would move
    // relative to the bench when a neighbouring page changes detail.
    ...(((request.reserveLods && !district) ||
      (classId === "tree" && !key.startsWith("park-"))) && { reserveLods: true }),
    ...(request.context && { context: request.context }),
    ...(request.signal && { signal: request.signal }),
    ...((classId === "bench" || classId === "street-light") && { streetside: "square" }),
  });
  const w = await stock("wheel", "observation-wheel", "public-space.observation-wheel", wheel);
  if (w.issue) return w;
  const e = await stock("admission", "ride-entry", "public-space.ride-entry", entry);
  if (e.issue) return e;
  const measured = dock(w.asset, e.asset, request.signal);
  if (!measured) return fail("Wheel, boarding gate or ticket canopy does not clear the signed loading zone.");
  const { arrival, dz } = measured;
  // Vector authoring snaps street coordinates to whole millimetres. Trim
  // only the last course: do not slide the ticket landing, widen the
  // external overlap tolerance, or leave a sub-mm crack to the footway.
  const outer = Math.round((arrival.z + nominalRun) * 1000) / 1000;
  const depth = outer - arrival.z;
  const path = await stock("walk", "public-paving", "base.public-paving", { width, depth, rise: 0.05, ...verge });
  if (path.issue) return path;
  // A pier-style frontage feeds sideways along a broad, continuous spine;
  // the garden path approaches the single lane axially between planted edges.
  const z = arrival.z + depth / 2;
  if (Math.abs(path.asset.min.z + z - arrival.z) > 1e-4 ||
      Math.abs(path.asset.max.y - 0.05) > 1e-4 || Math.abs(arrival.x) + entry.lane / 2 > width / 2)
    return fail("The native walk misses the admission threshold.");
  const parts: Part[] = [
    { key: "wheel", asset: measured.wheel, at: origin, yaw: 0 },
    { key: "admission", asset: measured.entry, at: { ...origin, z: dz }, yaw: 0 },
    { key: "walk", asset: path.asset, at: { ...origin, z }, yaw: 0 },
  ];
  for (const side of [-1,1]) {
    const seat = await stock("seat" + side, "bench", "streetscape.waiting-seats",
      { places: pier ? 4 : 3, gap: 0, armStep: 0, armEnds: true });
    if (seat.issue) return seat;
    const lamp = await stock("light" + side, "street-light", "streetscape.street-light", {});
    if (lamp.issue) return lamp;
    const yaw = pier ? 0 : -side * Math.PI / 2;
    parts.push({
      key: "seat" + side, asset: seat.asset, yaw, at: {
        x: side * (pier ? 8.6 : width / 2 + 0.68), y: -seat.asset.min.y,
        z: pier ? arrival.z - 0.7 : arrival.z + 4.5,
      },
    }, {
      key: "light" + side, asset: lamp.asset, yaw, at: {
        x: side * (pier ? width * 0.4 : width / 2 + 0.72), y: -lamp.asset.min.y,
        z: pier ? arrival.z - 0.74 : arrival.z + nominalRun - 1.3,
      },
    });
    if (!pier) {
      const tree = await stock("shade" + side, "tree", "nature.branching-tree",
        courtTrees(side > 0, 2.6, true)[0]?.params ?? {});
      if (tree.issue) return tree;
      // The leaf sweep isn't symmetric about the trunk. Keep the wider
      // existing verge when adequate; otherwise move only this tree far
      // enough for the inward branch tip and a narrow pruning margin.
      const inward = side > 0 ? -tree.asset.min.x : tree.asset.max.x;
      const setback = Math.max(3.9, inward + 0.18);
      parts.push({ key: "shade" + side, asset: tree.asset, yaw: 0, at: {
        x: side * (width / 2 + setback), y: 0, z: arrival.z + nominalRun * (side > 0 ? 0.57 : 0.66),
      } });
    }
  }
  if (programmeAtPin.pavilion) {
    const ride = await stock("carousel", "carousel", "public-space.carousel", programmeAtPin.pavilion);
    if (ride.issue) return ride;
    const surveyed = carouselThreshold(ride.asset, request.signal);
    if (!surveyed) return fail("Missing or obstructed carousel threshold.");
    const { asset, reach } = surveyed;
    const side = params.mirror ? 1 : -1;
    // Grow the public way away from the kiosk. The linear layout adds
    // one whole frontage bay, wide enough to leave the crown outside the
    // wheel's projection. In a garden, turn into a separate branch between
    // the ticket stair and the first bench, stopping at the actual tread.
    const wing = Math.max(asset.max.x, -asset.min.x);
    const projection = side > 0 ? measured.wheel.max.x : -measured.wheel.min.x;
    const run = pier ? Math.ceil((wing + Math.max(0, projection - width / 2) + 0.72) * 200) / 100 : 9;
    const span = pier ? depth : 2.4;
    const junction = pier ? z : arrival.z + 1.55;
    const mid = side * (width + run) / 2;
    const branch = await stock("branch", "public-paving", "base.public-paving", { width: run, depth: span, rise: 0.05, ...verge });
    if (branch.issue) return branch;
    const edge = branch.asset;
    const near = side > 0 ? edge.min.x : edge.max.x;
    const far = side > 0 ? edge.max.x : edge.min.x;
    const seam = side > 0 ? path.asset.max.x : path.asset.min.x;
    if (Math.abs(mid + near - seam) > 1e-4 || Math.abs(edge.max.y - path.asset.max.y) > 1e-4 ||
        Math.abs(mid + far - side * (width / 2 + run)) > 1e-4 ||
        Math.abs(edge.min.z + span / 2) > 1e-4 || Math.abs(edge.max.z - span / 2) > 1e-4 ||
        junction + edge.min.z < arrival.z - 1e-4 || junction + edge.max.z > outer + 1e-4)
      return fail("The second public approach does not meet the original paving.");
    parts.push({ key: "branch", asset: edge, at: { x: mid, z: junction, y: 0 }, yaw: 0 }, {
      key: "carousel", asset, yaw: pier ? 0 : -side * Math.PI / 2,
      at: pier ? { x: mid, y: 0, z: arrival.z - reach }
        : { x: side * (width / 2 + run + reach), y: 0, z: junction },
    });
  }
  if (params.landscape) {
    // The approach side opposite the optional carousel keeps a coherent
    // new programme separate from both boarding thresholds.
    const main = parts.find(p => p.key === "walk");
    if (!main) return fail("Missing signed public approach.");
    const additions = await landscape(request, pier, params.mirror ? -1 : 1, main, parts, stock);
    if (!additions) return fail("Public seating and planting do not fit the surveyed approach.");
    parts.push(...additions);
  }
  if (params.picnic) {
    const main = parts.find(p => p.key === "walk");
    if (!main) return fail("Missing signed public approach.");
    const tables = await picnicCourt(request, pier, params.mirror ? -1 : 1, main, parts, stock);
    if (!tables) return fail("The picnic terrace cannot keep a clear paved connection and seating space.");
    parts.push(...tables);
  }
  if (params.gardenLoop) {
    const main = parts.find(p => p.key === "walk"), branch = parts.find(p => p.key === "branch");
    if (!main || !branch) return fail("A garden loop needs both signed public approaches.");
    const loop = await gardenLoop(request, main, branch, parts, stock);
    if (!loop) return fail("The garden loop cannot reconnect to both paths without crossing existing stock.");
    parts.push(...loop);
  }
  if (!district && params.familyPlay) {
    const main = parts.find(p => p.key === "walk");
    if (!main) return fail("Missing signed public approach.");
    const play = await familyPlayCourt(request, pier, params.mirror ? -1 : 1, main, parts, stock);
    if (!play) return fail("The family play court cannot keep a clear approach away from the ticket queue.");
    parts.push(...play);
  }
  let groundPockets:readonly ParkGroundPocket[]=[];
  let groundLandscape:ParkGroundLandscape|undefined;
  if (district) {
    const main=parts.find(p=>p.key==="walk");
    const result=main && await districtGrounds(request,pier,main,parts,stock);
    if (!result) return fail("The larger park cannot fit its public paths, family court, cafe terrace or commissioned extra grounds.");
    parts.push(...result.parts);
    groundPockets=result.groundPockets;
    groundLandscape=result.groundLandscape;
  }
  const size = envelope(parts);
  if (!size) return fail("Public walk, foliage or furniture intrudes into another use.");
  if(groundPockets.length) {
    const cover=boundsOf([size.min,size.max,...groundPockets.flatMap(p=>p.points)]);
    size.min={...size.min,...cover.min};
    size.max={...size.max,...cover.max};
  }
  return { asset: {
    classId: amusementCourt, providerId: producer, params, ...size, anchor: origin, frontYaw: 0,
  }, children: parts, ...(groundPockets.length&&{groundPockets}),
    ...(groundLandscape && {groundLandscape}) };
}

/** @param r - A required vector pin. @param resolve - Ordinary stock host.
 * The aggregate has neither independent meshes nor a fallback provider. */
export async function resolveSite(r: ResolveRequest, resolve: Resolve): Promise<Resolved | Site> {
  if (r.classId !== amusementCourt) return resolve(r);
  try {
    return await assemble(r, resolve);
  } catch (e) {
    return { issue: { code: r.signal?.aborted ? "cancelled" : "failed",
      message: e instanceof Error ? e.message : "Amusement survey failed.", source: r.id } };
  }
}

/** @param parts - Entire accepted family. @param r - Authored occurrence.
 * @param at - World anchor. @param yaw - Court heading. @param source -
 * Editorial source shared by all children, even beyond the owner's page. */
export function placeCourt(parts: readonly Part[], r: ResolveRequest, at: XYZ, yaw: number, source: string): Instance[] {
  return parts.map(({ key, asset, at: local, yaw: turn }) => ({
    id: "court:" + key + ":" + r.id, source, classId: asset.classId, providerId: asset.providerId,
    at: { ...offset(at,yaw,local.x,local.z), y: at.y + local.y }, yaw: yaw + turn, meshes: asset.meshes,
    params: asset.params, ...(asset.contact && { contact: asset.contact }), ...(r.context && { context: r.context }),
  }));
}
