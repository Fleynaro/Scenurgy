import { draw, utility, type Battle } from "../battle";
import type { SpacePose, SpaceEvent } from "../physics";

export type Angle = "Fleet" | "Capital" | "Wing" | "Cockpit" | "Exchange";
export interface Shot {
  readonly angle: Angle;
  readonly subject: number;
  readonly other: number;
  readonly sign: number;
  readonly at: number;
  readonly duration: number;
}
interface Cue {
  readonly event: Pick<SpaceEvent, "kind" | "exchange" | "field">;
  readonly age: number;
}

const length = { Fleet: 4.5, Capital: 5.2, Wing: 3.7, Cockpit: 3.9, Exchange: 3.4 };

/** A live edit, not a second simulation. Events can bias which cameras go on
 * air; no shot may modify a pose, select a game action or advance a clock.
 * The rundown alternates scale and perspective. A close-up of a wing can
 * lead straight into that same cockpit; only real occupied-seat geometry
 * qualifies. A live exchange is eligible only while both actors are intact. */
export class Director {
  private current: Shot | undefined;
  private sequence = 0;
  private lastSide = false;
  private lastIndex = -1;
  private requested = false;
  private finished = false;
  private readonly previous = new Map<Angle, string>();
  constructor(
    private readonly battle: Battle,
    private readonly models: readonly string[] = [],
  ) {}

  get shot() {
    return this.current;
  }
  next() {
    this.requested = true;
  }
  reset() {
    this.current = undefined;
    this.sequence = 0;
    this.previous.clear();
    this.lastSide = this.requested = this.finished = false;
    this.lastIndex = -1;
  }

  /** @param now - Session seconds, not performance.now().
   * @param poses - The visible frame in occurrence order.
   * @param cues - The very same transient exchanges as the beam renderer.
   * @param cabin - True only with a live, mounted Near station.
   * @param final - A neutral closing view follows the last capital loss. */
  frame(
    now: number,
    poses: readonly SpacePose[],
    cues: readonly Cue[],
    cabin: (i: number) => boolean,
    final = false,
  ): Shot {
    const alive = (i: number) => !!poses[i]?.integrity;
    const old = this.current;
    const valid =
      old &&
      (old.subject < 0 || alive(old.subject)) &&
      (old.other < 0 || alive(old.other)) &&
      (old.angle !== "Cockpit" || cabin(old.subject));
    if (
      valid &&
      !this.requested &&
      final === this.finished &&
      (final || now - old.at < old.duration)
    )
      return old;
    const closing = final && !this.finished;
    this.requested = false;
    this.finished = final;
    const n = this.sequence++;
    const { parts, seed } = this.battle;
    const compose = (angle: Angle, subject = -1, other = -1) => {
      this.current = {
        angle,
        subject,
        other,
        at: now,
        sign: draw(seed, n, -43) < 0.5 ? -1 : 1,
        duration: length[angle] + draw(seed, n, -44) * 0.85,
      };
      const model = this.models[subject];
      if (model) this.previous.set(angle, model);
      const part = parts[subject];
      if (part) {
        this.lastSide = part.ally;
        this.lastIndex = subject;
      }
      return this.current;
    };
    if (!old || closing) return compose("Fleet");

    // Reward active, under-shown subjects. Season the edit with a seed
    // separate from choreography. Never place a camera on a missing model.
    const heat = new Float32Array(parts.length);
    let link: readonly [number, number] | undefined;
    let bestLink = -Infinity;
    for (const { event, age } of cues) {
      const e = event.exchange;
      if (!e) continue;
      const live = Math.max(0, 1 - age);
      heat[e.from] = Math.max(heat[e.from] ?? 0, live);
      heat[e.to] = Math.max(heat[e.to] ?? 0, live + (event.field ? 0.6 : 0.2));
      if (!alive(e.to) || !alive(e.from)) continue;
      const wing = !parts[e.from]?.capital && !parts[e.to]?.capital;
      const score = live + (wing ? 1.5 : 0) + (e.from !== this.lastIndex ? 0.4 : 0);
      if (score > bestLink) {
        bestLink = score;
        link = [e.from, e.to];
      }
    }
    const { previous, models } = this;
    function pick(kind: "Wing" | "Capital" | "Cockpit", lastSide: boolean, lastIndex: number) {
      let best = -Infinity,
        index = -1;
      for (const [i, part] of parts.entries()) {
        if (!alive(i) || (kind === "Capital") !== part.capital || (kind === "Cockpit" && !cabin(i)))
          continue;
        const repeated = models[i] && models[i] === previous.get(kind);
        const rating =
          (heat[i] ?? 0) +
          draw(seed, i, n + 1001) * 0.62 -
          (repeated ? 2.8 : 0) +
          (part.ally !== lastSide ? 0.96 : 0) -
          (i === lastIndex ? 2 : 0) +
          (kind === "Wing" && cabin(i) ? (n === 2 ? 4 : 1.2) : 0) -
          (utility(part.duty) ? 1.8 : 0);
        if (rating > best) {
          best = rating;
          index = i;
        }
      }
      return index;
    }
    if (old.angle === "Wing" && alive(old.subject) && cabin(old.subject))
      return compose("Cockpit", old.subject);
    // Prefer actionable coverage over an empty preset if a side has lost
    // all of its fighters. A stale exchange is never replayed as live.
    const order: Record<Angle, readonly Angle[]> = {
      Fleet: ["Capital", "Wing"],
      Capital: ["Wing", "Exchange", "Fleet"],
      Wing: ["Cockpit", "Exchange", "Capital", "Fleet"],
      Cockpit: ["Exchange", "Fleet"],
      Exchange: ["Fleet"],
    };
    for (const kind of order[old.angle]) {
      if (kind === "Fleet") return compose("Fleet");
      if (kind === "Exchange") {
        if (link) return compose("Exchange", ...link);
        continue;
      }
      const index = pick(kind, this.lastSide, this.lastIndex);
      if (index >= 0) return compose(kind, index);
    }
    return compose("Fleet");
  }
}
