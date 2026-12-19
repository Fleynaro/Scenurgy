import type { Context, PageInput, Surface, XZ } from "../contracts";
import { dice, owner } from "../core";
import { panelDoors, regionalOffer, regionalSkyline } from "../resolver/regional";
import { estateApronCuts, estateApronLayout, type ApronBox, type ApronUse } from "./estate-apron";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { QuarterRequest } from "./panel-corner";
import { clearWalk, type Kind, type Slot } from "./pockets";
import { allocate } from "./projection";
import type { RoadPiece } from "./types";

export const screenedCourt = ":screened-court:";
const envelope = { width: 22.6, depth: 13.4 } as const;
const foundationMargin = .19;
const service = ["service", "industrial"] as const;
type Hand = -1 | 1;

/** @param c - Effective context at each sampled metre of the lease.
 * @param lot - The parent's measured district/local housing demand.
 * @returns Whether this is ordinary modern residential ground, not a way
 * of filling a green or explicit service parcel with optional housing. */
function accepts(c: Context, lot: Parcel) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.landUse === undefined || c.landUse === "mixed" || c.landUse === "residential") &&
    (c.density ?? lot.density) >= .64 && (c.centrality ?? lot.centerScore) < .64 &&
    (c.industry ?? 0) < .40 && (c.urbanDetail ?? 1) >= .72;
}

/** @param a - First occupied or protected rectangle in signed lot metres.
 * @param b - Second rectangle. @param gap - Required clear edge margin.
 * @returns True if rectangles are positively separated on at least one axis. */
function apart(a: ApronBox, b: ApronBox, gap: number) {
  return Math.abs(a.x - b.x) >= (a.width + b.width) / 2 + gap - 1e-6 ||
    Math.abs(a.z - b.z) >= (a.depth + b.depth) / 2 + gap - 1e-6;
}

/** @param road - Retained at-grade span that admitted the parent frontage.
 * @param mouth - Actual off-centre arrival at its outer edge, in world metres.
 * @param input - Same signed street context used for the native road recipe.
 * @returns A real walk on the receiving bank, not a lane or the opposite bank.
 * The mouth centre must be on the retained span; one walking-width of
 * longitudinal run must remain on at least one side. The short approach
 * near a joined corner can turn away from that trim immediately; do not
 * invent a second route through the hub. */
function receivesResidentWalk(road: RoadPiece, mouth: XZ, input: PageInput) {
  const link = road.route.links[0];
  if (!link || road.route.turnHeads?.length) return false;
  const start = road.route.nodes[link.from], end = road.route.nodes[link.to];
  if (!start || !end) return false;
  const q = relative(road.at, road.yaw, mouth);
  const travel = [q.z - start.z, end.z - q.z] as const;
  if (Math.abs(Math.abs(q.x) - link.width / 2) > 1e-4 ||
      Math.min(...travel) <= 1e-4 || Math.max(...travel) < clearWalk) return false;
  const ownerContext = (input.streetContextAt ?? input.contextAt)(road.at);
  const section = allocate(link, ownerContext);
  // kerbReach certifies land only. A 40 cm apron extension is not a
  // sidewalk, and an explicit opposite-bank walk cannot receive this door.
  return (q.x < 0 ? section.walkLeft : section.walkRight) >= 1.4 - 1e-5;
}

/** @param lot - Untouched privately zoned frontage with one surveyed walk.
 * @param input - Signed land, local policies, and reproducible world seed.
 * @param surface - Actual native land; unsupported slopes/refusals stay original.
 * @param rise - Bearing of the retained sidewalk.
 * @param request - The same stock dimensions used for horizon and native page.
 * @returns Two facing crosswise bars, offset to open a side entrance. Its
 * accessible transverse walk meets every real stair and two separate inner
 * destinations. This is a pedestrian address; no motor space is fabricated
 * merely because a frontage is wide enough to fit a car on screen. */
