import { describe, expect, it } from "vitest";
import {
  cloudLayers,
  cloudTypes,
  daylight,
  observerVisibility,
  skyRanges,
} from "@scenurgy/atmosphere-pack";

describe("camera-local cloud immersion", () => {
  it("matches both edges of each layer, under an arbitrary datum and range", () => {
    expect(daylight.version).toBe(4);
    for (const clouds of cloudTypes) {
      for (const cloudBase of [100, 2317, 12000]) {
        for (const visibility of [15, 717, 100000]) {
          const p = daylight.prepare({ clouds, cover: 1, cloudBase, visibility }).parameters;
          const water = clouds !== "cirrus";
          const ice = clouds === "cirrus" || clouds === "mixed";
          for (const [height, present] of [
            [cloudBase, water],
            [cloudBase + cloudLayers.iceOffset, ice],
          ] as const) {
            const centre = observerVisibility(p, height);
            if (!present || visibility === 15) expect(centre).toBe(visibility);
            else expect(centre).toBeLessThan(visibility);
            if (present && height === cloudBase)
              expect(centre).toBeCloseTo(skyRanges.visibility[0], 9);
            let range = centre;
            for (const distance of [1, 13, 28, 45, cloudLayers.feather]) {
              const above = observerVisibility(p, height + distance);
              expect(observerVisibility(p, height - distance)).toBeCloseTo(above, 10);
              expect(above).toBeGreaterThanOrEqual(range);
              expect(above).toBeLessThanOrEqual(visibility);
              range = above;
            }
            expect(range).toBe(visibility);
          }
          expect(observerVisibility(p, -300)).toBe(visibility);
          expect(p.visibility).toBe(visibility);
        }
      }
    }
  });

  it("keeps sparse and high layers thinner without leaking the mist to another observer", () => {
    const field = daylight.prepare({ clouds: "mixed", cover: 1, cloudBase: 914 });
    const p = field.parameters;
    const before = field.sample(0);
    const near = observerVisibility(p, p.cloudBase);
    const high = observerVisibility(p, p.cloudBase + cloudLayers.iceOffset);
    expect(high).toBeGreaterThan(near);
    const sparse = observerVisibility({ ...p, cover: 0.14 }, p.cloudBase);
    expect(sparse).toBeGreaterThan(high);
    expect(observerVisibility({ ...p, cover: 0 }, p.cloudBase)).toBe(p.visibility);
    expect(observerVisibility(p, p.cloudBase + 1100)).toBe(p.visibility);
    expect(field.sample(0)).toEqual(before);
    for (const height of [NaN, Infinity, -Infinity])
      expect(() => observerVisibility(p, height)).toThrow();
  });
});
