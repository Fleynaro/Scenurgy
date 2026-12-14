import type { SiteFrontage } from "../../builders/site/frontage";
import type { SitePoint } from "../../builders/site/stream";

/** Metres in the registered native local frame. Neither pole is a grid station. */
export type FrontSpan = readonly [leftM: number, rightM: number];

/** Fold only the already charged construction faces of one rigid prototype.
 * A provider identifies its *parts*; actual dimensions come from the received
 * vertices. An absent, ambiguous or non-frontal witness grants no movement. */
export class WallRead {
  private low = Infinity;
  private high = -Infinity;
  private front = -Infinity;
  private back = Infinity;
  private left = Infinity;
  private right = -Infinity;
  /** @param source - The enrolled provider's doorway and masonry selectors. */
  constructor(private readonly source: SiteFrontage) {}
  /** @param slot - Native attributed face. @param points - Its local vertices. */
  add(slot: string, points: readonly SitePoint[]): void {
    if (this.source.wall?.(slot)) {
      for (const [x, , z] of points) {
        this.low = Math.min(this.low, x);
        this.high = Math.max(this.high, x);
        this.back = Math.min(this.back, z);
        this.front = Math.max(this.front, z);
      }
    } else if (this.source.member(slot)) {
      for (const [x] of points) {
        this.left = Math.min(this.left, x);
        this.right = Math.max(this.right, x);
      }
    }
  }
  /** @returns Ground-wall extremes only if the doorway is strictly between
   * them. A half-metre depth bound excludes returns around a building corner;
   * ground-floor walls without this evidence remain valid but are not scored. */
  span(): FrontSpan | undefined {
    return this.low < this.left &&
      this.left < this.right &&
      this.right < this.high &&
      this.back > 0 &&
      this.front - this.back < 0.5
      ? [this.low, this.high]
      : undefined;
  }
}
