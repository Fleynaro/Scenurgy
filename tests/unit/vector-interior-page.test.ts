import { expect, it } from "vitest";
import { generatePage, type VectorMap } from "@scenurgy/generation-pack";

it("materializes connected modular shells and native furniture through the public interior page", async () => {
  const map: VectorMap = { version: 1, mode: "interior", seed: 13, features: [] };
  const results = await Promise.all(
    [
      { x: 0, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: -1 },
      { x: -1, z: -1 },
    ].map((page) => generatePage({ map, page, lod: 2 })),
  );
  expect(results.flatMap((p) => p.issues)).toEqual([]);
  const shapes = results.flatMap((p) => p.instances);
  expect(new Set(shapes.map((i) => i.id)).size).toBe(shapes.length);
  expect(shapes.some((i) => i.providerId.includes("levels"))).toBe(true);
  expect(
    shapes.some((i) => i.providerId.includes("furniture") || i.providerId.includes("interior")),
  ).toBe(true);
  expect(shapes.some((i) => i.meshes.some((m) => m.indices.length >= 36))).toBe(true);
});
