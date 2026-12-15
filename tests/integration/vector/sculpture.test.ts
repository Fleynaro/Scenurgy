import { expect, it } from "vitest";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import { relative, gardenStock, routeProviders } from "@scenurgy/generation-pack/urban";
const lot: Parameters<typeof gardenStock>[0] = {
  id: "front",
  source: "avenue",
  context: { urbanDetail: 1 },
  at: { x: -128.7, z: 254.3 },
  yaw: 0.543,
  roadWidth: 18,
  width: 30,
  depth: 30,
  verge: 4.75,
  pavingWidth: 31,
  kerbReach: 0.3,
  density: 0.8,
  station: 0,
  count: 1,
  block: -9,
  corridor: "commercial",
  centerScore: 0.77,
  urbanity: 1,
  returns: [],
  bounds: pageBounds({ x: -2, z: 1 }),
  village: false,
  exposed: false,
  court: false,
};

it("reserves a civic figure distinct from spires and beds, not a walking actor", async () => {
  const make = createResolver(routeProviders);
  const stock = (detail: number, seed: number) =>
    gardenStock({ ...lot, context: { urbanDetail: detail } }, "square", seed, 0.23);
  const square = Array.from({ length: 48 }, (_, seed) => stock(1, seed));
  const seed = square.findIndex((items) =>
    items.some((slot) => slot.options[0]?.classId === "statue"),
  );
  const slots = square[seed];
  const figure = slots?.find((slot) => slot.options[0]?.classId === "statue");
  if (!slots || !figure) throw Error("No sculpture");
  expect(figure.options[1]?.classId).toBe("memorial");
  expect(stock(0, seed).some((slot) => slot.options[0]?.classId === "statue")).toBe(false);
  const beds = slots.filter((slot) => slot.id.includes(":offering."));
  expect(beds).toHaveLength(2);
  for (const bed of beds) {
    expect(Math.abs(relative(lot.at, lot.yaw, bed.at).x)).toBeGreaterThan(
      (figure.width + bed.width) / 2,
    );
  }
  for (const slot of [figure, ...beds]) {
    const opt = slot.options[0];
    if (!opt) throw Error("Missing civic stock");
    for (const lod of [0, 1, 2] as const) {
      const result = await make({ ...opt, id: slot.id, seed, lod, streetside: "square" });
      if (result.issue) throw Error(result.issue.message);
      const { min, max } = result.asset;
      const rotated = slot.turn !== 0;
      expect(2 * Math.max(Math.abs(min.x), Math.abs(max.x))).toBeLessThanOrEqual(
        (rotated ? slot.depth : slot.width) + 0.0001,
      );
      expect(2 * Math.max(Math.abs(min.z), Math.abs(max.z))).toBeLessThanOrEqual(
        (rotated ? slot.width : slot.depth) + 0.0001,
      );
    }
  }
});
