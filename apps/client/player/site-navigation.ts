import type { SitePartRange, SitePlan } from "@scenurgy/settlement-pack";
import type { SiteView, SiteViewAngle } from "../rendering/site";
import type { PlayerControls } from "./capabilities/contract";

/** @param display - Live native view lease associated with one verified plan.
 * @param controls - Host-owned global status and camera button.
 * @param plan - Exact retained plan whose role names correspond to the renderer’s measured bounds.
 * @param signal - Attempt lifetime. @returns Holder for picked geometry and idempotent teardown.
 * A camera change never mutates World. First-person mode becomes available only after
 * the retained plan supplies native contacts and the traversal adapter accepts its spawn. */
export function siteNavigation(
  display: SiteView,
  controls: PlayerControls,
  plan: SitePlan,
  signal: AbortSignal,
) {
  const { status, step, canvas } = controls;
  const original = step.textContent;
  const panel = document.createElement("div");
  panel.className = "site-navigation";
  const selected = document.createElement("output");
  selected.setAttribute("aria-label", "Selected site part");
  const action = (label: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    return b;
  };
  const walk = action("Walk on ground"),
    inspect = action("Inspect ahead"),
    focus = action("Frame selected object");
  focus.hidden = inspect.hidden = true;
  const target = document.createElement("select");
  target.setAttribute("aria-label", "Camera target");
  target.add(new Option("Whole site", ""));
  for (const item of plan.placed)
    target.add(new Option(item.id + " · " + item.form + " (" + item.at.join(", ") + ")", item.id));
  const targetLabel = document.createElement("label");
  targetLabel.append("Camera target ", target);
  const details = document.createElement("details"),
    summary = document.createElement("summary"),
    stats = document.createElement("p");
  summary.textContent = "World details";
  stats.textContent =
    String(plan.size * plan.cellSize) +
    " m square · " +
    display.stats.triangles.toLocaleString() +
    " triangles · " +
    String(display.stats.draws) +
    " draw batches";
  details.append(summary, stats);
  panel.append(walk, inspect, targetLabel, focus, selected, details);
  step.parentElement?.append(panel);
  let walking = false,
    busy = false,
    disposed = false,
    current = 0,
    owner: string | null = null;
  const angles: readonly SiteViewAngle[] = ["perspective", "top", "front", "right", "back", "left"];
  const next = () => angles[(current + 1) % angles.length] ?? "perspective";
  const refresh = () => {
    step.hidden = false;
    step.disabled = busy || walking;
    step.textContent = "View " + next();
    target.disabled = busy || walking;
    walk.disabled = busy;
    walk.textContent = walking ? "Return to orbit" : "Walk on ground";
    inspect.hidden = !walking;
    focus.hidden = walking || !owner;
  };
  const pick = (part: SitePartRange | null): void => {
    if (disposed || signal.aborted) return;
    owner = part?.owner ?? null;
    selected.value = part ? [part.owner, part.part].filter(Boolean).join(" · ") : "";
    focus.hidden = walking || !owner;
  };
  step.addEventListener(
    "click",
    () => {
      if (walking || busy) return;
      current = (current + 1) % angles.length;
      const angle = angles[current] ?? "perspective";
      display.setView(angle);
      status.dataset.view = angle;
      refresh();
    },
    { signal },
  );
  /** @param id - Existing placed role, or empty for the complete survey. The geometry
   * lease decides whether a requested owner actually has renderable bounds. */
  const frame = (id: string) => {
    if (walking || busy) return;
    if (!id) display.reset();
    else if (!display.frame(id)) return;
    target.value = id;
    current = 0;
    status.dataset.view = "perspective";
    status.dataset.focusTarget = id;
    refresh();
  };
  target.addEventListener(
    "change",
    () => {
      frame(target.value);
      pick(null);
    },
    { signal },
  );
  focus.addEventListener(
    "click",
    () => {
      if (owner) frame(owner);
    },
    { signal },
  );
  inspect.addEventListener(
    "click",
    () => {
      const hit = display.inspectWalk();
      pick(hit);
      if (!hit) selected.value = "No surface in reach.";
    },
    { signal },
  );
  walk.addEventListener(
    "click",
    () => {
      if (busy || disposed) return;
      if (walking) {
        display.exitWalk();
        status.dataset.collisionReady = "false";
        walking = false;
        current = 0;
        display.setView("perspective");
        status.dataset.view = "perspective";
        pick(null);
        refresh();
        return;
      }
      busy = true;
      refresh();
      void display
        .enterWalk()
        .then((active) => {
          if (signal.aborted || disposed) return;
          walking = active;
          status.dataset.collisionReady = String(active);
          if (active) {
            status.dataset.view = "walking";
            selected.value = "W/A/S/D to move. Drag to look.";
            canvas.focus({ preventScroll: true });
          } else selected.value = "No verified walking position is available here.";
        })
        .catch(() => {
          if (signal.aborted || disposed) return;
          status.dataset.collisionReady = "false";
          selected.value = "Ground contacts are unavailable. You can still inspect the site.";
        })
        .finally(() => {
          if (signal.aborted || disposed) return;
          busy = false;
          refresh();
        });
    },
    { signal },
  );
  refresh();
  return {
    pick,
    dispose() {
      if (disposed) return;
      disposed = true;
      panel.remove();
      step.disabled = step.hidden = true;
      step.textContent = original;
    },
  };
}
