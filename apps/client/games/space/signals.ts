import type { Hull } from "./fleet.worker";
import type { SpaceEvent } from "./physics";

export const occurrence = (index: number) => "flight-" + String(index);

/** Session-local metrics and bounded event history. Neither the GPU nor
 * observers may feed changes back to the solver. */
export class Signals {
  private readonly sources = new Map<string, Pick<Hull, "profile" | "half">>();
  readonly active: {
    event: SpaceEvent;
    age: number;
    lifetime: number;
    style: Hull["profile"]["emission"];
    radius: number;
    bolts?: readonly { start: SpaceEvent["position"]; end: SpaceEvent["position"] }[];
  }[] = [];
  private readonly limit: number;
  fieldHits = 0;
  npcTurns = 0;
  events = 0;
  launches = 0;
  hits = 0;
  disabled = 0;
  constructor(ships: readonly Pick<Hull, "profile" | "half">[], fleet = false) {
    this.limit = fleet ? 64 : 24;
    for (const [i, { profile, half }] of ships.entries())
      this.sources.set(occurrence(i), { profile, half });
  }
  clear() {
    this.npcTurns =
      this.fieldHits =
      this.events =
      this.launches =
      this.hits =
      this.disabled =
      this.active.length =
        0;
  }
  /** @param event - A transient presentation cue from the fixed clock. */
  accept(
    event: SpaceEvent,
    group?: {
      bolts: readonly { start: SpaceEvent["position"]; end: SpaceEvent["position"] }[];
      style: Hull["profile"]["emission"];
    },
  ) {
    const source = this.sources.get(event.id);
    if (!source) return;
    const style = group?.style ?? source.profile.emission;
    this.events++;
    if (event.kind === "launch") this.launches++;
    if (event.kind === "hit" || event.kind === "bump") this.hits++;
    if (event.kind === "disabled") this.disabled++;
    if (event.field) this.fieldHits++;
    if (event.kind === "launch" && event.exchange) this.npcTurns++;
    if (this.active.length >= this.limit) {
      // Preserve the rarer terminal dispersal over a routine spark.
      const spare = this.active.findIndex((c) => c.event.kind !== "disabled");
      this.active.splice(Math.max(0, spare), 1);
    }
    const lifetime =
      event.kind === "launch"
        ? (event.exchange?.duration ?? Math.max(group ? 0.7 : 0.12, style.duration))
        : event.kind === "disabled"
          ? 1.55
          : 0.45;
    this.active.push({
      event,
      age: 0,
      lifetime,
      style,
      radius: Math.max(...source.half),
      ...(group && { bolts: group.bolts }),
    });
  }
  /** @param dt - Simulated seconds. Pause therefore freezes all effects. */
  tick(dt: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const cue = this.active[i];
      if (!cue) continue;
      cue.age += dt;
      if (cue.age >= cue.lifetime) this.active.splice(i, 1);
    }
  }
}
