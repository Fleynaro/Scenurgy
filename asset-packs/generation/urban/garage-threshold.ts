import { decodeGarage, garagePlan } from "@scenurgy/russia-pack/urban/parameters";
import type { Asset, Context, Instance, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, inBounds } from "../core/geometry";
import { touches } from "../core/spatial";
import { servicedBy, type CourtGate } from "./court-access";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { streets } from "./network";
import type { Slot } from "./pockets";
import { allocate } from "./projection";
import { regionalAsphalt } from "./street-finish";
import type { RoadPiece } from "./types";
import { planUtilities } from "./utilities";
import { halfDrive } from "./yard";

const rise = .23;
const halfOpening = 1.9;
const cheeks = 1.25;
const stationGuard = halfOpening + cheeks;
const noPrivate = ["industrial", "service"] as const;
const belongs = (c: Context) => regionalAsphalt(c) && c.urbanDetail !== 0 &&
  c.landUse !== "industrial" && c.landUse !== "service" && (c.industry ?? 0) < .45 &&
  (c.urbanRelief ?? 0) === 0;

export interface GarageThreshold {
  readonly gate: CourtGate;
  readonly piece: RoadPiece;
  readonly home: string;
  readonly shed: string;
  readonly slab: string;
  readonly mouth: XZ;
  readonly toe: XZ;
  readonly yaw: number;
  readonly bankWidth: number;
  readonly drive: number;
  readonly ground: number;
}

/** Survey the narrow, existing single-bay opening. A decorative garage,
 * attached carport, historic route, neighbour owner, workshop, uneven
 * bank or guessed driveway never acquires a cut on the public street. */
export function garageThreshold(
  lot: Parcel, slots: readonly Slot[], input: PageInput, surface: Surface,
  plan: Pick<ReturnType<typeof streets>, "pieces" | "heritage">,
): GarageThreshold | undefined {
  if (lot.court || lot.bench || lot.terraceCourt || lot.village || lot.exposed ||
      !lot.kerbReach || !belongs(lot.context) || !inBounds(input.bounds, lot.at)) return;
  const home = slots.find(s => s.id === lot.id && s.options[0]?.classId === "house");
  const shed = slots.find(s => s.id === lot.id + ":garage");
  const slab = slots.find(s => s.id === lot.id + ":paving");
  const offer = shed?.options[0], floor = slab?.options[0], p = floor?.params;
  if (!home || !shed || !slab || offer?.classId !== "garage-row" ||
      offer.providerId !== "russia.garages" || offer.params?.bays !== 1 ||
      floor?.classId !== "public-paving" || p?.layout !== "garden-home" || p.rise !== rise ||
      shed.step !== rise || slab.step || shed.turn || slab.turn ||
      ![home.at, shed.at, slab.at].every(at => inBounds(input.bounds, at))) return;
  const { drive, apron, garden, depth, width } = p;
  if (typeof drive !== "number" || !drive || typeof apron !== "number" || typeof garden !== "number" ||
      typeof depth !== "number" || typeof width !== "number" || apron < 3.2 || apron > 6.8 ||
      depth !== slab.depth || width !== slab.width || !Number.isFinite(drive + apron + garden + depth + width) ||
      Math.abs(drive) + halfDrive > width / 2 - .05) return;
  const { yaw } = lot;
  const mouth = offset(slab.at, yaw, drive, depth / 2);
  const toe = offset(slab.at, yaw, drive, depth / 2 - apron - garden);
  const centre = offset(mouth, yaw, 0, lot.roadWidth / 2);
  const piece = servicedBy(plan.pieces, plan.heritage, centre, yaw, lot.roadWidth);
  if (!piece || piece.route.tram?.length || piece.route.turnHeads?.length || piece.route.priorityTable ||
      !inBounds(input.bounds, piece.at) || !inBounds(input.bounds, mouth)) return;
  const q = relative(piece.at, piece.yaw, mouth), link = piece.route.links[0]!;
  const a = piece.route.nodes[link.from]!, b = piece.route.nodes[link.to]!;
  const side = q.x < 0 ? -1 : 1;
  if (link.raisedTramRoadBands || a.supportY !== undefined || b.supportY !== undefined ||
      Math.abs(Math.abs(q.x) - link.width / 2) > .0001 ||
      Math.abs(q.z) > 27 || Math.min(q.z - a.z, b.z - q.z) < 6) return;
  const streetContext = input.streetContextAt ?? input.contextAt, c = streetContext(piece.at);
  const style = allocate(link, c);
  const bankWidth = side < 0 ? style.walkLeft : style.walkRight;
  if (!belongs(c) || style.lanes !== 2 || bankWidth < 1.4) return;
  if (planUtilities(piece, input.map.seed, streetContext)?.posts.some(p =>
      Math.abs(p.x - q.x) <= bankWidth + .3 && Math.abs(p.z - q.z) <= stationGuard + .4)) return;
  const approach = corners(offset(mouth, yaw, 0, (bankWidth - apron - garden) / 2), yaw,
    2 * stationGuard, bankWidth + apron + garden);
  const lotCut = corners(shed.at, yaw, shed.width, shed.depth);
  const ground = surface.groundAt(mouth);
  if (Math.abs(ground - 5) > .0005 || input.protectedLand?.(approach) ||
      input.landUseOverlap?.(approach, noPrivate) || input.landUseOverlap?.(lotCut, noPrivate) ||
      input.reservations.some(r => touches(r.bounds, boundsOf(approach))) ||
      [shed.at, slab.at, mouth, toe, centre, ...approach, ...lotCut].some(at =>
        !belongs(input.contextAt(at)) || surface.waterAt(at) !== undefined || surface.wetDistance(at) < 3 ||
        Math.abs(surface.groundAt(at) - ground) > .0005 || Math.abs(surface.urbanLiftAt?.(at) ?? 0) > .0005 ||
        Math.abs(surface.urbanReliefAt?.(at) ?? 0) > .0005)) return;
  return { gate: { side, road: piece.id, cut: { station: q.z - a.z, side } }, piece,
    home: home.id, shed: shed.id, slab: slab.id, mouth, toe, yaw, bankWidth, drive, ground };
}

