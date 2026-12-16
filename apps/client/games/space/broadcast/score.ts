import { utility, type Battle } from "../battle";
import type { SpacePose } from "../physics";

/** Equal-weight capital resources, normalized against the starting fleet.
 * A lost hull remains in both denominators: destruction must not heal its side.
 * The large numeral includes surviving support ships, but victory never does. */
export function standing(battle: Battle, poses: readonly SpacePose[], ally: boolean) {
  let capitals = 0,
    wing = 0,
    support = 0,
    hull = 0,
    field = 0,
    start = 0;
  for (const [i, part] of battle.parts.entries()) {
    if (part.ally !== ally) continue;
    const pose = poses[i];
    if (part.capital) start++;
    if (!pose?.integrity) continue;
    if (part.capital) {
      capitals++;
      hull += pose.integrity;
      field += pose.shield ?? 0;
    } else if (utility(part.duty)) support++;
    else wing++;
  }
  return {
    total: capitals + wing + support,
    capitals,
    wing,
    support,
    hull: Math.round((hull * 100) / Math.max(1, start)),
    field: Math.round((field * 100) / Math.max(1, start)),
  };
}

/** Summarize only transitions visible in the ordinary scoreboard stream.
 * Each hull advances through at most three notices; simultaneous losses
 * take precedence over lesser notices. No synthetic event or kill credit. */
export class Milestones {
  private seen = new Map<number, number>();
  reset() {
    this.seen.clear();
  }
  observe(poses: readonly SpacePose[]) {
    let latest: { index: number; message: string; priority: number } | undefined;
    for (const [index, p] of poses.entries()) {
      const priority = p.disabled ? 3 : p.integrity <= 0.25 ? 2 : p.shield === 0 ? 1 : 0;
      if (priority <= (this.seen.get(index) ?? 0)) continue;
      this.seen.set(index, priority);
      if (latest && latest.priority > priority) continue;
      const message =
        priority === 3 ? "Ship lost" : priority === 2 ? "Critical hull" : "Shield down";
      latest = { index, message, priority };
    }
    return latest;
  }
}
