import type { RigidFixtureFields } from "@scenurgy/generation/rigid-fixture";
import { controls } from "../fence/controls";

/** Lightweight physical dials only. Explicit post surveys, substrates, trim
 * and finishes are also accepted on the provider's complete draft contract. */
export const fenceWorldFields = Object.freeze({
  id: "fence",
  label: "Fence with swinging gate",
  fields: Object.freeze(
    Object.entries(controls).flatMap(([id, dial]) => {
      const field = dial.field(id);
      if (field.kind !== "range" || field.display === "color" || field.group === "Finish")
        return [];
      const { label, min, max, step } = field;
      return [Object.freeze({ id, label, min, max, step, initial: String(dial.initial) })];
    }),
  ),
}) satisfies RigidFixtureFields;

/** A centred bidirectional swing, not a two-position latch. These shortcuts
 * describe the continuous trajectory without restricting the operator. */
export { swingControl as fenceWorldControl } from "../fence/controls";
export const fenceWorldTargets = [
  { target: 0, label: "Swing −95°" },
  { target: 0.5, label: "Closed" },
  { target: 1, label: "Swing +95°" },
] as const;

/** Discovery hint only; the installed provider authenticates the actual lock. */
export const fenceWorldCatalog = "6745001139f700fc8712aab5a27b038b4f36d5b48b2edc7a8d4506a82ee834df";
