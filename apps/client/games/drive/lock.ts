/** Ownership starts on the launch gesture, *before* the asynchronous renderer
 * exists. Browser Escape is not necessarily a keyboard event: remember a lost
 * capture even during warm-up, so first presentation opens paused. */
interface Capture {
  wanted: boolean;
  owned: boolean;
  acquiredAt?: number;
  pending: boolean;
  lost: boolean;
  onLoss?: () => void;
  dispose(): void;
}
const captures = new WeakMap<HTMLCanvasElement, Capture>();

function watch(canvas: HTMLCanvasElement): Capture {
  const current = captures.get(canvas);
  if (current) return current;
  const doc = canvas.ownerDocument;
  const state: Capture = {
    wanted: false,
    owned: false,
    pending: false,
    lost: false,
    dispose() {
      doc.removeEventListener("pointerlockchange", change);
      doc.removeEventListener("pointerlockerror", denied);
      captures.delete(canvas);
    },
  };
  function change() {
    if (doc.pointerLockElement === canvas) {
      state.pending = false;
      if (!state.wanted) {
        doc.exitPointerLock();
        state.dispose();
        return;
      }
      state.owned = true;
      state.acquiredAt = performance.now();
      canvas.dataset.mouse = "captured";
    } else if (state.owned) {
      state.owned = false;
      state.lost = true;
      canvas.dataset.mouse = "drag";
      state.onLoss?.();
    }
  }
  function denied() {
    if (!state.pending) return;
    state.pending = false;
    canvas.dataset.mouse = "drag";
    if (!state.wanted) state.dispose();
  }
  doc.addEventListener("pointerlockchange", change);
  doc.addEventListener("pointerlockerror", denied);
  captures.set(canvas, state);
  return state;
}

/** @param canvas - Pointer lock is optional. Touch, unsupported environments
 * and denied requests keep the regular drag controller and visible cursor. */
export function requestDriveLock(canvas: HTMLCanvasElement) {
  const doc = canvas.ownerDocument;
  const state = watch(canvas);
  if (state.owned) return;
  state.wanted = true;
  state.lost = false;
  if (state.pending) return;
  canvas.dataset.mouse = "drag";
  const host: { requestPointerLock?: () => Promise<void> | void } = canvas;
  if (
    !host.requestPointerLock ||
    doc.pointerLockElement ||
    !doc.defaultView?.matchMedia("(any-pointer:fine)").matches
  )
    return;
  state.pending = true;
  try {
    // Some engines return void and dispatch only pointerlockerror.
    void host.requestPointerLock()?.catch(() => {
      if (captures.get(canvas) !== state || !state.pending) return;
      state.pending = false;
      if (!state.wanted) state.dispose();
    });
  } catch {
    state.pending = false;
  }
}

/** Pointer-lock acquisition can recenter the OS pointer. Ignore only a
 * viewport-scale displacement during that short transition, not ordinary
 * initial movement or intentional quick turns once capture has settled. */
export function acceptDriveMotion(canvas: HTMLCanvasElement, dx: number, dy: number) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
  const acquiredAt = captures.get(canvas)?.acquiredAt;
  return (
    acquiredAt === undefined ||
    performance.now() - acquiredAt >= 120 ||
    Math.max(Math.abs(dx), Math.abs(dy)) <= 0.2
  );
}

/** @param canvas - Never release a different session's lock. While a
 * request is pending keep the observer long enough to undo a late grant. */
export function releaseDriveLock(canvas: HTMLCanvasElement) {
  const state = captures.get(canvas);
  if (!state) return;
  state.wanted = false;
  delete state.onLoss;
  canvas.dataset.mouse = "drag";
  if (canvas.ownerDocument.pointerLockElement === canvas) {
    canvas.ownerDocument.exitPointerLock();
    state.pending = false;
  }
  if (!state.pending) state.dispose();
}

/** @param canvas - Active viewport. @param pause - Idempotent host pause. */
export function pauseOnUnlock(canvas: HTMLCanvasElement, pause: () => void) {
  const state = watch(canvas);
  state.onLoss = pause;
  if (state.lost) pause();
}
