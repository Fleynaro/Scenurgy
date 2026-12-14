import { Telemetry } from "@scenurgy/telemetry";
import { expect, it } from "vitest";
import { streamDetail } from "../../apps/client/rendering/detail-stream";
import type { DetailSlot } from "../../apps/client/rendering/detail-stream";

/**
 * @param densities - Mutable test camera inputs. Low values request the cheaper representation.
 * @returns Two-phase transport and a counted resource ledger, independent of WebGL timing.
 * The fake transport deliberately ignores cancellation, as a late worker message can.
 */
function harness(...densities: number[]) {
  const telemetry = new Telemetry("detail.test", false);
  const calls: {
    owner: number;
    level: number;
    signal: AbortSignal;
    resolve: (value: number) => void;
  }[] = [];
  const releases: number[] = [];
  const uploads: number[] = [];
  let live = densities.length,
    peak = live,
    wakes = 0;
  const state = { invalid: false, fail: false };
  const slots: DetailSlot<number>[] = densities.map((_, owner) => ({
    source: {
      current: () => !state.invalid,
      levels: [0, 1].map((level) => ({
        level,
        deviation: level * 0.04,
        maxBytes: 400 - level * 100,
        maxTriangles: 20 - level * 5,
        exactParts: [],
        ports: [],
      })),
      load: (level, signal) =>
        new Promise<number>((resolve) => {
          calls.push({ owner, level, signal, resolve });
        }),
    },
    densities: () => [densities[owner] ?? Infinity],
    level: 0,
    upload: (value) => {
      uploads.push(value);
      if (state.fail) throw Error("Upload rolled back");
      peak = Math.max(peak, ++live);
      return () => {
        live--;
        releases.push(value);
      };
    },
    release: () => {
      live--;
      releases.push(-1 - owner);
    },
  }));
  const stream = streamDetail(
    slots,
    () => {
      wakes++;
    },
    telemetry,
    {},
  );
  return {
    stream,
    calls,
    uploads,
    releases,
    slots,
    densities,
    state,
    telemetry,
    stats: () => ({ live, peak, wakes }),
  };
}

it("reserves one replacement, stages between frames and waits for the new paint before readiness", async () => {
  const h = harness(10, 10);
  expect(h.stream.painted()).toBe(false);
  expect(h.calls).toHaveLength(1);
  h.calls[0]?.resolve(7);
  await Promise.resolve();
  expect(h.uploads).toEqual([]);
  expect(h.stream.painted()).toBe(false);
  expect(h.releases).toEqual([-1]);
  // No second GPU install can be hidden inside the first frame.
  expect(h.calls).toHaveLength(1);
  expect(h.stream.painted()).toBe(false);
  h.calls[1]?.resolve(8);
  await Promise.resolve();
  expect(h.stream.painted()).toBe(false);
  expect(h.stream.painted()).toBe(true);
  expect(h.slots.map((slot) => slot.level)).toEqual([1, 1]);
  expect(h.stats()).toMatchObject({ live: 2, peak: 3 });
  h.stream.dispose();
  h.stream.dispose();
  expect(h.stats().live).toBe(0);
  expect(h.releases).toEqual([-1, -2, 7, 8]);
  await h.telemetry.shutdown();
});

it("redirects a flight to an earlier owner on the final camera event and rejects delayed replies", async () => {
  const h = harness(100, 10);
  h.stream.painted();
  expect(h.calls[0]?.owner).toBe(1);
  h.densities.splice(0, 2, 10, 100);
  // A naive single pass skips owner zero while one is busy, then cancels
  // one and never wakes again if the camera has already stopped moving.
  h.stream.painted();
  expect(h.calls[0]?.signal.aborted).toBe(true);
  expect(h.calls[1]?.owner).toBe(0);
  h.calls[0]?.resolve(31);
  await Promise.resolve();
  expect(h.stats().wakes).toBe(0);
  h.calls[1]?.resolve(32);
  await Promise.resolve();
  // Simulate a binding/topology change after the transfer but before upload.
  h.state.invalid = true;
  expect(h.stream.painted()).toBe(false);
  expect(h.uploads).toEqual([]);
  expect(h.releases).toEqual([]);
  h.state.invalid = false;
  h.stream.painted();
  h.stream.dispose();
  expect(h.calls[2]?.signal.aborted).toBe(true);
  h.calls[2]?.resolve(33);
  await Promise.resolve();
  expect(h.stream.painted()).toBe(false);
  expect(h.uploads).toEqual([]);
  expect(h.stats().live).toBe(0);
  await h.telemetry.shutdown();
});

it("retains installed ownership on upload failure without scheduling a hot retry loop", async () => {
  const h = harness(10);
  h.state.fail = true;
  h.stream.painted();
  h.calls[0]?.resolve(8);
  await Promise.resolve();
  for (let i = 0; i < 10; i++) expect(h.stream.painted()).toBe(false);
  expect(h.calls).toHaveLength(1);
  expect(h.releases).toEqual([]);
  expect(h.slots[0]?.level).toBe(0);
  // A different demand permits recovery and a later deliberate retry.
  h.densities[0] = 100;
  expect(h.stream.painted()).toBe(true);
  h.state.fail = false;
  h.densities[0] = 10;
  h.stream.painted();
  expect(h.calls).toHaveLength(2);
  h.stream.dispose();
  h.calls[1]?.resolve(9);
  await Promise.resolve();
  expect(h.releases).toEqual([-1]);
  expect(h.stats().live).toBe(0);
  await h.telemetry.shutdown();
});