export function screenedPanelCourt(
  lot: Parcel, input: PageInput, surface: Surface, rise: number, request: QuarterRequest,
): Slot[] | undefined {
  const road = lot.panelPairFront;
  if (!road || lot.driveFront || lot.roadWidth > 13.6 ||
      lot.court || lot.ribbon || lot.village || lot.green || lot.exposed || lot.isolatedWalk ||
      lot.courtLink || lot.recreation || lot.returns.length || lot.bench ||
      lot.terraceCourt || lot.width < 30.5 || lot.depth < 33 || Math.abs(rise - .23) > 1e-6 ||
      !accepts(lot.context, lot)) return;
  const key = lot.id + screenedCourt;
  const draw = (role: string) => dice(input.map.seed, key + role);
  const half = lot.depth / 2, edge = lot.width / 2;
  const front = half + lot.verge + lot.kerbReach;
  const origin = owner(lot.at);
  const at = (x: number, z: number) => offset(lot.at, lot.yaw, x, z);
  const level = surface.groundAt(lot.at);
  if (!Number.isFinite(level) || !lot.kerbReach) return;

  /** @param box - Entire practical use envelope, not its visible centre.
   * @param frontage - Existing frontage width, only for the public footway.
   * @returns True when the whole box is dry and flat, with an owned pivot.
   * Signed retention is checked at metre-scale spacing as well as corners. */
  function admit(box: ApronBox, frontage = false) {
    if (Math.min(box.width, box.depth) < .65 ||
        Math.abs(box.x) + box.width / 2 > (frontage ? lot.pavingWidth / 2 : edge - .19) + 1e-6 ||
        box.z - box.depth / 2 < -half + .18 || box.z + box.depth / 2 > front + 1e-6) return false;
    const ring = corners(at(box.x, box.z), lot.yaw, box.width, box.depth);
    // New private pivots stay with the parcel owner, including the two
    // routes' meeting point. The inherited public apron keeps its own
    // normal receiving pivot. A full roof or shoulder may visually
    // straddle the mathematical page edge; the adjoining page already
    // streams that owner. Do not haircut a bearing at the seam.
    const pivot = owner(at(box.x, box.z));
    if ((!frontage && (pivot.x !== origin.x || pivot.z !== origin.z)) ||
        input.protectedLand?.(ring) || input.landUseOverlap?.(ring, service)) return false;
    const nx = Math.ceil(box.width / 1.75), nz = Math.ceil(box.depth / 1.75);
    for (let x = 0; x <= nx; x++) for (let z = 0; z <= nz; z++) {
      const p = at(box.x + (x / nx - .5) * box.width, box.z + (z / nz - .5) * box.depth);
      if (!accepts(input.contextAt(p), lot) || surface.waterAt(p) !== undefined ||
          surface.wetDistance(p) < 2 || Math.abs(surface.groundAt(p) - level) > 1e-3 ||
          Math.abs(surface.urbanReliefAt?.(p) ?? 0) > 1e-4 ||
          Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 1e-3) return false;
    }
    return true;
  }
  const seatSet = { shell: "wood", places: 3, gap: 0, armEnds: true };
  const first: Hand = draw("arrival") < .5 ? -1 : 1;
  for (const hand of [first, first === 1 ? -1 : 1] as const) {
    const parts: Slot[] = [];
    const crossingWidth = 2.02;
    const spineWidth = 2.18;
    const stemX = hand * (edge - spineWidth / 2 - .46);
    if (!receivesResidentWalk(road, at(stemX, front), input)) continue;
    const crossEnd = Math.abs(stemX) - spineWidth / 2;
    const outerSetback = edge - envelope.width / 2 - .45;
    const lengthShift = Math.min(1.25, Math.max(0, lot.depth - 35) * .35);
    const frontX = -hand * outerSetback;
    const rearX = -hand * Math.max(.22, outerSetback - 2.1 - draw("rear-offset") * 1.15);
    // Move the foot crosspiece away from the destination that needs
    // depth, rather than borrowing a private stair width. A broad estate
    // can shift this choice more freely; both banks reserve their thresholds.
    const playSide: Hand = draw("play-bank") > .53 ? 1 : -1;
    const midZ = -playSide * .32 + (draw("crossing-shift") - .5) * (.18 + lengthShift);
    const streetStart = front - clearWalk;
    const spurs: { side: Hand; x: number; width: number; z: number }[] = [];
    const bases: { side: Hand; box: ApronBox }[] = [];
    const place = (tag: string, box: ApronBox, kind: Kind, step = 0, turn = 0): Slot => ({
      id: key + tag, at: at(box.x, box.z), width: box.width, depth: box.depth, step, turn, options: [kind],
    });
    const box = (x0: number, x1: number, z0: number, z1: number): ApronBox => ({
      x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0,
    });
    const paving = (tag: string, rect: ApronBox, spur = false) => {
      if (!admit(rect, tag === "street")) return false;
      const result = place(tag, rect, { classId: "public-paving", params: {
        rise, width: rect.width, depth: rect.depth, skew: 0, side: 1,
      } });
      parts.push(spur ? { ...result, entrySpur: true } : result);
      return true;
    };
    let good = true;
    const rearLift = (lot.context.density ?? lot.density) >= .72 && draw("renewal") < .32;
    for (const side of [-1, 1] as const) {
      const x = side < 0 ? rearX : frontX;
      const z = side * (half - envelope.depth / 2 - .45 - (side < 0 ? lengthShift : 0));
      const rect = { x, z, ...envelope };
      if (!admit(rect) || hand * x + rect.width / 2 >= crossEnd - .2) { good = false; break; }
      const lift = side < 0 && rearLift;
      const pitch = lift ? 3.2 : 3.25, core = lift ? 3.05 : 2.85, body = lift ? 10 : 9.4;
      const choice = { ...regionalOffer(lift ? "lift-slab" : "walk-up"), params: {
        sections: 2, bays: 1, bayWidth: pitch, coreWidth: core, depth: body,
        floors: lift ? 8 + Number(draw("rear-height") > .55) : 4 + Number(draw("height" + side) < .68),
        ...(lift ? { annexDepth: 0, stagger: 0, coreStep: -.28, plinth: .44, porchDepth: 1.24 }
          : { plinth: .4, canopyDepth: 1.24 }),
      } } satisfies Kind;
      const housing: Slot = { ...place(side < 0 ? "rear" : "screen", rect, choice, rise, side > 0 ? Math.PI : 0), horizonMass: true };
      const contract = request(housing, choice), native = regionalSkyline(contract), doors = panelDoors(contract);
      if (!native || doors?.length !== 2 || Math.abs(Number(native.width) - 2 * (pitch * 2 + core)) > 1e-5) {
        good = false; break;
      }
      const bearing = { x, z, width: Number(native.width) + .42, depth: body + 2 * foundationMargin };
      if (!paving("foundation" + side, bearing)) { good = false; break; }
      parts.push(housing);
      const limit = midZ + side * crossingWidth / 2;
      const foot = z - side * bearing.depth / 2;
      const toe = Math.min(...doors.map(d => side * z - d.approach[1] + .55));
      if (toe < side * limit + .18 || side * (foot - limit) < 1.1) { good = false; break; }
      bases.push({ side, box: bearing });
      for (const door of doors) spurs.push({ side, x: x - side * door.approach[0],
        width: Math.max(1.78, Math.min(2.2, door.stairWidth)), z: foot });
    }
    if (!good) continue;
    const backEdge = Math.min(...spurs.map(s => hand * s.x - s.width / 2)) - .25;
    const span = (a: number, b: number, lo: number, hi: number) => box(Math.min(a * hand, b * hand), Math.max(a * hand, b * hand), lo, hi);
    if (!paving("street", box(-lot.pavingWidth / 2, lot.pavingWidth / 2, streetStart, front)) ||
        !paving("arrival", span(crossEnd, crossEnd + spineWidth, midZ - crossingWidth / 2, streetStart)) ||
        !paving("transverse", span(backEdge, crossEnd, midZ - crossingWidth / 2, midZ + crossingWidth / 2))) continue;
    if (!spurs.every((s, i) => {
      const edge = midZ + s.side * crossingWidth / 2;
      return paving("entrance" + i, box(s.x - s.width / 2, s.x + s.width / 2, Math.min(edge, s.z), Math.max(edge, s.z)), true);
    })) continue;

    /** Internal space is paid for between the two stair spurs, never by
     * consuming a throughwalk or drawing under the floor slab. The quiet
     * destination sits where parents can approach but avoid the play zone. */
    const uses: { pad: ApronBox; use: ApronUse; occupied: ApronBox; kind: Kind; side: Hand }[] = [];
    for (const side of [-1, 1] as const) {
      const bank = spurs.filter(s => s.side === side).sort((a, b) => a.x - b.x);
      const [a, b] = bank;
      const base = bases.find(x => x.side === side);
      if (!a || !b || !base) break;
      const left = a.x + a.width / 2 + .24, right = b.x - b.width / 2 - .24;
      const pathEdge = midZ + side * crossingWidth / 2;
      const max = side * base.box.z - base.box.depth / 2 - side * pathEdge - .26;
      const play = side === playSide;
      const active = play && max >= 4.7 && right - left >= 6;
      const length = Math.min(max, play ? (active ? 5.2 : 3.8) : 3.55);
      const w = Math.min(right - left, play ? (active ? 6.4 : 5.6) : 5.28);
      if (length < (play ? 3.32 : 2.7) || w < 4.7) break;
      const use: ApronUse = play ? "play" : "rest";
      const x = (left + right) / 2;
      const pad = { x, z: pathEdge + side * length / 2, width: w, depth: length };
      const occupied = active ? { x, z: pathEdge + side * (length - 1.75), width: 3.18, depth: 3.2 }
        : { x, z: pathEdge + side * (length - (play ? 1.20 : .72)), width: play ? 2.46 : 2.22, depth: play ? 2.06 : 1.18 };
      const kind: Kind = active ? { classId: "climbing-frame", params: { frame: "metal", radius: .93, height: 1.38, sides: 7, tiers: 3, alternate: true } }
        : play ? { classId: "sandpit", params: { width: 1.74, depth: 1.64, rim: .24, planks: 2, paired: false, ledge: .20 } }
        : { classId: "bench", params: seatSet };
      if (!admit(pad) || !admit(occupied) || bank.some(s => {
        const lo = Math.min(pathEdge, s.z), hi = Math.max(pathEdge, s.z);
        return !apart(pad, { x: s.x, z: (lo + hi) / 2, width: s.width, depth: hi - lo }, .21);
      })) break;
      uses.push({ pad, use, occupied, kind, side });
    }
    if (uses.length !== 2) continue;
    for (const { pad, use, occupied, kind, side } of uses) {
      const entry = { ...pad, width: crossingWidth, z: pad.z - side * (pad.depth / 2 - .65), depth: 1.3 };
      const [sw, nw, ne, se] = estateApronCuts(pad, use, hand, [entry, occupied]) ?? [0, 0, 0, 0];
      parts.push(place(use + "-paving", pad, { classId: "public-paving", params: {
        rise, width: pad.width, depth: pad.depth, layout: estateApronLayout, use, sw, nw, ne, se,
      } }), place(use + "-stock", occupied, kind, rise, side > 0 ? Math.PI : 0));
    }
    return parts;
  }
  return undefined;
}
