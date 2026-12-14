import { expect, it, vi } from "vitest";
import { PresentationQueue, spareSlice } from "../../apps/client/generation/pacing";

function driver() {
  const gl = {
    WAIT_FAILED: 0x911d,
    TIMEOUT_EXPIRED: 0x911b,
    CONDITION_SATISFIED: 0x911c,
    SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
    isContextLost: vi.fn(() => false),
    fenceSync: vi.fn((): object | null => ({})),
    clientWaitSync: vi.fn<(sync: unknown, flags: number, wait: number) => number>(() => 0x911b),
    deleteSync: vi.fn(),
  };
  const queue = new PresentationQueue(gl as unknown as WebGL2RenderingContext);
  return { queue, gl };
}

it("bounds command debt without busy waiting or ever issuing a blocking wait", () => {
  const { queue, gl } = driver();
  queue.submit(0);
  queue.submit(12);
  queue.submit(24);
  expect(gl.fenceSync).toHaveBeenCalledTimes(2);
  expect(queue.available).toBe(false);
  queue.poll(30);
  expect(gl.clientWaitSync).toHaveBeenCalledTimes(1);
  expect(gl.clientWaitSync.mock.calls[0]?.slice(1)).toEqual([0, 0]);
  gl.clientWaitSync.mockReturnValueOnce(gl.CONDITION_SATISFIED);
  queue.poll(127);
  expect(queue.available).toBe(false);
  expect(gl.deleteSync).toHaveBeenCalledTimes(1);
  gl.clientWaitSync.mockReturnValue(gl.CONDITION_SATISFIED);
  queue.poll(145);
  expect(queue.clear).toBe(true);
  queue.submit(150);
  expect(queue.available).toBe(false);
  queue.dispose();
  expect(gl.deleteSync).toHaveBeenCalledTimes(3);
});

it("drops invalid syncs on context loss and falls back without WebGL2 or if sync creation fails", () => {
  const { queue, gl } = driver();
  queue.submit(0);
  gl.isContextLost.mockReturnValue(true);
  queue.poll(1);
  expect(queue.clear).toBe(true);
  expect(gl.clientWaitSync).not.toHaveBeenCalled();
  expect(gl.deleteSync).not.toHaveBeenCalled();
  gl.isContextLost.mockReturnValue(false);
  queue.submit(3);
  gl.clientWaitSync.mockReturnValue(gl.WAIT_FAILED);
  queue.poll(4);
  queue.submit(5);
  expect(gl.fenceSync).toHaveBeenCalledTimes(2);
  expect(queue.clear).toBe(true);
  const other = driver();
  other.gl.fenceSync.mockReturnValue(null);
  other.queue.submit(5);
  expect(other.queue.available).toBe(true);
  const fallback = new PresentationQueue(null);
  fallback.submit(6);
  fallback.poll(7);
  expect(fallback.available).toBe(true);
});

it("offers only one bounded spare slice with headroom, never at timeout or after cancellation", () => {
  const work = vi.fn();
  const jobs = new Map<number, IdleRequestCallback>();
  let n = 0;
  const offer = spareSlice(work, {
    requestIdleCallback(fn) {
      jobs.set(++n, fn);
      return n;
    },
    cancelIdleCallback(id) {
      jobs.delete(id);
    },
  });
  const fire = (remaining: number, didTimeout = false) => {
    jobs.get(n)?.({ didTimeout, timeRemaining: () => remaining });
    jobs.delete(n);
  };
  offer.offer();
  offer.offer();
  expect(jobs.size).toBe(1);
  fire(8);
  offer.offer();
  fire(15, true);
  offer.offer();
  offer.cancel();
  fire(12);
  spareSlice(work, {}).offer();
  expect(work).not.toHaveBeenCalled();
  offer.offer();
  fire(11);
  expect(work).toHaveBeenCalledTimes(1);
});
