import type { Aperture } from "./aperture";

export const maxBreaches = 6;
const perHull = 3;
const leaseSeconds = 12;
const puffInterval = 0.66;

interface Vent {
  readonly index: number;
  readonly mouth: Aperture;
  readonly flameSeed?: number;
  age: number;
  nextPuff: number;
}
type Sample = Pick<Vent, "index" | "mouth" | "age" | "flameSeed">;

/** A stable sample of cuts gets warm intermittently, not every impact.
 * @param serial - This isolated display session's admission order.
 * @param index - Occurrence, not asset identity. */
function ignition(serial: number, index: number) {
  const bits = Math.imul(serial ^ Math.imul(index, 0x85ebca6b), 0xc2b2ae35) >>> 0;
  return (bits ^ (bits >>> 15)) >>> 0;
}

/** Deterministic finite visual sources. It has no access to health,
 * simulation clocks, collision proxies, workers or render resources. */
export class BreachTimeline {
  private readonly live: Vent[] = [];
  private serial = 0;

  get active() {
    return this.live.length;
  }

  /** @param index - Live occurrence whose replacement was committed.
   * @param mouth - Witness from that exact replacement. Coalesce overlapping
   * edits so a repeat over one gap doesn't build a stack of emitters. */
  add(index: number, mouth: Aperture) {
    const previous = this.live.findIndex(
      (v) =>
        v.index === index &&
        Math.hypot(...v.mouth.point.map((x, i) => x - (mouth.point[i] ?? 0))) <
          2 * Math.max(v.mouth.radius, mouth.radius),
    );
    if (previous >= 0) this.live.splice(previous, 1);
    // Under load keep already-visible effects; don't reset or create a new
    // render object just to admit a hit somewhere else.
    if (this.live.length >= maxBreaches || this.live.filter((v) => v.index === index).length >= perHull)
      return;
    const hash = ignition(++this.serial, index);
    this.live.push({
      index,
      mouth,
      age: 0,
      nextPuff: 0,
      ...(mouth.hearth && hash % 3 !== 2 && { flameSeed: (hash % 809) / 809 }),
    });
  }

  /** @param dt - Simulation-display seconds. A paused frame can rebase a
   * flame but cannot age it or emit another puff.
   * @param alive - Current occurrence lifetime. Old detached clouds are
   * independent; the retired hull stops making new effects.
   * @param show - Current hole state and at most one new puff per viewport frame.
   * Large frame gaps skip beats rather than spawning a backlog. */
  frame(
    dt: number,
    alive: (index: number) => boolean,
    show: (site: Sample, puff: boolean) => void,
  ) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const vent = this.live[i];
      if (!vent) continue;
      vent.age += step;
      if (vent.age >= leaseSeconds || !alive(vent.index)) {
        this.live.splice(i, 1);
        continue;
      }
      const puff = step > 0 && vent.age >= vent.nextPuff;
      if (puff) vent.nextPuff = vent.age + puffInterval;
      show(vent, puff);
    }
  }

  reset() {
    this.live.length = this.serial = 0;
  }
}
