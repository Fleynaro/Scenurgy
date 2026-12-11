/** @param canvas - Focus-scoped terrain viewport. @param move - Relative orbit target motion in metres.
 * @param enabled - Whether the terrain orbit currently owns navigation. @returns Input and teardown for this viewport. */
export function bindTerrainCameraInput(
  canvas: HTMLCanvasElement,
  move: (metres: number) => void,
  enabled = () => true,
) {
  let west = false,
    east = false;
  const hint = document.querySelector<HTMLElement>("#terrain-camera-hint");
  const stop = () => {
    west = false;
    east = false;
  };
  const key = (event: KeyboardEvent) => {
    if (!enabled() || event.altKey || event.ctrlKey || event.metaKey) return;
    const left = event.code === "KeyA",
      right = event.code === "KeyD";
    if (!left && !right) return;
    event.preventDefault();
    const down = event.type === "keydown";
    // A tap has a useful deterministic displacement. A held key continues by
    // frame time, not platform-specific repeat latency or repeat frequency.
    if (down && !event.repeat && !(left ? west : east)) move(left ? -4 : 4);
    if (left) west = down;
    else east = down;
  };
  canvas.tabIndex = 0;
  if (hint) {
    hint.hidden = false;
    canvas.setAttribute("aria-describedby", hint.id);
  }
  canvas.addEventListener("keydown", key);
  canvas.addEventListener("keyup", key);
  canvas.addEventListener("blur", stop);
  window.addEventListener("blur", stop);
  return {
    clear: stop,
    frame(milliseconds: number) {
      // A background tab resuming after several minutes must not teleport the view.
      if (west !== east) move((east ? 1 : -1) * Math.min(50, Math.max(0, milliseconds)) * 0.065);
    },
    dispose() {
      stop();
      canvas.removeEventListener("keydown", key);
      canvas.removeEventListener("keyup", key);
      canvas.removeEventListener("blur", stop);
      window.removeEventListener("blur", stop);
      if (hint) {
        hint.hidden = true;
        canvas.removeAttribute("aria-describedby");
      }
    },
  };
}
