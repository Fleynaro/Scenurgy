import "../../interaction-panel.css";
import { actorLegend } from "../../../rendering/occupants";
import type { SeatingMotion } from "./motion";

/** @param canvas - Installed inspection viewport, not a Models editor.
 * @param motion - The sole source of state. A click never changes a mesh
 * until the World acknowledges its actor-scoped command. */
export function seatControls(canvas: HTMLCanvasElement, motion: SeatingMotion) {
  const panel = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = "Seat interactions";
  const row = document.createElement("div");
  row.className = "world-interaction-row";
  const reading = document.createElement("output");
  reading.setAttribute("aria-label", "Chair occupancy");
  const actors = motion.read().actors.map((actor, index) => {
    const { label } = actorLegend(index);
    const button = document.createElement("button");
    button.type = "button";
    button.addEventListener("click", () => void motion.act(actor.id));
    row.append(button);
    return { label, id: actor.id, button };
  });
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry contact check";
  retry.addEventListener("click", () => void motion.retry());
  row.append(retry, reading);
  panel.append(legend, row);
  canvas.before(panel);
  const phrases = {
    vacant: "Available",
    approaching: "Sitting down",
    seated: "Seated",
    departing: "Standing up",
  };
  function update() {
    const { actor, phase } = motion.read();
    const occupant = actors.find((a) => a.id === actor);
    for (const a of actors) {
      const label = (a === occupant && phase === "seated" ? "Stand " : "Sit ") + a.label;
      if (a.button.textContent !== label) a.button.textContent = label;
      const disabled = !motion.canAct(a.id);
      if (a.button.disabled !== disabled) a.button.disabled = disabled;
    }
    const text =
      phrases[phase] +
      (occupant ? " · " + occupant.label : "") +
      (!motion.writable() ? " · Read only" : motion.failed() ? " · Change refused" : "");
    if (reading.value !== text) reading.value = text;
    if (retry.hidden === motion.canRetry()) retry.hidden = !motion.canRetry();
  }
  update();
  return {
    update,
    dispose: () => {
      panel.remove();
    },
  };
}
