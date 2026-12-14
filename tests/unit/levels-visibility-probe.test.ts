import { expect, it } from "vitest";
import { levelApertureProbe } from "../../apps/client/player/capabilities/levels/interaction-optics";

const aperture = {
  at: [2, 0, 4],
  yaw: Math.PI / 2,
  width: 3.5,
  height: 2.8,
  profile: "square",
  via: "test",
} as const;

it("projects finite rotated apertures from the real eye into only their admitted sight cone", () => {
  const front = levelApertureProbe({ origin: [2, 1.6, 0], forward: [0, 0, 1] }, aperture);
  const back = levelApertureProbe({ origin: [2, 1.6, 7], forward: [0, 0, -1] }, aperture);
  expect(front?.to[2]).toBeGreaterThan(4);
  expect(back?.to[2]).toBeLessThan(4);
  expect(front?.cell.min[2]).toBeCloseTo(-0.001);
  expect(front?.cell.max[2]).toBeGreaterThan(front?.to[2] ?? 0);
  expect(
    levelApertureProbe({ origin: [2, 1.6, 0], forward: [0, 0, -1] }, aperture),
  ).toBeUndefined();
  expect(
    levelApertureProbe({ origin: [2, 1.6, -30], forward: [0, 0, 1] }, aperture),
  ).toBeUndefined();
  expect(levelApertureProbe({ origin: [2, 1.6, 4], forward: [0, 0, 1] }, aperture)).toBeUndefined();
});

it("declines malformed eyes and checks the angle independently of ray magnitude", () => {
  expect(levelApertureProbe({ origin: [2, NaN, 0], forward: [0, 0, 1] }, aperture)).toBeUndefined();
  expect(
    levelApertureProbe({ origin: [2, 1.6, 0], forward: [0, 0, Infinity] }, aperture),
  ).toBeUndefined();
  expect(levelApertureProbe({ origin: [2, 1.6, 0], forward: [0, 0, 0] }, aperture)).toBeUndefined();
  expect(
    levelApertureProbe({ origin: [2, 1.6, 0], forward: [-100, 0, 1] }, aperture),
  ).toBeUndefined();
  expect(levelApertureProbe({ origin: [2, 1.6, 0], forward: [0, 0, 0.1] }, aperture)).toBeDefined();
});
