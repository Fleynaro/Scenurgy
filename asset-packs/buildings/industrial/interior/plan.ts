import { halfRises, type Well } from "../../apartments/interior/plan";
import type { Industrial } from "../parameters";
import type { Hall } from "../plan";

/** Repeated masonry or fire-panel section. Both faces are outside a well. */
export const wall = 0.12;
/** 250 mm tread, the short end of the common 250–320 mm industrial walking profile. */
export const going = 0.25;
/** A clear turning square for a 600 mm walker with 250 mm on either side. */
export const turn = 1.1;
/** Keep the truss chord and roof build-up out of the topmost occupied volume. */
export const soffit = 0.42;

/** A single immutable reservation in site metres, common to all floors and LODs.
 * A Well denotes clear wall-to-wall space. Only the two vertical cores cut slabs. */
export interface ServicePlan {
  /** Common +Z approach line. All walls finish at this line or behind it. */
  readonly front: number;
  /** Enclosed rooms, ordered from the stair end towards the goods lift. */
  readonly rooms: readonly Well[];
  /** Stair opening including its rear turn. Absent without an upper destination. */
  readonly stair?: Well;
  /** Goods shaft, absent for single-storey halls even when a gallery is present. */
  readonly lift?: Well;
  /** Number of stacked pairs of flights between full decks. */
  readonly pairs: number;
  /** Equal number of rises per flight, counting the final landing edge. */
  readonly rises: number;
  /** First intermediate landing of an extra stair above the top floor becomes a gallery. */
  readonly gallery: boolean;
}

/**
 * @param p - Admitted programme and room override.
 * @param available - Distance along the service frontage after reserving both cores.
 * @returns Enclosed bay count. Open storage wants a single dispatch office. A lab or
 * utility plant uses several smaller compartments. Intermediate programmes share a
 * less intensive subdivision. These preferred pitches only allocate spare wall. They
 * never reduce the clear aperture or replace a pinned room count.
 */
function roomCount(p: Industrial, available: number): number {
  if (p.serviceRooms === "open") return 0;
  if (p.serviceRooms === "single") return 1;
  if (p.serviceRooms === "paired") return 2;
  if (["warehouse", "hangar", "depot", "shipyard"].includes(p.purpose)) return 1;
  const cellular = ["laboratory", "power", "utility", "refinery"].includes(p.purpose);
  // Stop at four rooms per occupied storey to bound detailed framing and SDK records.
  return Math.min(4, Math.max(2, Math.floor(available / (cellular ? 4 : 8))));
}

/**
 * @param h - Fitted, possibly translated wing. Its rectangular core is inscribed
 * in the convex wall polygon before any thickness or ornamental projection.
 * @returns One rear block. Plan X runs from the stair towards the lift, so
 * reversing the handedness mirrors all rooms without changing their identities.
 * @throws If a future shell cannot contain a safe approach to each opening.
 */
export function servicePlan(h: Hall): ServicePlan {
  const { p } = h;
  // At least 2.60 m between vertically repeated runs leaves 2.38 m clear
  // below the next 220 mm tread. Two such intervals also fit beneath the roof
  // with 2.18 m of headroom on the gallery after subtracting its 420 mm chord.
  const pairs = Math.floor(p.storeyHeight / 2.6);
  const rises = halfRises(p.storeyHeight / pairs);
  const gallery = p.mezzanine && pairs >= 2;
  const stairs = gallery || p.floors > 1;
  const goods = p.freightLift && p.floors > 1;
  const stairRun = (rises - 1) * going + turn;
  // A 2.8 x 3 m well keeps a 2.2 m pair of leaves and both guide rails clear.
  // Each freestanding enclosure owns its own returns, even if its neighbour is absent.
  const liftWidth = 2.8;
  const liftDepth = 3;
  const stairSpan = stairs ? 2 * (p.stairWidth + wall) : 0;
  const liftSpan = goods ? liftWidth + 2 * wall : 0;
  // Leave 100 mm inside the guaranteed rectangle for inner facade detailing.
  const inset = 0.1;
  const available = h.coreWidth - 2 * inset - stairSpan - liftSpan;
  const count = roomCount(p, available);
  // Limit a room to a practical 6 m bay even when a huge loading hall is empty.
  // Separate returns allow shallow rooms beside a deep shaft without open corners.
  const pitch = count ? Math.min(6, available / count) : 0;
  const width = stairSpan + count * pitch + liftSpan;
  const side = p.stairSide === "left" ? 1 : -1;
  const start = h.x - (side * width) / 2;
  // The full side-link corridor is 2.7 m wide. Preserve another 100 mm
  // for the guard across the unused stair lane on the highest arrival.
  const rear = h.z - h.coreDepth / 2 + inset;
  const limit = h.z - 1.45;
  // A 20 mm casing rebate exceeds the shared 14 mm frame projection.
  const rebate = 0.02;
  const roomDepth = Math.min(p.serviceDepth, limit - rear - 2 * wall - rebate);
  const front =
    rear +
    Math.max(
      stairs ? stairRun + wall : 0,
      goods ? liftDepth + 2 * wall : 0,
      count ? roomDepth + 2 * wall + rebate : 0,
    );
  // At 10.88 m minimum core width the two widest cores still leave two
  // 2.40 m bays. Reject any future smaller profile before making thin piers.
  if (
    front > limit + 1e-8 ||
    available < 0 ||
    (count && (pitch < p.openingWidth + 2 * wall + 0.3 || roomDepth < 2.4))
  )
    throw new RangeError("Industrial core has no clear service frontage");

  /** @param at - Distance from the outer stair end along the service block.
   * @param span - Gross width including returns. @param depth - Clear depth.
   * @param z1 - Inner face of the front partition or first stair nosing.
   * @returns Sorted absolute aperture, independent of the direction of X. */
  function bay(at: number, span: number, depth: number, z1: number): Well {
    const x = start + side * (at + span / 2);
    const radius = span / 2 - wall;
    return { x0: x - radius, x1: x + radius, z0: z1 - depth, z1 };
  }
  const rooms = Array.from({ length: count }, (_, i) =>
    bay(stairSpan + pitch * i, pitch, roomDepth, front - wall - rebate),
  );
  return {
    front,
    rooms,
    pairs,
    rises,
    gallery,
    ...(stairs && { stair: bay(0, stairSpan, stairRun, front) }),
    ...(goods && { lift: bay(width - liftSpan, liftSpan, liftDepth, front - wall) }),
  };
}
