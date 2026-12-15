import { generatePage, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { expect, it } from "vitest";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

function range(r: number): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed: 51719,
    context: { density: 0.95 },
    features: [
      {
        kind: "area",
        role: "mountain",
        id: "ridge",
        points: [
          { x: -r, z: -r },
          { x: r, z: -r },
          { x: r, z: r },
          { x: -r, z: r },
        ],
      },
    ],
  };
}

it("builds a broad massif without scaling a narrow hill to its summit height", () => {
  const wide = surfaceFor(range(1280)),
    hill = surfaceFor(range(100));
  const core: number[] = [],
    margin: number[] = [],
    hilltop: number[] = [];
  for (let x = -1248; x <= 1248; x += 32)
    for (let z = -1248; z <= 1248; z += 32) {
      const d = Math.max(Math.abs(x), Math.abs(z));
      const y = wide.knot(x, z).y;
      if (d <= 860) core.push(y);
      if (d >= 1216) margin.push(y);
      if (d < 100) hilltop.push(hill.knot(x, z).y);
    }
  expect(Math.max(...core)).toBeGreaterThan(140);
  expect(Math.min(...core)).toBeLessThan(64);
  expect(Math.max(...margin)).toBeLessThan(75);
  expect(Math.max(...hilltop)).toBeLessThan(75);
  expect(Math.max(...hilltop)).toBeGreaterThan(22);
  expect(core.filter((y) => y > 140).length).toBeLessThan(core.length / 2);
});

it("keeps the irregular lagoon in the original region as a freshwater depression", () => {
  const region = urbanExamples.find((example) => example.map.seed === 51719)?.map;
  if (!region) throw new Error("Sierra Coast preset missing");
  const s = surfaceFor(region);
  for (const p of [
    { x: 0, z: -128 },
    { x: 12, z: 194 },
    { x: 285, z: 48 },
  ]) {
    expect(s.waterAt(p)).toBe(0);
    expect(s.seaDistance(p)).toBeGreaterThan(50);
  }
  for (const p of [
    { x: 416, z: 60 },
    { x: 324, z: 500 },
    { x: 480, z: 312 },
  ]) {
    expect(s.groundAt(p)).toBeGreaterThan(0);
  }
});

it("plants mineral cohorts instead of repeated rust-orange boulders on steep terrain", async () => {
  const result = await generatePage({ map: range(1280), page: { x: 0, z: 0 }, lod: 1 });
  expect(result.issues).toEqual([]);
  const sites = result.instances.filter((i) => i.classId === "rock");
  expect(sites.length).toBeGreaterThan(5);
  expect(new Set(sites.map((i) => i.params?.base)).size).toBeGreaterThan(1);
  expect(new Set(sites.map((i) => i.meshes[0]?.positions.buffer)).size).toBeLessThanOrEqual(4);
  for (const site of sites) {
    const rgb = Number(site.params?.base);
    expect(Math.abs((rgb >> 16) - (rgb & 255))).toBeLessThan(35);
    expect(Number(site.params?.burial)).toBeGreaterThan(0.4);
  }
});
