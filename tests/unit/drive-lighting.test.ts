import { describe, expect, it } from "vitest";
import {
  checkedLighting,
  lightingPresets,
  sameLighting,
  shadowEdge,
  skyDarkness,
} from "../../apps/client/games/drive/lighting";

describe("independent drive lighting", () => {
  it("normalizes absent and out-of-range values without preserving bad controls", () => {
    expect(checkedLighting(undefined)).toEqual(lightingPresets.natural);
    expect(checkedLighting({ exposure: NaN, contrast: Infinity, sun: 10, haze: -2 })).toEqual({
      ...lightingPresets.natural,
      sun: 1.75,
      haze: 0,
    });
  });

  it("maps preferences to supported bounded power-of-two maps", () => {
    expect(shadowEdge("off", 1024, 8192)).toBe(1);
    expect(shadowEdge("auto", 512, 4096)).toBe(512);
    expect(shadowEdge("2048", 512, 1500)).toBe(1024);
  });

  it("compares controls by value and keeps night selection independent of exposure", () => {
    expect(sameLighting(undefined, lightingPresets.natural)).toBe(true);
    expect(sameLighting(lightingPresets.natural, lightingPresets.film)).toBe(false);
    expect([1.25, 1, 0.5, 0, undefined].map(skyDarkness)).toEqual([0, 0, 0.5, 1, 0]);
  });
});
