import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { pilotSlot, draw, tracks, utility, type Battle, type Track } from "./battle";
import type { SpaceBody } from "./formation";

/** Play-space reservation interval; physics still advances its own fixed ticks. */
export const laneTicks = 12;
const slots = [0, 1, -1, 2, -2, 3, -3] as const;
const ease = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

type Key = ReturnType<Track>;
interface Lane {
  readonly track: Track;
  /** Visual card radius, not a collision hull. */
  readonly gap: number;
  readonly displace: number;
  readonly bank: number;
  readonly side: number;
  readonly reservation: Vector3;
  readonly eye: Vector3;
  start: Key;
  end: Key;
  booked: number;
  heldUntil: number;
  offset: number;
  peeledAt: number | undefined;
  peel: number;
}

/** @param track - Authored continuous pose. @param gap - Card clearance.
 * @param displace - Maximum separation change per sample. @param bank - Sign of
 * a bank into a tier offset. @param side - Home side of a withdrawal.
 * @returns Owned render-stage state, with no external target or pose solver. */
function lane(track: Track, gap: number, displace: number, bank: number, side: number): Lane {
  const origin = track(0);
  return {
    track,
    gap,
    displace,
    bank,
    side,
    reservation: Vector3.Zero(),
    eye: Vector3.Zero(),
    start: origin,
    end: origin,
    booked: 0,
    heldUntil: 0,
    offset: 0,
    peeledAt: undefined,
    peel: 0,
  };
}

/** Readable arrangement of NPC silhouettes. Check a bounded set of alternate
 * presentation tiers once per beat; the player and physics keep their own
 * transforms. This does not turn the decorative beams into trajectories. */
export class StageLanes {
  private readonly cast: Lane[];
  private readonly occupied: Lane[] = [];
  constructor(
    private readonly battle: Battle,
    ships: readonly SpaceBody[],
  ) {
    this.cast = tracks(battle, ships).map((track, i) => {
      const part = battle.parts[i];
      const half = ships[i]?.half;
      const gap = half ? Math.min(24, Math.max(9, Math.hypot(half.x, half.y, half.z) * 1.1)) : 9;
      const displace = part?.duty === "interceptor" ? 4.8 : part?.duty === "bomber" ? 2.8 : 3.8;
      return lane(
        track,
        gap,
        displace,
        draw(battle.seed, i, -7) < 0.5 ? 1 : -1,
        part?.ally ? -1 : 1,
      );
    });
  }

  /** @param i - Fictional board piece. @param at - Match seconds.
   * @returns The existing wing animation marker, never reserved lane offsets
   * or interpolated actor/partner positions. Visitors and capitals have none. */
  flourish(i: number, at: number) {
    return this.cast[i]?.track.flourish?.(at);
  }

  /** @param i - Cast occurrence. @returns Whether its short scenery-side
   * withdrawal should defer a turn. Remaining hull score is not reset. */
  withdrawn(i: number) {
    return (this.cast[i]?.peel ?? 0) > 0.48;
  }

  /** @param tick - Fixed tick before pose interpolation. @param actors - Read
   * only normalized hull score. Stable cast order breaks reservation ties.
   * At most 27×26/2 pairs for a candidate, never per draw or physics substep. */
  advance(tick: number, actors: readonly { readonly integrity: number }[]) {
    if (tick % laneTicks !== 0) return;
    this.occupied.length = 0;
    const t = (tick + laneTicks) / 120;
    for (let i = pilotSlot(this.battle) === undefined ? 0 : 1; i < this.cast.length; i++) {
      const l = this.cast[i],
        part = this.battle.parts[i],
        score = actors[i]?.integrity;
      if (!l || !part || !score) continue;
      l.start = l.end;
      l.end = l.track(t);
      if (part.capital) continue; // large hulls already reserve fixed wide wings
      const guest = utility(part.duty);
      if (!guest && score < 0.36 && l.peeledAt === undefined) l.peeledAt = t;
      const local = l.peeledAt === undefined ? -1 : t - l.peeledAt;
      l.peel = ease(local / 0.73) * (1 - ease((local - 1.65) / 1.15));
      const { position, rotation } = l.end;
      // Look at the next stage card, not at an opposing entity or hit point.
      // A little space before a crossing gives the ease room to advance.
      l.eye.copyFrom(l.track(t + 0.44).position);
      const spread = this.battle.scale;
      position.x += l.side * 39 * spread * l.peel;
      position.z += 61 * spread * l.peel;
      l.eye.x += l.side * 39 * spread * l.peel;
      l.eye.z += 61 * spread * l.peel;
      const y = l.bank * 32 * spread * l.peel;
      l.eye.y += y;
      const step = Math.max(20 * spread, l.gap * 1.55);
      const clear = (tier: number) => {
        const h = l.eye.y + tier * step;
        return this.occupied.every(({ reservation: p, gap }) => {
          const margin = (l.gap + gap) * 1.06;
          return (
            Math.abs(h - p.y) >= margin ||
            Math.abs(l.eye.z - p.z) >= margin ||
            Math.abs(l.eye.x - p.x) >= margin
          );
        });
      };
      // Reclaim the usual tier when possible; otherwise retain a clear
      // earlier reservation before asking for the next alternate.
      const held = l.booked !== 0 && t < l.heldUntil && clear(l.booked);
      if (!held) {
        const next = clear(0)
          ? 0
          : clear(l.booked)
            ? l.booked
            : (slots.find((slot) => clear(slot * l.bank)) ?? 0) * l.bank;
        if (next !== l.booked) {
          l.booked = next;
          l.heldUntil = t + 0.66;
        }
      }
      const goal = l.booked * step;
      l.reservation.copyFromFloats(l.eye.x, l.eye.y + goal, l.eye.z);
      this.occupied.push(l);
      l.offset += Math.max(-l.displace, Math.min(l.displace, goal - l.offset));
      position.y += y + l.offset;
      if (Math.abs(l.offset) > 0.01 || l.peel > 0.01) {
        // This presentation bank is intentionally modest: wounded craft ease
        // direction visually instead of tipping by 90° on a tier handoff.
        const twist = Math.max(
          -0.23,
          Math.min(0.23, (goal - l.offset) * 0.008 + l.bank * 0.19 * l.peel),
        );
        rotation.multiplyInPlace(Quaternion.RotationAxis(Vector3.Forward(), twist));
      }
    }
  }

  /** @param i - NPC slot. @param tick - Fixed tick.
   * @param point - Interpolated stage point, in metres.
   * @param tangent - Output raw centreline velocity in m/s, excluding scripted
   * tier changes. The route follower corrects the displaced point gradually.
   * @param attitude - Output authored attitude, including visible bank. */
  sample(i: number, tick: number, point: Vector3, tangent: Vector3, attitude: Quaternion) {
    const l = this.cast[i];
    if (!l) throw RangeError("Invalid stage slot");
    const t = ((tick % laneTicks) + 1) / laneTicks;
    Vector3.LerpToRef(l.start.position, l.end.position, t, point);
    Vector3.LerpToRef(l.start.velocity, l.end.velocity, t, tangent);
    Quaternion.SlerpToRef(l.start.rotation, l.end.rotation, t, attitude);
  }
}
