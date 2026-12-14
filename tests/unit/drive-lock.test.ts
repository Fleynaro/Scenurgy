import { describe, expect, it, vi } from "vitest";
import {
  acceptDriveMotion,
  pauseOnUnlock,
  releaseDriveLock,
  requestDriveLock,
} from "../../apps/client/games/drive/lock";

function stage(mouse = true) {
  const doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as HTMLCanvasElement | null,
    exitPointerLock: vi.fn(() => {
      doc.pointerLockElement = null;
    }),
    defaultView: { matchMedia: () => ({ matches: mouse }) },
  });
  const request = vi.fn<() => Promise<void> | void>();
  const canvas = {
    ownerDocument: doc,
    dataset: {},
    requestPointerLock: request,
  } as unknown as HTMLCanvasElement;
  function change(owner: HTMLCanvasElement | null) {
    doc.pointerLockElement = owner;
    doc.dispatchEvent(new Event("pointerlockchange"));
  }
  return { canvas, doc, request, change };
}

describe("Drive pointer ownership", () => {
  it("remembers an Escape during warmup, then captures again on a fresh gesture", () => {
    const { canvas, request, change } = stage(),
      pause = vi.fn();
    requestDriveLock(canvas);
    change(canvas);
    change(null);
    pauseOnUnlock(canvas, pause);
    expect(pause).toHaveBeenCalledTimes(1);
    releaseDriveLock(canvas);
    requestDriveLock(canvas);
    pauseOnUnlock(canvas, pause);
    change(canvas);
    expect(request).toHaveBeenCalledTimes(2);
    change(null);
    change(null);
    expect(pause).toHaveBeenCalledTimes(2);
    releaseDriveLock(canvas);
  });
  it("does not pause on a denial and allows a later click to retry", async () => {
    const { canvas, request, change } = stage(),
      pause = vi.fn();
    request.mockRejectedValueOnce(new Error("Unavailable"));
    requestDriveLock(canvas);
    pauseOnUnlock(canvas, pause);
    await Promise.resolve();
    expect(canvas.dataset.mouse).toBe("drag");
    requestDriveLock(canvas);
    change(canvas);
    expect(canvas.dataset.mouse).toBe("captured");
    releaseDriveLock(canvas);
    change(null);
    expect(pause).not.toHaveBeenCalled();
  });
  it("cancels a late grant on teardown without pausing the next game", () => {
    const { canvas, doc, change } = stage(),
      pause = vi.fn();
    requestDriveLock(canvas);
    pauseOnUnlock(canvas, pause);
    releaseDriveLock(canvas);
    change(canvas);
    expect(doc.exitPointerLock).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();
  });
  it("drops the acquire warp without blocking normal or later fast mouse motion", () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(100);
    const { canvas, change } = stage();
    try {
      requestDriveLock(canvas);
      change(canvas);
      expect(acceptDriveMotion(canvas, 0.267, -0.339)).toBe(false);
      expect(acceptDriveMotion(canvas, 0.08, -0.04)).toBe(true);
      expect(acceptDriveMotion(canvas, NaN, 0)).toBe(false);
      clock.mockReturnValue(250);
      expect(acceptDriveMotion(canvas, 0.267, -0.339)).toBe(true);
    } finally {
      releaseDriveLock(canvas);
      clock.mockRestore();
    }
  });
  it("does not lock a touch session or release another canvas", () => {
    const { canvas, doc, request, change } = stage(false);
    requestDriveLock(canvas);
    change(stage().canvas);
    releaseDriveLock(canvas);
    expect(request).not.toHaveBeenCalled();
    expect(doc.exitPointerLock).not.toHaveBeenCalled();
  });
});
