import type { FlightSession } from "../rendering/flight";

/** A single DOM fullscreen request and the camera lease that entered it. */
export interface FlightMode {
  /** Input and read-only position sampling live for exactly this session. */
  readonly session: FlightSession;
  /** Idempotent, including when navigation or browser Escape retires the view first. */
  leave(): void;
}

/** @param stage - Owns the live canvas and overlay. Never move a WebGL canvas into a second root.
 * @param session - Already captured the previous view before the first layout change.
 * @param closed - Forget the UI session after restoring layout and camera state.
 * @returns Full-window flight even when the browser refuses native fullscreen.
 * Must run synchronously in the launch click, while user activation is still valid. */
export function expandFlight(
  stage: HTMLElement,
  session: FlightSession,
  closed: () => void,
): FlightMode {
  const controller = new AbortController(),
    { signal } = controller;
  const blocked: HTMLElement[] = [];
  // In windowed fallback a hidden tab stop behind the viewport could start another
  // camera or close the world. Leave any pre-existing inert states untouched.
  for (const sibling of stage.parentElement?.children ?? []) {
    if (sibling instanceof HTMLElement && sibling !== stage && !sibling.inert) {
      blocked.push(sibling);
      sibling.inert = true;
    }
  }
  stage.classList.add("in-flight");
  let native = false;
  const exitNative = async () => {
    if (document.fullscreenElement !== stage) return;
    try {
      await document.exitFullscreen();
    } catch {
      // Browser Escape may have completed the same exit first.
    }
  };
  const leave = () => {
    if (signal.aborted) return;
    controller.abort();
    const exited = exitNative();
    stage.classList.remove("in-flight");
    for (const item of blocked) item.inert = false;
    session.exit();
    // Focus cannot return to the launcher until the fullscreen top layer is gone.
    void exited.then(closed);
  };
  document.addEventListener(
    "fullscreenchange",
    () => {
      if (document.fullscreenElement === stage) native = true;
      else if (native) leave();
    },
    { signal },
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        leave();
      }
    },
    { signal },
  );
  window.addEventListener("pagehide", leave, { signal });
  if (document.fullscreenEnabled) {
    try {
      void stage
        .requestFullscreen()
        .then(() => {
          // A quick cancel or navigation can win before the grant is delivered.
          if (signal.aborted && !stage.classList.contains("in-flight")) void exitNative();
          else if (document.fullscreenElement === stage) native = true;
        })
        .catch(() => {
          // Permissions policy, embedding or user choice. The CSS viewport stays usable.
        });
    } catch {
      // Older implementations can throw synchronously instead of rejecting.
    }
  }
  return { session, leave };
}
