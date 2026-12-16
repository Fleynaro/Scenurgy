import type { Aperture } from "./aperture";
import { ventsPerHull } from "./plate";

export const maxBreaches = 8;
const puffInterval = 0.77;

interface Vent {
  readonly index: number;
  mouth: Aperture;
  readonly seed: number;
  age: number;
  nextPuff: number;
}
type Sample = Pick<Vent, "index" | "mouth" | "age" | "seed">;

/** Finite display-only emitters. No expiry while a displayed
 * aperture remains on a live occurrence. Saturation never creates another
 * emitter or removes a fresh scene mesh. The scheduler skips missed beats. */
export class BreachTimeline {
  private readonly live: Vent[] = [];
  private serial = 0;
  private cursor = 0;

  get active() {
    return this.live.length;
  }

  add(index: number, mouth: Aperture) {
    if (this.live.filter((v) => v.index === index).length >= ventsPerHull ||
        this.live.some((v) => v.index === index &&
          Math.hypot(v.mouth.point[0] - mouth.point[0], v.mouth.point[1] - mouth.point[1],
            v.mouth.point[2] - mouth.point[2]) < 2 * Math.max(v.mouth.radius, mouth.radius)))
      return;
    const bits = Math.imul(++this.serial ^ Math.imul(index + 1, 0x85ebca6b), 0xc2b2ae35) >>> 0;
    this.live.push({ index, mouth, age: 0, nextPuff: 0, seed: ((bits ^ (bits >>> 15)) >>> 0) % 809 / 809 });
  }

  /** Keep a source only while the most recently displayed hull supports it.
   * Equality uses the immutable builder-local aperture origin, not object identity
   * after the worker transport. */
  sync(index: number, mouths: readonly Aperture[]) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const v = this.live[i];
      if (!v || v.index !== index) continue;
      const match = mouths.find((m) => m.point.every((x, j) => x === v.mouth.point[j]));
      if (match) v.mouth = match;
      else this.live.splice(i, 1);
    }
    for (const m of mouths) this.add(index, m);
  }

  /** @param dt - Presented simulation seconds, zero during pause.
   * @param alive - Existing visible occurrence (not an asset type).
   * @param show - Current site and at most one fair global emission per frame.
   * @param distance - Optional body distance: retain active anchors,
   * while presenting only the nearest eight independent patches. */
  frame(dt: number, alive: (index: number) => boolean, show: (site: Sample, puff: boolean) => void,
    distance: (index: number) => number = () => 0) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const vent = this.live[i];
      if (!vent) continue;
      if (!alive(vent.index)) this.live.splice(i, 1);
      else vent.age += step;
    }
    const visible = this.live.length <= maxBreaches ? this.live : [...this.live]
      .sort((a,b) => distance(a.index)-distance(b.index)).slice(0,maxBreaches);
    let due = -1;
    if (step > 0) {
      for (let i = 0; i < visible.length; i++) {
        const k = (this.cursor + i) % visible.length;
        const vent = visible[k];
        if (!vent || vent.age < vent.nextPuff) continue;
        due = k;
        this.cursor = k + 1;
        vent.nextPuff = vent.age + puffInterval + 0.065 * vent.seed;
        break;
      }
    }
    for (const [i, site] of visible.entries()) show(site, i === due);
  }

  reset() {
    this.live.length = this.serial = this.cursor = 0;
  }
}
