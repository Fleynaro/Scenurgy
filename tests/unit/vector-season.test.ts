import { expect, it } from "vitest";
import {
  snowCover,
  snowyRoof,
} from "../../asset-packs/generation/terrain/season";

it("separates winter coverage from site wind and shade instead of recolouring every roof equally", () => {
  for (const resistance of [0.12, 0.5, 0.82]) {
    expect(snowCover(0, resistance)).toBe(0);
    expect(snowCover(1, resistance)).toBe(1);
  }
  expect(snowCover(0.48, 0.31)).toBeGreaterThan(snowCover(0.48, 0.49));
  expect(snowCover(0.48, 0.78)).toBe(0);
  expect(snowCover(0.65, 0.49)).toBeGreaterThan(snowCover(0.48, 0.49));
  expect(snowyRoof(0x583712, 0)).toBe(0x583712);
  expect(snowyRoof(0x583712, 1)).not.toBe(0xffffff);
  expect(snowyRoof(0x583712, 1)).toBeGreaterThan(snowyRoof(0x583712, 0.4));
});
