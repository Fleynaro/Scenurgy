import { expect, it } from "vitest";
import {
  buildSiteGeometry,
  defaultSiteStock,
  siteStockRegistry,
  stockExtents,
  type SiteGeometry,
  type SitePlacement,
  type SitePlan,
  type SitePoint,
} from "@scenurgy/settlement-pack";

const quad: readonly SitePoint[] = [
  [-0, 0, 0],
  [2 / 7, 0, 0],
  [2 / 7, 1 / 3, 0],
  [-0, 1 / 3, 0],
];
const style = { period: 0.5, richness: 0.5, hue: 20 };
const item: SitePlacement = {
  id: "a",
  form: "rock",
  width: 1,
  depth: 1,
  floors: 1,
  style,
  at: [2, 2],
  turn: 0,
  y: 0,
  entrance: false,
  support: "land",
};
const rock = () => {
  const recipe = defaultSiteStock.form("rock");
  if (!recipe) throw Error("Missing base stone recipe");
  return recipe;
};

it("preserves precise bounds, signed coordinates, paint and material runs during both LOD readbacks", () => {
  const verified: SiteGeometry[] = [];
  const stock = siteStockRegistry([
    {
      ...rock(),
      build({ mesh, owner }) {
        mesh.face(owner, "skin", "stone", 0xffffff, quad);
        // A different material does not break the existing run in the stone draw.
        mesh.face(owner, "leaf", "leaf", 0xffffff, quad);
        const normal: SitePoint = [0, 0, 1];
        mesh.face(
          owner,
          "skin",
          "stone",
          0xffffff,
          quad,
          [normal, normal, normal, normal],
          [0xff0000, 0x00ff00, 0x0000ff, 0xffffff],
        );
        mesh.face(owner, "rind", "stone", 0xffffff, quad);
      },
      verify(_item, output) {
        verified.push(output);
        return true;
      },
    },
  ]);
  expect(stockExtents(item, 2, 8, undefined, stock)?.max).toEqual([2 / 7, 1 / 3, 0]);
  expect(verified.map(({ detail }) => detail)).toEqual(["near", "far"]);
  for (const output of verified) {
    expect(output.bounds.max).toEqual([2 / 7, 1 / 3, 0]);
    expect(Object.is(output.bounds.min[0], -0)).toBe(true);
    expect(output.batches.map(({ material }) => material)).toEqual(["stone", "leaf"]);
    const [stone] = output.batches;
    if (!stone) throw Error("Missing original stone draw");
    expect(Object.is(stone.positions[0], -0)).toBe(true);
    expect(stone.positions[3]).toBe(Math.fround(2 / 7));
    expect(Array.from(stone.indices)).toEqual([
      0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11,
    ]);
    expect(Array.from(stone.colors.slice(16, 32))).toEqual([
      1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1,
    ]);
    expect(stone.parts).toEqual([
      { owner: "a", part: "skin", firstFace: 0, faceCount: 4 },
      { owner: "a", part: "rind", firstFace: 4, faceCount: 2 },
    ]);
  }
});

it("resumes a small page at the first uncommitted polygon and preserves the material run", () => {
  const stock = siteStockRegistry([
    {
      ...rock(),
      build(frame) {
        for (let i = 0; i < 30; i++) frame.face("skin", "stone", 0xffffff, ...quad);
      },
    },
  ]);
  const plan: SitePlan = {
    size: 5,
    cellSize: 2,
    style,
    seed: 8,
    placed: [item],
    tiles: Array.from({ length: 25 }, () => ({
      y: 0,
      water: false,
      road: false,
      bridge: false,
      vegetation: 0,
      rock: 0,
      excluded: false,
    })),
    rivers: [],
    lakes: [],
  };
  const page = (firstSurface: number) =>
    buildSiteGeometry(
      plan,
      "far",
      2,
      3,
      { firstSurface, maxBytes: 4096, finitePositions: true },
      stock,
    );
  const first = page(0);
  if (first.nextSurface === undefined)
    throw Error("Expected a continuation on this tight transfer");
  const slices = [first];
  for (let cursor = first.nextSurface; ; ) {
    if (slices.length > 4) throw Error("A detached row did not converge within its page budget");
    const next = page(cursor);
    slices.push(next);
    if (next.nextSurface === undefined) break;
    expect(next.nextSurface).toBeGreaterThan(cursor);
    cursor = next.nextSurface;
  }
  const resident = (output: SiteGeometry) =>
    output.batches.flatMap(({ parts }) => parts.filter(({ owner }) => owner === "a"));
  const runs = slices.flatMap(resident);
  expect(runs.length).toBeGreaterThan(1);
  expect(runs.every(({ owner, part }) => owner === "a" && part === "skin")).toBe(true);
  expect(runs.reduce((count, part) => count + part.faceCount, 0)).toBe(60);
  expect(resident(buildSiteGeometry(plan, "far", 2, 3, undefined, stock))[0]?.faceCount).toBe(60);
});
