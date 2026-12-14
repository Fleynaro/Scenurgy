import { expect, it } from "vitest";
import { validateMap, LIMITS } from "@scenurgy/generation-pack/authoring";
import { terrainOptions } from "../../../apps/client/games/terrain-options";
import type { WindowRequest } from "../../../apps/client/generation/gateway";

it("offers exterior map data, not a car-specific synthetic test surface", () => {
  const worlds = terrainOptions();
  expect(worlds.map((p) => p.name)).toEqual(["City", "Forest", "Field"]);
  for (const { world } of worlds) {
    expect(validateMap(world.map).issues).toEqual([]);
    expect(world.map.mode).toBe("exterior");
    expect(world.radius).toBe(1);
    expect(world.lod).toBe(1);
  }
  expect(worlds.slice(1).map((p) => p.world.map.features.map((f) => f.role))).toEqual([
    ["forest"],
    ["field"],
  ]);
});

it("keeps a hand-drawn far-away focus and time and reserves a 3×3 collision window", () => {
  const source: WindowRequest = {
    center: { x: -1392, z: 77 },
    hour: 9,
    lod: 2,
    radius: 0,
    horizon: 3,
    map: { version: 1, mode: "exterior", seed: 90421, features: [] },
  };
  expect(terrainOptions(source)[0]?.world).toEqual({ ...source, radius: 1, lod: 1 });
  expect(source.lod).toBe(2);
  expect(source.radius).toBe(0);
  expect(() => terrainOptions({ ...source, center: { x: LIMITS.pageIndex, z: 0 } })).toThrow();
});
