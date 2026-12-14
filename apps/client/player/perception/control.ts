import type { SightPose, SurfaceObservation } from "../../perception/surface-observation";

/** @param observation - Actor-facing data that has already passed scope and recognition checks.
 * @returns Human-readable sampled evidence without exposing implementation IDs or hidden causes. */
function describe(observation: SurfaceObservation): string {
  switch (observation.kind) {
    case "Cancelled":
    case "Stale":
      return "The view changed. Look around again.";
    case "Unavailable":
      return "Visual observation is unavailable.";
    case "Sampled":
    case "Partial": {
      // Name a visible finish once even when all three sampled sectors see it.
      const sectors = new Map<string, string[]>();
      for (const { description, direction } of observation.surfaces) {
        const found = sectors.get(description);
        if (found) found.push(direction);
        else sectors.set(description, [direction]);
      }
      const list = new Intl.ListFormat("en", { style: "long", type: "conjunction" });
      const rows = Array.from(sectors, ([description, labels]) => {
        const places = list.format(labels);
        return places.charAt(0).toUpperCase() + places.slice(1) + " — " + description + ".";
      });
      if (!rows.length) rows.push("No surface identified in these samples.");
      if (observation.kind === "Partial") rows.push("Some samples were inconclusive.");
      return rows.join(" ");
    }
  }
}
export type ObserveSight = (
  pose: SightPose,
  live: () => boolean,
  signal: AbortSignal,
) => Promise<SurfaceObservation>;

/** @param pad - Owned first-person input group. @param canvas - Focus target after a glance.
 * @param observe - Read-only service scoped to this player session.
 * @returns Eye update and teardown hooks. Reading requires an explicit action, never pointer motion alone. */
export function bindSightControl(
  pad: HTMLElement,
  canvas: HTMLCanvasElement,
  observe: ObserveSight,
) {
  const button = document.createElement("button"),
    report = document.createElement("output");
  button.type = "button";
  button.textContent = "Look around";
  report.setAttribute("aria-label", "Visual observation");
  report.setAttribute("aria-live", "polite");
  report.className = "sight-report";
  report.hidden = true;
  pad.append(button, report);
  let pose: SightPose | undefined, active: AbortController | undefined;
  /** @param next - New accepted local eye or undefined outside first-person mode. Old observations cannot follow a changed sensor. */
  function aim(next?: SightPose): void {
    if (
      pose &&
      next &&
      pose.yaw === next.yaw &&
      pose.pitch === next.pitch &&
      pose.eye.every((v, i) => v === next.eye[i])
    )
      return;
    pose = next;
    active?.abort();
    active = undefined;
    button.disabled = next === undefined;
    report.hidden = true;
    report.textContent = "";
  }
  const look = (): void => {
    const eye = pose;
    if (!eye || active) return;
    const request = new AbortController();
    active = request;
    button.disabled = true;
    report.hidden = false;
    report.textContent = "Looking around…";
    canvas.focus({ preventScroll: true });
    const live = () => pose === eye && active === request;
    void observe(eye, live, request.signal)
      .then(
        (result) => {
          if (live()) report.textContent = describe(result);
        },
        () => {
          if (live()) report.textContent = "Visual observation is unavailable.";
        },
      )
      .finally(() => {
        if (live()) {
          active = undefined;
          button.disabled = false;
        }
      });
  };
  button.addEventListener("click", look);
  return {
    aim,
    dispose() {
      aim();
      button.removeEventListener("click", look);
      button.remove();
      report.remove();
    },
  };
}
