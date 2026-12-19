import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Battle } from "../battle";

/** Read-only stage bookmark. No renderer, controller axes or surface data. */
interface Actor {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly rotation: Quaternion;
  readonly radius: number;
  readonly integrity: number;
}
const stride = 12,
  capacity = 26,
  delay = 12,
  hold = 120 * 14;
const sample = () => ({
  position: Vector3.Zero(),
  velocity: Vector3.Zero(),
  rotation: Quaternion.Identity(),
});

/** One cinematic wingman at a time can trail the human player's *recorded past path*. The board
 * picks its own attacks as before. This lane cannot target, hit, predict, modify damage or trigger fire.
 * The short closed ring avoids one history per actor or ever-growing flight recordings. */
export class PlayerWake {
  private readonly history = Array.from({ length: capacity }, sample);
  private cursor = -1;
  private count = 0;
  private actor = -1;
  private until = 0;
  private gap = 0;
  private side = 0;
  /** @param tick - Actual 120Hz game boundary. @param pilot - Human occurrence only. */
  record(tick: number, pilot: Actor) {
    if (tick % stride !== 0) return;
    const frame = this.history[(this.cursor = (this.cursor + 1) % capacity)]!;
    frame.position.copyFrom(pilot.position);
    frame.velocity.copyFrom(pilot.velocity);
    frame.rotation.copyFrom(pilot.rotation);
    this.count = Math.min(this.count + 1, capacity);
  }
  /** @param slot - Source of an already accepted NPC -> human stage cue.
   * @param tick - Current fixed tick. @param battle - Actual roster; exclude capitals and non-wing cast.
   * @param lead - Human pilot. @param wing - Scheduled performer. No effect in spectator/practice. */
  invite(slot: number, tick: number, battle: Battle, lead: Actor, wing: Actor) {
    const p = battle.parts[slot];
    if (
      battle.observe ||
      (this.actor >= 0 && this.until > tick) ||
      this.count < delay + 2 ||
      !p ||
      p.capital ||
      p.ally === battle.parts[0]?.ally ||
      (p.duty !== "interceptor" && p.duty !== "multirole") ||
      wing.integrity < 0.36 ||
      lead.velocity.lengthSquared() < 36 ||
      !lead.integrity
    )
      return;
    this.actor = slot;
    this.until = tick + hold;
    this.gap = lead.radius + wing.radius + 16 * battle.scale;
    this.side = (slot % 2 ? 1 : -1) * this.gap * 0.42;
  }
  /** @returns The single currently assigned occurrence or undefined. Cancel releases the reservation
   * immediately on round end, loss, or the actor beginning its authored damaged withdrawal. */
  active(tick: number, actors: readonly Actor[], ended: boolean) {
    if (
      ended ||
      this.until <= tick ||
      !actors[0]?.integrity ||
      (actors[this.actor]?.integrity ?? 0) < 0.36
    )
      this.actor = -1;
    return this.actor < 0 ? undefined : this.actor;
  }
  private frame(back: number) {
    return this.history[(this.cursor - back + capacity) % capacity]!;
  }
  /** @param tick - Same fixed clock as record(). @param point - Output historical stage card.
   * @param tangent - Output speed from that old card. @param attitude - Output art pose for the card.
   * Never snaps the NPC. The ordinary forward-only stage animation eases onto this substituted lane. */
  stamp(tick: number, point: Vector3, tangent: Vector3, attitude: Quaternion) {
    const a = this.frame(delay + 1),
      b = this.frame(delay),
      t = (tick % stride) / stride;
    Quaternion.SlerpToRef(a.rotation, b.rotation, t, attitude);
    // Keep an offset when the pilot stops; the bookmark must not become a collision destination.
    point.set(this.side, this.gap * 0.2, -this.gap);
    point.applyRotationQuaternionToRef(attitude, point);
    a.position.scaleAndAddToRef(1 - t, point);
    b.position.scaleAndAddToRef(t, point);
    Vector3.LerpToRef(a.velocity, b.velocity, t, tangent);
  }
}
