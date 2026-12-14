import { expect, it } from "vitest";
import { storyboardTimes } from "../../apps/client/gallery/motion/storyboard";

it("preserves uniform shots without markers and both endpoints with adjacent cues", () => {
  const uniform = Array.from({ length: 20 }, (_, i) => 3.6 * (i / 19));
  expect(storyboardTimes(3.6)).toEqual(uniform);
  expect(storyboardTimes(3.6, [{ time: 0.01 }, { time: 3.59 }])).toEqual(uniform);
});
it("captures short cues exactly, independently of declaration order and duplicate markers", () => {
  const events = [4.5, 4.6, 5.25, 4.75, 7.5, 7.5].map((time) => ({ time }));
  const times = storyboardTimes(19, events);
  expect(times).toHaveLength(20);
  expect(times[5]).toBe(4.75);
  expect(times[8]).toBe(7.5);
  expect(times).toEqual(storyboardTimes(19, events.reverse()));
  expect(new Set(times).size).toBe(20);
  expect(times).toEqual([...times].sort((a, b) => a - b));
});
