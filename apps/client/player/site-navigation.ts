import type { SitePartRange } from "@scenurgy/settlement-pack";
import type { SiteView, SiteViewAngle } from "../rendering/site";
import type { PlayerControls } from "./capabilities/contract";

/** @param display - Live native view lease associated with one verified plan.
 * @param controls - Host-owned global status and camera button.
 * @param signal - Attempt lifetime. @returns Holder for picked geometry and idempotent teardown.
 * A camera change never mutates World. First-person mode becomes available only after
 * the retained plan supplies native contacts and the traversal adapter accepts its spawn. */
export function siteNavigation(display: SiteView, controls: PlayerControls, signal: AbortSignal) {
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
  panel.append(walk, inspect, focus, selected);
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
  focus.addEventListener(
    "click",
    () => {
      if (owner) display.frame(owner);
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
