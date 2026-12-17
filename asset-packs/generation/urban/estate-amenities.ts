import type { Context, PageInput, Surface } from "../contracts";
import { dice, owner } from "../core";
import { estateApronRing, type ApronBox, type ApronCuts } from "./estate-apron";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";

export const estateAmenity = ":reserved-court:amenity:";
const uses = ["industrial", "service"] as const;
const separation = 0.16;
const apronRise = 0.23;
type Side = -1 | 1;

function separates(a: ApronBox, b: ApronBox, margin = separation) {
  return Math.abs(a.x - b.x) >= (a.width + b.width) / 2 + margin - 1e-6 ||
    Math.abs(a.z - b.z) >= (a.depth + b.depth) / 2 + margin - 1e-6;
}

/** @param pad - Existing certified support; corner grass isn't supporting deck.
 * @param cuts - Physically removed corners, in this pad's local order.
 * @param child - Real native reservation or a clear turning bay.
 * @returns Whether every corner of the reservation bears on the convex floor. */
function bears(pad: ApronBox, cuts: ApronCuts, child: ApronBox) {
  const ring = estateApronRing(pad.width, pad.depth, cuts);
  return [-1, 1].every(i => [-1, 1].every(j =>
    ring.every(([a, b], k) => {
      const next = ring[(k + 1) % ring.length];
      if (!next) return false;
      const dx = next[0] - a, dz = next[1] - b;
      const x = child.x - pad.x + i * child.width / 2, z = child.z - pad.z + j * child.depth / 2;
      return dz * (x - a) - dx * (z - b) >= 0.04 * Math.hypot(dx, dz);
    })));
}

/** @param pad - The previously admitted play deck.
 * @param cuts - Existing deck silhouette; the fittings cannot widen it.
 * @param hand - Side away from the estate foot spine.
 * @param first - Stable choice between the two play-end recesses.
 * @param occupied - Actual swing/climb boxes, including the prior full sweep.
 * @returns A two-seat guardian pocket, associated basket and 1.5 m turn,
 * only when this group can be reached from the unmodified 2.2 m mouth. */
export function estateWatchLayout(
  pad: ApronBox, cuts: ApronCuts, hand: Side, first: Side, occupied: readonly ApronBox[],
) {
  if (!occupied.length) return;
  const entry = { x: pad.x - hand * (pad.width / 2 - .90), z: pad.z, width: 1.80, depth: 2.20 };
  for (const end of [first, -first]) {
    for (const lane of [.28, .33, .24, .37]) for (const run of [.32, .29, .35]) {
      const seat = { x: pad.x - hand * lane * pad.width, z: pad.z + end * run * pad.depth,
        width: 1.34, depth: .76 };
      const turn = { ...seat, z: seat.z - end * (seat.depth / 2 + .75 + .08), width: 1.50, depth: 1.50 };
      // Walk-to-walk must overlap by a useful dimension; a line or a
      // corner touch is not a connected arrival.
      const joint = (a: number, sa: number, b: number, sb: number) =>
        Math.min(a + sa / 2, b + sb / 2) - Math.max(a - sa / 2, b - sb / 2);
      if (joint(turn.x, turn.width, entry.x, entry.width) < 1.25 ||
          joint(turn.z, turn.depth, entry.z, entry.depth) < .65 ||
          !separates(seat, entry) || ![seat, turn].every(b => bears(pad, cuts, b) &&
            occupied.every(p => separates(b, p)))) continue;
      const baskets: ApronBox[] = [
        { x: seat.x + hand * 1.22, z: seat.z + end * .09, width: .68, depth: .68 },
        // The other play-end shoulder is the secondary maintenance socket.
        // It never borrows the clear route if two objects can't share one nook.
        { x: pad.x - hand * pad.width * .25, z: pad.z - end * pad.depth * .30, width: .68, depth: .68 },
      ];
      for (const basket of baskets)
        if (bears(pad, cuts, basket) && [entry, seat, turn, ...occupied].every(p => separates(basket, p)))
          return { seat, basket, turn, yaw: end < 0 ? 0 : Math.PI };
    }
  }
  return undefined;
}

/** @param spine - The retained straight household walk in its signed lot frame.
 * @param bike - Bounds of the bike pad to orient the separate social side.
 * @param width - Available furnished width, not a global seed coordinate.
 * @returns A full side terrace and furniture boxes; never a motor way. */
function estateTableLayout(spine: ApronBox, bike: ApronBox, width: number) {
  const side = bike.x > spine.x ? -1 : 1;
  const pad = { x: spine.x + side * (spine.width + width) / 2, z: bike.z, width, depth: 3.90 };
  const table = { x: pad.x + side * (width / 2 - 1.42), z: pad.z, width: 2.58, depth: 2.58 };
  const basket = { x: pad.x - side * (width / 2 - .65), z: pad.z + 1.59, width: .62, depth: .62 };
  const entry = { x: pad.x - side * (width / 2 - .98), z: pad.z, width: 1.96, depth: 2.20 };
  // The table box includes the full 2.40 m canopy diameter, even on a
  // shoulder that only uses the open winter table.
  if (![table, basket, entry].every(b => Math.abs(b.x - pad.x) + b.width / 2 <= pad.width / 2 + 1e-6 &&
        Math.abs(b.z - pad.z) + b.depth / 2 <= pad.depth / 2 + 1e-6) ||
      !separates(table, entry) || !separates(basket, entry) || !separates(basket, table)) return;
  return { pad, table, basket, entry, side };
}

function permitted(c: Context, lot: Parcel) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.landUse === undefined || c.landUse === "residential" || c.landUse === "mixed") &&
    (c.urbanDetail ?? 1) >= .74 && (c.density ?? lot.density) >= .63 && (c.industry ?? 0) < .45;
}

