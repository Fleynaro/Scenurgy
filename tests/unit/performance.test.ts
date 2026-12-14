import { expect, it } from "vitest";
import { FrameWindow } from "../../apps/client/diagnostics/performance-probe";

it("bounds retained timing samples without dropping the lifetime count", () => {
  const window = new FrameWindow(3);
  expect(window.snapshot()).toEqual({ count: 0, windowSize: 0, meanMs: 0, meanFps: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 });
  // The first timestamp is an origin, not a zero-duration frame.
  window.record(100);
  window.record(110);
  window.record(130);
  window.record(160);
  window.record(200);
  expect(window.snapshot()).toEqual({ count: 4, windowSize: 3, meanMs: 30, meanFps: 100 / 3, p95Ms: 40, p99Ms: 40, maxMs: 40 });
  expect(() => { window.record(199); }).toThrow(RangeError);
  expect(() => { window.record(NaN); }).toThrow(RangeError);
  expect(() => new FrameWindow(0)).toThrow(RangeError);
  expect(() => new FrameWindow(4097)).toThrow(RangeError);
});


it("handles a same-timestamp sample without returning an infinite frame rate", () => {
  const window = new FrameWindow();
  window.record(10);
  window.record(10);
  expect(window.snapshot()).toMatchObject({ count: 1, meanMs: 0, meanFps: 0, p99Ms: 0 });
});
