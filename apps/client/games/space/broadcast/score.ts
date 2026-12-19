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

type MeterSample = Pick<SpacePose, "disabled" | "integrity" | "shield">;
type MilestoneNotice =
  | { kind: "single"; index: number; message: string; priority: number }
  | { kind: "losses"; indices: readonly number[] };

/** Format genuine same-sample changes in the board's fixed left/right order.
 * Single notices still identify the ship. Never infer a team from row order. */
export function milestoneText(
  notice: MilestoneNotice,
  parts: readonly Pick<Battle["parts"][number], "ally">[],
  names: readonly string[],
  left: string,
  right: string,
) {
  if (notice.kind === "single") {
    const side = parts[notice.index]?.ally ? left : right;
    return side + "  ·  " + (names[notice.index] ?? "Ship") + "  /  " + notice.message;
  }
  let a = 0;
  let b = 0;
  for (const index of notice.indices) {
    const part = parts[index];
    if (!part) continue;
    if (part.ally) a++;
    else b++;
  }
  const summaries = [];
  if (a) summaries.push(left + " −" + a);
  if (b) summaries.push(right + " −" + b);
  return summaries.length ? "Ship losses: " + summaries.join(" · ") : "Ship losses";
}

/** Summarize only transitions visible in the ordinary scoreboard stream.
 * Each hull advances through at most three notices; simultaneous losses
 * take precedence over lesser notices and share one time-stamped line.
 * No synthetic event or kill credit. */
export class Milestones {
  private seen = new Map<number, number>();
  reset() {
    this.seen.clear();
  }
  observe(poses: readonly MeterSample[]): MilestoneNotice | undefined {
    let latest: Extract<MilestoneNotice, { kind: "single" }> | undefined;
    let losses: number[] | undefined;
    for (const [index, p] of poses.entries()) {
      const priority = p.disabled ? 3 : p.integrity <= 0.25 ? 2 : p.shield === 0 ? 1 : 0;
      if (priority <= (this.seen.get(index) ?? 0)) continue;
      this.seen.set(index, priority);
      if (latest && latest.priority > priority) continue;
      if (priority === 3 && latest?.priority === 3) {
        (losses ??= [latest.index]).push(index);
      }
      const message =
        priority === 3 ? "Ship lost" : priority === 2 ? "Critical hull" : "Shield down";
      latest = { kind: "single", index, message, priority };
    }
    return losses ? { kind: "losses", indices: losses } : latest;
  }
}
