import type { MotorStation } from "../../site/regions/junction-network";

/** Slots are measured in the parent collector's right (u), forward (v)
 * frame. The caller owns the world rotation, face order and signed origin. */
type Slab = (key: string, tint: number, u0: number, u1: number, v0: number, v1: number) => void;

/** @param section - Longitudinal and transverse widths from the measured network.
 * @param rim - Half the owned station pitch. @param half - Pedestrian lip half-width.
 * @param arms - Measured roads plus the actual approaches of any exterior doors.
 * @param panel - A non-overlapping rectangle in the collector frame.
 *
 * The central conflict box is ONCE, not one slab per axis. At the rim
 * each vehicle mouth matches two travel lanes with a split centre inlay.
 * The divider ends at the seam. Each arm has a flush marked crossing
 * outside the unmarked central conflict box. The crossing and its lip
 * occupies the same interval as both perpendicular sidewalks, not the
 * path underneath another skin. At a T the missing arm is a through verge.
 */
export function junctionPanels(
  section: MotorStation,
  rim: number,
  half: number,
  arms: number,
  panel: Slab,
) {
  const { junction, lane, axis, kerb, stripe, tints } = section;
  if (!junction) throw Error("Missing measured street junction");
  const cross = junction.transverse.lane,
    divider = stripe / 2;
  panel("junction.hub", tints.road, -lane, lane, -cross, cross);
  // Directions are +Z,+X,-Z,-X. For a +X through road its positive u
  // (right) axis is -Z; the world-to-local permutation must flip too.
  const direction = (side: number) => (axis === 0 ? (side > 0 ? 2 : 0) : side > 0 ? 1 : 3);
  const signs = [-1, 1] as const;
  for (const sign of signs) {
    for (const branch of [false, true]) {
      const turn = branch ? direction(sign) : axis === 0 ? (sign > 0 ? 1 : 3) : sign > 0 ? 0 : 2;
      const at = sign * (branch ? lane : cross),
        edge = at + sign * kerb,
        end = sign * rim;
      const width = branch ? cross : lane;
      const emit: Slab = (key, tint, a, b, c, d) => {
        const id = ["junction", turn, key].join(".");
        if (branch) panel(id, tint, c, d, a, b);
        else panel(id, tint, a, b, c, d);
      };
      if ((junction.arms & (1 << turn)) === 0) {
        // A facade can legitimately open onto the back of a T. Keep the
        // three original door cuts and centreline, not a fictitious fourth lane.
        if ((arms & (1 << turn)) !== 0) {
          for (const s of signs) {
            emit("landing." + String(s), tints.walk, 0, s * half, at, end);
            emit("kerb." + String(s), tints.kerb, s * half, s * width, at, edge);
            emit("walk." + String(s), tints.walk, s * half, s * width, edge, end);
          }
        } else {
          emit("kerb", tints.kerb, -width, width, at, edge);
          emit("walk", tints.walk, -width, width, edge, end);
        }
        continue;
      }
      // Keep a narrow unmarked buffer on both sides of the zebra. The
      // outer 8 cm are four distinct panels so every indexed lane cut
      // meets the corresponding neighbour edge even after LOD changes.
      const lip = end - sign * 0.08;
      emit("threshold", tints.road, -width, width, at, edge);
      const intervals = 2 * Math.round(width * 2) + 1;
      const station = (i: number) => (i === intervals ? width : width * ((2 * i) / intervals - 1));
      for (let i = 0; i < intervals; i++) {
        const marked = (i & 1) !== 0;
        emit(
          "crossing." + (marked ? "bar." : "gap.") + String(i),
          marked ? tints.paint : tints.road,
          station(i),
          station(i + 1),
          edge,
          lip,
        );
      }
      const cuts = [-width, -divider, 0, divider, width];
      for (let i = 1; i < cuts.length; i++) {
        const a = Number(cuts[i - 1]),
          b = Number(cuts[i]);
        emit("crossing.lip." + String(i), tints.road, a, b, lip, end);
      }
    }
    // A corner joins the *clear* walk on the two perpendicular streets.
    // Both inner edge strips are 12 cm flush drops, including at T returns.
    // The no-arm side instead carries the unbroken longitudinal verge.
    const u = sign * lane,
      du = sign * (lane + kerb),
      ru = sign * rim;
    const open = (junction.arms & (1 << direction(sign))) !== 0;
    for (const side of signs) {
      const v = side * cross,
        dv = side * (cross + kerb),
        rv = side * rim;
      const key = ["junction", "corner", sign, side, ""].join(".");
      panel(key + "inner", tints.kerb, u, du, v, dv);
      panel(key + "through", tints.kerb, u, du, dv, rv);
      panel(key + "branch", open ? tints.kerb : tints.walk, du, ru, v, dv);
      panel(key + "walk", tints.walk, du, ru, dv, rv);
    }
  }
}
