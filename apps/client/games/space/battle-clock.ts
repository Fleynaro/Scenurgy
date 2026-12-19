import { Vector3, type Quaternion } from "@babylonjs/core/Maths/math.vector";
import { pilotSlot, acting, draw, utility, type Battle } from "./battle";
import { StageLanes } from "./battle-lanes";
import { StagePasses } from "./stage-pass";
import type { SpaceBody, Vec3 } from "./formation";

/** Only the stage state needed by the fixed clock; no draw calls or scene queries. */
export interface Actor {
  readonly position: Vector3;
  readonly rotation: Quaternion;
  readonly integrity: number;
  readonly shield: number;
}
export interface Exchange {
  /** Stable index into the recipient's launch survey; a scripted paint mark, never a new score. */
  readonly markIndex?: number;
  readonly from: number;
  readonly to: number;
  readonly loss: number;
  readonly duration: number;
  /** This one already-queued fictional cue does not score a hit. */
  readonly pass?: true;
}
export type Verdict = "victory" | "defeat" | "draw";
const limit = 24;

/** @param actor - Current occurrence. @param point - Static drawing mark.
 * @returns Location for a paint effect, not a collision measurement. */
export function mark(actor: Actor, point: Vec3) {
  return new Vector3(point.x, point.y, point.z)
    .applyRotationQuaternion(actor.rotation)
    .addInPlace(actor.position);
}

/** Game director, in 120 Hz simulation ticks. The score exchange is a timed
 * board-game action. The beams connecting two animated tokens are presentation,
 * never simulated ballistics or an input to the outcome. */
export class BattleClock {
  readonly lanes: StageLanes;
  private readonly next: number[];
  private readonly recent: Int16Array;
  private readonly pendingAt: Uint8Array;
  private playerAgain = 0;
  private readonly passGate = new StagePasses();
  private readonly voices: { cue: Exchange; due: number }[] = [];
  verdict: Verdict | undefined;
  constructor(
    readonly battle: Battle,
    ships: readonly SpaceBody[],
  ) {
    this.lanes = new StageLanes(battle, ships);
    this.recent = new Int16Array(ships.length).fill(-1);
    this.pendingAt = new Uint8Array(ships.length);
    this.next = battle.parts.map((_, i) => 6 + Math.floor(draw(battle.seed, i, -4) * 94));
    for (const ally of [true, false]) {
      if (!battle.parts.some((p) => p.ally === ally && p.capital))
        throw RangeError("Both fleets need a capital vessel.");
    }
  }
  /** @returns Number of active timed cues, bounded across both sides. */
  get pending() {
    return this.voices.length;
  }
  /** @param tick - Integer display beat.
   * @param actors - Ordered mutable game pieces.
   * @param start - Emit a visible cue. @param finish - Debit once at the end.
   * Every idle slot gets one independent turn. Reinstate no retired pieces;
   * cap simultaneous presentations instead of queuing invisible damage.
   */
  step(
    tick: number,
    actors: readonly Actor[],
    start: (cue: Exchange) => void,
    finish: (cue: Exchange) => void,
  ) {
    if (this.verdict) return;
    const { parts, seed, difficulty } = this.battle;
    for (let i = this.voices.length - 1; i >= 0; i--) {
      const item = this.voices[i];
      if (!item || item.due > tick) continue;
      this.voices.splice(i, 1);
      this.pendingAt[item.cue.to] = (this.pendingAt[item.cue.to] ?? 1) - 1;
      if (actors[item.cue.to]?.integrity) finish(item.cue);
    }
    const alive = (ally: boolean) =>
      parts.some((p, i) => p.ally === ally && p.capital && !!actors[i]?.integrity);
    const player = pilotSlot(this.battle);
    const left = alive(true) && (player === undefined || !!actors[player]?.integrity),
      right = alive(false);
    if (!left || !right) {
      this.verdict = left ? "victory" : right ? "defeat" : "draw";
      this.voices.length = 0;
      this.pendingAt.fill(0);
      return;
    }
    for (let i = player === undefined ? 0 : 1; i < parts.length && this.voices.length < limit; i++) {
      const p = parts[i],
        actor = actors[i];
      if (
        !p ||
        !actor?.integrity ||
        utility(p.duty) ||
        tick < (this.next[i] ?? 0) ||
        this.lanes.withdrawn(i)
      )
        continue;
      const profile = acting(p);
      // A future cameo may have a narrative duty but no arcade turn yet.
      // Never let a zero cadence consume the entire bounded presentation pool.
      if (profile.weight <= 0 || profile.cadence <= 0) continue;
      const strained = actor.integrity < 0.36;
      const interval =
        profile.cadence * (strained ? 1.52 : 1) * (0.85 + draw(seed, i, tick + 1) * 0.5);
      this.next[i] = tick + Math.round(120 * interval);
      // Pick a rival token, not a spatial point. Distinct stage roles favour
      // different pairings, with a fallback as the cast thins out.
      const preferLarge =
        draw(seed, i, tick + 6) <
        (p.duty === "bomber" ? 0.75 : p.capital ? 0.49 : p.duty === "interceptor" ? 0.14 : 0.27);
      let to = -1,
        rank = -Infinity;
      for (let k = 0; k < parts.length; k++) {
        const q = parts[k],
          recipient = actors[k];
        if (
          !q ||
          q.ally === p.ally ||
          !recipient?.integrity ||
          (k === player && tick < this.playerAgain)
        )
          continue;
        const busy = this.pendingAt[k] ?? 0;
        // Rotate visible exchanges around the stage. Avoid a repeat pairing
        // or crowd of simultaneous flashes on one hull when others are live.
        const role = preferLarge === q.capital ? 1.25 : 0;
        const variety = this.recent[i] === k ? -0.86 : 0;
        const moment = (this.lanes.withdrawn(k) ? -0.44 : 0) - busy * 0.22;
        const score =
          draw(seed + tick, i, k) + role + variety + moment - (utility(q.duty) ? 0.85 : 0);
        if (score > rank) {
          rank = score;
          to = k;
        }
      }
      if (to < 0) {
        // When only one eligible token is waiting out a beat, do not fill
        // the queue with duplicate effects or skip the entire next role cycle.
        this.next[i] = tick + 24;
        continue;
      }
      this.recent[i] = to;
      this.pendingAt[to] = (this.pendingAt[to] ?? 0) + 1;
      if (to === player) this.playerAgain = tick + 108;
      const duration = p.capital ? 0.92 : 0.7;
      const multiplier = difficulty === "relaxed" ? 0.58 : difficulty === "intense" ? 1.36 : 1;
      const q = parts[to];
      // The assignment, timing and normal debit above stay authoritative.
      // Only two active NPC wings may get an authored no-score flourish.
      const at = tick / 120;
      const pass = !p.capital && !!q && !q.capital && to !== player && !utility(q.duty)
        && this.passGate.admit(to, at, this.lanes.flourish(to, at), this.lanes.flourish(to, at + duration));
      const cue: Exchange = {
        ...(q?.hullMarks?.length && {markIndex: Math.floor(draw(seed,i,tick+91)*q.hullMarks.length)}),
        from: i,
        to,
        duration,
        ...(pass && { pass: true }),
        loss:
          profile.weight *
          (p.capital ? 0.16 : 0.11) *
          (to === player ? 0.41 : 1) *
          (player !== undefined && p.ally ? 1 : multiplier),
      };
      start(cue);
      this.voices.push({ cue, due: tick + Math.round(duration * 120) });
    }
  }
}
