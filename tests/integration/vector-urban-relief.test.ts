import { expect, it } from "vitest";
import type { Area, VectorMap } from "@scenurgy/generation-pack";
import {
  LandSurface,
  Landscape,
} from "../../asset-packs/generation/terrain/fields";

const ring = (x: number, z: number, radius: number) => [
  { x: x - radius, z: z - radius },
  { x: x + radius, z: z - radius },
  { x: x + radius, z: z + radius },
  { x: x - radius, z: z + radius },
];
const town: Area = {
  id: "hills",
  kind: "area",
  role: "city",
  points: ring(0, 0, 520),
  context: { density: 0.49 },
};
const sketch: VectorMap = {
  version: 1,
  seed: 909,
  mode: "exterior",
  features: [town],
};

/** Compare actual queried terrain instead of assuming a green colour denotes height. */
it("builds deterministic gentle hills only when a low-rise map opts in", () => {
  const plain = new LandSurface(new Landscape(sketch));
  const sloped = new LandSurface(
    new Landscape({ ...sketch, context: { urbanRelief: 1 } }),
  );
  const disabled = new LandSurface(
    new Landscape({ ...sketch, context: { urbanRelief: 0 } }),
  );
  const samples = Array.from({ length: 20 }, (_, i) => ({
    x: i * 16 - 152,
    z: 80,
  }));
  const elevations = samples.map(sloped.groundAt);
  expect(Math.max(...elevations) - Math.min(...elevations)).toBeGreaterThan(
    0.7,
  );
  expect(samples.map(disabled.groundAt)).toEqual(samples.map(plain.groundAt));
  for (const p of samples) {
    expect(sloped.urbanLiftAt(p)).toBeCloseTo(
      sloped.groundAt(p) - plain.groundAt(p),
      2,
    );
    expect(
      Math.abs(sloped.groundAt({ x: p.x + 4, z: p.z }) - sloped.groundAt(p)),
    ).toBeLessThan(0.2);
  }
  const fresh = new LandSurface(
    new Landscape({ ...sketch, context: { urbanRelief: 1 } }),
  );
  expect(samples.toReversed().map(fresh.groundAt)).toEqual(
    elevations.toReversed(),
  );
});

it("retains flat datum on major corridors, dense stock and protected shore", () => {
  const wet: Area = {
    id: "firth",
    kind: "area",
    role: "sea",
    points: ring(510, 0, 400),
  };
  const avenue = {
    id: "freeway",
    kind: "line",
    role: "road",
    width: 22,
    points: [
      { x: -700, z: -100 },
      { x: 700, z: -100 },
    ],
  } as const;
  const built = new LandSurface(
    new Landscape({
      ...sketch,
      context: { urbanRelief: 1 },
      features: [town, wet, avenue],
    }),
  );
  expect(built.urbanLiftAt({ x: -180, z: -98 })).toBe(0);
  expect(built.urbanLiftAt({ x: 490, z: 202 })).toBe(0);
  expect(built.urbanLiftAt({ x: 535, z: 202 })).toBe(0);
  const dense = new LandSurface(
    new Landscape({
      ...sketch,
      context: { urbanRelief: 1 },
      features: [{ ...town, context: { density: 0.92 } }],
    }),
  );
  expect(dense.urbanLiftAt({ x: -180, z: 150 })).toBe(0);
});