/** Each bit needs stock that passed normal projection and lot clearance
 * (also when hidden by a crop). No issued garage/forecourt means no ramp. */
export function installedGarageThreshold(site: GarageThreshold, item: Instance): number {
  if (item.id === site.home) return item.classId === "house" &&
    item.meshes.some(m => m.indices.length > 0) ? 1 : 0;
  if (Math.abs(Math.sin((site.yaw - item.yaw) / 2)) > .0001) return 0;
  if (item.id === site.shed && item.classId === "garage-row" && item.providerId === "russia.garages" &&
      item.params?.bays === 1 && item.meshes.some(m => m.surfaces?.some(s =>
        /(?:^|:)GarageGate$/.test(s.partType ?? "") && s.indexCount > 0))) {
    try {
      const gate = garagePlan(decodeGarage(item.params)).entries[0];
      if (!gate || gate.width < 2.3 || gate.width > 2 * halfDrive) return 0;
      const p = relative(site.toe, site.yaw, offset(item.at, item.yaw, gate.x, gate.z));
      return Math.abs(p.x) < .035 && Math.abs(p.z) < .035 &&
        Math.abs(item.at.y - site.ground - rise) < .001 ? 2 : 0;
    } catch { return 0; }
  }
  if (item.id !== site.slab || item.classId !== "public-paving" || item.providerId !== "base.public-paving" ||
      item.params?.layout !== "garden-home" || item.params.drive !== site.drive ||
      typeof item.params.depth !== "number" || Math.abs(item.at.y - site.ground) > .001) return 0;
  // Near has an existing 12 mm bevel on a hard garden slab. Its original
  // tapered butt must not toggle the logical cut when the camera moves.
  const bevel = .014;
  let left = false, right = false;
  // Match both real hard apron edges to the already surveyed vehicle neck.
  // A decorative asphalt colour or a retained kerb is not a receipt.
  for (const m of item.meshes) if (/^drive\d+$/.test(m.part) && m.indices.length) {
    for (let i = 0; i < m.positions.length; i += 3) {
      if (Math.abs(m.positions[i + 2]! - item.params.depth / 2) > bevel ||
          Math.abs(m.positions[i + 1]! - rise) > bevel) continue;
      const x = m.positions[i]! - site.drive;
      left ||= x < -1.48;
      right ||= x > 1.48;
    }
  }
  return left && right ? 4 : 0;
}

/** @returns Original compulsory cuts plus compatible optional owner
 * admissions, without depending on traversal or asset resolution order. */
export function unopposedGarageThresholds(
  mandatory: readonly CourtGate["cut"][], offered: readonly GarageThreshold[],
): GarageThreshold[] {
  const used = [...mandatory], accepted: GarageThreshold[] = [];
  for (const site of [...offered].sort((a, b) => a.gate.cut.station - b.gate.cut.station ||
      a.gate.cut.side - b.gate.cut.side || (a.shed < b.shed ? -1 : a.shed > b.shed ? 1 : 0))) {
    const cut = site.gate.cut;
    if (used.some(old => old.side === cut.side && Math.abs(old.station - cut.station) <= 2 * stationGuard + .01))
      continue;
    used.push(cut);
    accepted.push(site);
  }
  return accepted;
}

/** Match the actual dropped toe and still-level outer edge on this bank,
 * not an unrelated labelled ramp somewhere else in the road packet. */
export function fittedGarageThreshold(site: GarageThreshold, road: Asset): boolean {
  const bank = site.gate.cut.side, q = relative(site.piece.at, site.piece.yaw, site.mouth);
  let toe = false, lip = false;
  for (const m of road.meshes)
    for (const s of m.surfaces ?? []) if (s.part.endsWith(".drive-ramp") && s.indexCount > 0) {
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
        const k = 3 * m.indices[i]!;
        if (Math.abs(m.positions[k + 2]! - q.z) > halfOpening + .004) continue;
        const x = m.positions[k]!, y = m.positions[k + 1]!;
        toe ||= Math.abs(x - (q.x - bank * site.bankWidth)) < .004 && Math.abs(y) < .004;
        lip ||= Math.abs(x - q.x) < .004 && Math.abs(y - .15) < .004;
      }
    }
  return toe && lip;
}
