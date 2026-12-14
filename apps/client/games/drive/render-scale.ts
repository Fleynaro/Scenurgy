import type { ResolutionMode } from "./graphics";
const scales = [1, 0.84, 0.7, 0.56] as const;

/** Low frame rates may come from shader compilation or streamed uploads,
 * not raster cost. Demand sustained pressure, and recover more slowly
 * to avoid an alternating good/bad framebuffer on borderline devices.
 * Geometry, physics, HUD text, shadow content and world requests never change. */
export class RenderScale {
  private late = 0;
  private early = 0;
  private mode: ResolutionMode = "auto";
  constructor(private tier: number = 0) {}
  /** @param mode - A percentage of the bounded viewport, or adaptive.
   * Always discard old pressure samples on a policy transition. */
  select(mode: ResolutionMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.tier = this.early = this.late = 0;
  }
  get value() {
    if (this.mode !== "auto") return Number(this.mode) / 100;
    return scales[this.tier] ?? 1;
  }
  /** @param fps - Submitted frames/s across the last presentation epoch.
   * @param busy - A GPU fence lingered or frame time exceeded the hard budget.
   * @returns Whether the next presentation should resize the framebuffer. */
  observe(fps: number, busy: boolean) {
    if (this.mode !== "auto") return false;
    this.late = busy && fps < 25 ? this.late + 1 : 0;
    this.early = !busy && fps > 51 ? this.early + 1 : 0;
    if (this.late >= 2 && this.tier < scales.length - 1) this.tier++;
    else if (this.early >= 6 && this.tier > 0) this.tier--;
    else return false;
    this.late = this.early = 0;
    return true;
  }
}
