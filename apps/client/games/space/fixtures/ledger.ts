import type { FlightFixture } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { draw, type debit } from "../battle";
import type { Vec3 } from "../formation";

/** Static offsets for the existing board's paint effects, in centred game
 * coordinates. No mesh, transform or collision state crosses this boundary. */
export interface FixtureLabel {
  readonly id: string;
  readonly kind: FlightFixture["kind"];
  readonly point: Vec3;
  readonly members?: readonly string[];
}

/** @param entries - Immutable artist labels from the launch survey.
 * @param centre - Same stable pivot as the game piece.
 * @returns A cloneable launch DTO. Never regenerate it in response to the camera. */
export function centreFixtures(
  entries: readonly FlightFixture[],
  centre: readonly [number, number, number],
): FixtureLabel[] {
  return entries.map(({ point, ...identity }) => ({
    ...identity,
    point: { x: point[0] - centre[0], y: point[1] - centre[1], z: point[2] - centre[2] },
  }));
}

/** @param labels - Optional display labels on one occurrence.
 * @param seed - Arena salt. @param slot - Index of this piece, not the model.
 * @returns Stable shuffle, independent of frame rate, camera, or other actors. */
function order(labels: readonly FixtureLabel[], seed: number, slot: number) {
  const result = [...labels];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(draw(seed, slot, -110 - i) * (i + 1));
    const a = result[i], b = result[j];
    if (a && b) {
      result[i] = b;
      result[j] = a;
    }
  }
  return result;
}

/** One arcade piece, including duplicate instances of the same builder.
 * A new round constructs a fresh ledger. Art labels are immutable; damage
 * and both decorative cursors are occurrence-local and fixed-step only. */
export class FixtureLedger {
  private readonly parts = new Map<string, FixtureLabel>();
  private readonly wear = new Map<string, number>();
  private readonly marks: FixtureLabel[];
  private readonly lights: FixtureLabel[];
  private readonly dip: number;
  private dark: readonly string[] = [];
  private arrivals = 0;
  private marksRead = 0;
  private departures = 0;
  private drives = 0;
  private stoppedAt: number | undefined;

  /** @param labels - Centred, stable author identities from the launch survey.
   * @param seed - Arena seed. @param slot - Stable index into this launch. */
  constructor(labels: readonly FixtureLabel[], seed: number, slot: number) {
    this.marks = order(labels, seed, slot);
    this.lights = this.marks.filter((s) => s.kind === "station");
    this.dip = draw(seed, slot, -92) < 0.5 ? 0 : 0.4;
    for (const label of labels) {
      if (label.kind === "drive") this.drives++;
      for (const id of [label.id, ...(label.members ?? [])]) {
        if (this.parts.has(id)) throw RangeError("Ambiguous flight fixture: " + id);
        this.parts.set(id, label);
      }
    }
  }

  /** @returns Immutable root IDs. New identity only on an actual outage,
   * so cached dimmers need not rescan the rig every animation frame. */
  get disabled() {
    return this.dark;
  }

  /** @returns False for drawings that never supplied station effects. */
  get hasLights() {
    return this.lights.length > 0;
  }

  /** @returns The next live paint label for a turn already allocated by the
   * board. Undefined when every station is dark. No replacement flash. */
  nextLight() {
    for (let i = 0; i < this.lights.length; i++) {
      const label = this.lights[this.departures++ % this.lights.length];
      if (label && !this.dark.includes(label.id)) return label;
    }
    return undefined;
  }

  /** @returns A fresh mark for an existing decorative cue. Every third
   * arrival retains the original hull mark; no alternative ship is picked. */
  nextMark() {
    const beat = this.arrivals++;
    if (beat % 3 === 2) return undefined;
    for (let i = 0; i < this.marks.length; i++) {
      const label = this.marks[this.marksRead++ % this.marks.length];
      if (label && !this.dark.includes(label.id)) return label;
    }
    return undefined;
  }

  /** @param part - Exact indexed owner, or the frozen turn label; never a bounding box.
   * @param charge - Existing one-time score receipt. Test its field flag, not the
   * post-turn shield value: a last blue flash consumes the entire turn.
   * @param tick - Current 120 Hz stage tick. Worker completions never call this.
   * @returns Newly dark root, if any. This method cannot change the hull score. */
  apply(part: string | undefined, charge: ReturnType<typeof debit>, tick: number) {
    if (!part || charge.field || !(charge.hull > 0) || !Number.isFinite(charge.hull)) return;
    const label = this.parts.get(part);
    if (!label || this.dark.includes(label.id)) return;
    // Local arcade score uses the very same already-reduced hull fraction.
    // The per-contact cap means a single turn never erases a healthy label.
    const amount = (this.wear.get(label.id) ?? 0) + charge.hull;
    this.wear.set(label.id, amount);
    if (amount < (label.kind === "drive" ? 0.023 : 0.018)) return;
    this.dark = [...this.dark, label.id];
    if (label.kind === "drive" && --this.drives === 0) this.stoppedAt = tick;
    return label.id;
  }

  /** @param tick - Fixed 120 Hz time. @returns Undefined during normal travel.
   * The final dark engine starts an eight-second ease from the captured pose.
   * Pitch is an absolute local offset in radians, not an accumulating step.
   * The stage follower retains its own contact residual and speed bounds. */
  coda(tick: number) {
    if (this.stoppedAt === undefined) return undefined;
    const t = Math.min(1, Math.max(0, (tick - this.stoppedAt) / (8 * 120)));
    const blend = t * t * t * (10 + t * (-15 + 6 * t));
    return { pace: 1 - blend, pitch: this.dip * blend };
  }
}
