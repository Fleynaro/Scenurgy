import type { SpaceHandle } from "../host";

export const broadcastHints = ["V / C · Next shot", "Esc · Pause", "R · Restart battle"];

/** No pointer lock, camera drag, gamepad or pilot controls in the broadcast. */
export function bindBroadcast(handle: SpaceHandle, enabled: () => boolean) {
  const events = new AbortController();
  function hidden() {
    if (document.hidden) handle.pause(true);
  }
  return {
    start() {
      const { signal } = events;
      document.addEventListener("visibilitychange", hidden, { signal });
      window.addEventListener("blur", () => handle.pause(true), { signal });
      window.addEventListener(
        "keydown",
        (e) => {
          if (e.repeat || e.defaultPrevented || !enabled() || e.altKey || e.ctrlKey || e.metaKey)
            return;
          if (e.code === "KeyV" || e.code === "KeyC") handle.cycleCamera();
          else if (e.code === "KeyR") handle.reset();
          else return;
          e.preventDefault();
        },
        { signal },
      );
    },
    reset() {
      /* No held controls. */
    },
    paused() {
      /* Keep the pointer free. */
    },
    dispose() {
      events.abort();
    },
  };
}
