import type { FractureComponent } from "@scenurgy/asset-sdk";
import type { Page } from "./survey";
import type { Cut } from "./section";
import { at } from "./geometry";

interface Extent {
  faces: number;
  x: number;
  y: number;
  z: number;
  X: number;
  Y: number;
  Z: number;
}
/** @param pages - Current visible pages. @param count - Excludes the shared
 * torn-edge draw, which is cosmetic and cannot support another component.
 * @returns Remaining extent and visible face count per semantic owner. */
export function envelope(pages: readonly Page[][], count: number) {
  const parts = new Map<string, Extent>();
  for (let i = 0; i < count; i++)
    for (const { range, first, end, lo, hi } of at(pages, i)) {
      let owner = parts.get(range.part);
      if (!owner) {
        owner = {
          faces: 0,
          x: Infinity,
          y: Infinity,
          z: Infinity,
          X: -Infinity,
          Y: -Infinity,
          Z: -Infinity,
        };
        parts.set(range.part, owner);
      }
      owner.faces += (end - first) / 3;
      owner.x = Math.min(owner.x, lo[0]);
      owner.X = Math.max(owner.X, hi[0]);
      owner.y = Math.min(owner.y, lo[1]);
      owner.Y = Math.max(owner.Y, hi[1]);
      owner.z = Math.min(owner.z, lo[2]);
      owner.Z = Math.max(owner.Z, hi[2]);
    }
  return parts;
}

/** A hit can release a small fitting or remove the last connection of a
 * dependent. A repeated pattern sharing one owner must not vanish globally. */
export class Release {
  private readonly consumed = new Map<string, number>();
  readonly dropped = new Set<string>();
  /** @param parts - Last published extents. @param force - Unitless action. */
  constructor(
    private readonly parts: ReadonlyMap<string, Extent>,
    private readonly force: number,
  ) {}
  /** @param c - Affected profile. @param cut - Actual local intersection.
   * @returns Nothing. Only count wholly removed faces for support loss. */
  record(c: FractureComponent, cut: Cut) {
    if (cut.stamp.dent) return;
    const e = this.parts.get(c.part);
    if (!e) return;
    if (
      c.breakaway &&
      this.force >= 0.8 * c.toughness &&
      Math.hypot(e.X - e.x, e.Y - e.y, e.Z - e.z) <= 2 * cut.stamp.radius
    )
      this.dropped.add(c.part);
    if (cut.retained.length === 0) this.consumed.set(c.part, (this.consumed.get(c.part) ?? 0) + 1);
  }
  /** @param profiles - Part profiles. @param dependents - Reverse edges.
   * @returns Nothing. Traverse only reachable edges, respecting alternate supports. */
  propagate(
    profiles: ReadonlyMap<string, FractureComponent>,
    dependents: ReadonlyMap<string, string[]>,
  ) {
    for (const [part, n] of this.consumed)
      if (n === this.parts.get(part)?.faces) this.dropped.add(part);
    // Set iteration visits newly inserted entries exactly once.
    for (const part of this.dropped)
      for (const child of dependents.get(part) ?? []) {
        if (!this.parts.has(child) || this.dropped.has(child)) continue;
        if (
          profiles.get(child)?.supports?.every((id) => this.dropped.has(id) || !this.parts.has(id))
        )
          this.dropped.add(child);
      }
  }
}
