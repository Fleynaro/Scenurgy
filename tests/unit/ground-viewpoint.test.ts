import { describe, expect, it } from "vitest";
import { readGroundViewpoint } from "../../apps/client/world/checkpoint-slot";

/** Camera preferences share a bookmark with an archive, but malformed optional metadata
 * must never prevent the archive from being discovered or confer native support. */
describe("grounded observer bookmarks", () => {
  const base = { witness: "a".repeat(64), frame: "test:frame", yaw: Math.PI, pitch: 0 };
  it("copies the accepted centre before subsequent input can move it", () => {
    const centre = [1, 2, -3];
    const saved = readGroundViewpoint({ ...base, centre });
    centre[0] = 99;
    expect(saved?.centre).toEqual([1, 2, -3]);
    expect(Object.isFrozen(saved?.centre)).toBe(true);
  });
  it("ignores legacy absence and unusable optional camera metadata", () => {
    const valid = { ...base, centre: [1, 2, 3] };
    for (const bad of [
      undefined,
      null,
      { ...valid, frame: 3 },
      { ...valid, witness: "fake" },
      { ...valid, centre: [0, 0] },
      // IndexedDB structured clone preserves sparse arrays. An absent coordinate cannot become NaN.
      { ...valid, centre: new Array<number>(3) },
      { ...valid, centre: [1, Infinity, 2] },
      { ...valid, yaw: 7 },
      { ...valid, pitch: NaN },
    ])
      expect(readGroundViewpoint(bad)).toBeUndefined();
  });
});