/** @param lot - The existing owner of the completely certified estate court.
 * @param input - True local land uses/protection and world seed.
 * @param surface - Actual ground, retaining and water queries.
 * @param slots - Inherited housing, approaches and deployed court programme.
 * @returns One optional bundle to resolve atomically *after* the base
 * court. Even its new terrace cannot evict old structures, shrubs or drives. */
export function estateAmenities(lot: Parcel, input: PageInput, surface: Surface, slots: readonly Slot[]) {
  if (!permitted(lot.context, lot)) return;
  const source = (name: string) => slots.find(s => s.id === lot.id + name);
  const walk = source(":panel-court:walk");
  if (!walk || walk.options[0]?.params?.rise !== apronRise) return;
  const home = owner(lot.at), base = surface.groundAt(walk.at);
  if (!Number.isFinite(base)) return;
  const frame = (s: Slot): ApronBox => ({ ...relative(lot.at, lot.yaw, s.at), width: s.width, depth: s.depth });
  const world = (b: ApronBox) => offset(lot.at, lot.yaw, b.x, b.z);
  const spine = frame(walk);
  const pick = (name: string) => dice(input.map.seed, lot.id + estateAmenity + name);
  const clearSite = (b: ApronBox) => {
    if (Math.abs(b.x) + b.width / 2 > lot.width / 2 - .22 ||
        Math.abs(b.z) + b.depth / 2 > lot.depth / 2 - .22) return false;
    const polygon = corners(world(b), lot.yaw, b.width, b.depth);
    if (input.landUseOverlap?.(polygon, uses) || input.protectedLand?.(polygon) ||
        polygon.some(p => { const page = owner(p); return page.x !== home.x || page.z !== home.z; })) return false;
    const nx = Math.ceil(b.width / .9), nz = Math.ceil(b.depth / .9);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const p = offset(lot.at, lot.yaw, b.x + b.width * (i / nx - .5), b.z + b.depth * (j / nz - .5));
      if (!permitted(input.contextAt(p), lot) || surface.waterAt(p) !== undefined ||
          surface.wetDistance(p) < 2 || Math.abs(surface.groundAt(p) - base) > 1e-3 ||
          Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 1e-3 ||
          Math.abs(surface.urbanReliefAt?.(p) ?? 0) > 1e-4) return false;
    }
    return true;
  };
  const offer = (name: string, b: ApronBox, kind: Kind, step = 0, turn = 0): Slot => ({
    id: lot.id + estateAmenity + name, at: world(b), width: b.width, depth: b.depth,
    options: [kind], step, turn, tightCrop: true,
  });
  const bin = (hood: boolean): Kind => ({ classId: "litter-bin", providerId: "streetscape.litter-bin",
    params: { units: 1, radius: .20, height: .72, hood, overhang: 1.08, wallStock: "metal" } });
  const play = source(":reserved-court:play-course");
  if (play) {
    const pad = frame(play), { sw, nw, ne, se } = play.options[0]?.params ?? {};
    const occupied = slots.filter(s => s.id === lot.id + ":reserved-court:swing" ||
      s.id === lot.id + ":reserved-court:climb").map(frame);
    if (typeof sw !== "number" || typeof nw !== "number" ||
        typeof ne !== "number" || typeof se !== "number") return;
    const watch = estateWatchLayout(pad, [sw, nw, ne, se], pad.x > spine.x ? 1 : -1,
      pick("guardian end") < .5 ? 1 : -1, occupied);
    if (!watch || ![watch.seat, watch.basket, watch.turn].every(clearSite)) return;
    const bench = { classId: "bench", providerId: "streetscape.waiting-seats", params: {
      places: 2, width: .50, gap: 0, depth: .43, rake: 8, shell: "wood", armStep: 0,
      armEnds: false, back: .34,
    } } satisfies Kind;
    return [
      offer("guardian-seat", watch.seat, bench, apronRise, watch.yaw),
      offer("guardian-basket", watch.basket, bin(false), apronRise),
    ];
  }
  const bicycle = source(":reserved-court:bike-course");
  if (!bicycle || !source(":reserved-court:cycle-rack")) return;
  const bike = frame(bicycle);
  const terrain = slots.filter(s => s !== walk).map(frame);
  const widths = lot.width >= 37 && pick("social size") > .44 ? [5.20, 4.90] : [4.90];
  for (const width of widths) {
    const park = estateTableLayout(spine, bike, width);
    if (!park || !clearSite(park.pad) || !terrain.every(p => separates(park.pad, p, .14)) ||
        !separates(park.pad, spine, 0)) continue;
    const context = input.contextAt(world(park.table));
    const shade = (context.winter ?? 0) < .50 && (context.snow ?? 0) < .24;
    const table = { classId: "park-table", providerId: "streetscape.park-table",
      params: { seats: width >= 5.2 ? 4 : 3, radius: .49, seatGap: .36, back: true,
        shade, spread: 1.20, height: 2.13, paint: pick("canvas") < .52 ? 0x52766b : 0xa27b52 } } satisfies Kind;
    const seat = offer("chat-table", park.table, table, apronRise, park.side * Math.PI / 2);
    return [
      offer("chat-terrace", park.pad, { classId: "public-paving",
        params: { width: park.pad.width, depth: park.pad.depth, rise: apronRise } }),
      // A supplied shade that exceeds the native envelope can fall back
      // to exactly the same seats unroofed; no slot or approach is shifted.
      shade ? { ...seat, options: [table, { ...table, params: { ...table.params, shade: false } }] } : seat,
      offer("chat-basket", park.basket, bin(true), apronRise),
    ];
  }
  return undefined;
}
