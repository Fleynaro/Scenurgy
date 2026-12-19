import { expect, it } from "vitest";
import { buildWalkUpWorld } from "@scenurgy/russia-pack/urban";
import type { ResolveRequest } from "../../../asset-packs/generation/contracts";
import { dice } from "../../../asset-packs/generation/core/geometry";
import { design } from "../../../asset-packs/generation/resolver/regional-stock";

const request: ResolveRequest = {
  id: "panel-upkeep-fixture", classId: "apartment", providerId: "russia.khrushchyovka",
  seed: 30691, lod: 1, maxWidth: 31, maxDepth: 21, frontage: "private",
  context: { region: "russia", era: "modern", density: 0.66, cost: 0.38 },
};

it("overlaps local upkeep across Russian districts without rewriting the old American profile", () => {
  for (const form of ["walk-up", "lift-slab"] as const) {
    const low: number[] = [], high: number[] = [];
    for (let i = 0; i < 192; i++) {
      const seed = request.seed + 113 * i;
      const r = { ...request, seed };
      const cold = { ...r.context, snow: 0.8, wetness: 1 };
      const coat = (cost: number) => design({ ...r, context: { ...r.context, cost } }, form);
      const poor = coat(0.08), rich = coat(0.92);
      low.push(Number(poor.wear)); high.push(Number(rich.wear));
      expect(poor.age).toBe(rich.age);
      expect(design({ ...r, context: { ...cold, cost: 0.08 } }, form)).toMatchObject({
        wear: poor.wear, age: poor.age, grime: poor.grime,
      });

      const sample = (k: string) => dice(seed, form + ":" + k);
      const age = Math.round((0.27 + 0.61 * sample("patina")) * 100) / 100;
      const wear = Math.round((0.06 + (1 - 0.08) * 0.45 + 0.17 * sample("upkeep")) * 100) / 100;
      const grime = Math.round((wear * 0.7 + age * 0.21) * 100) / 100;
      for (const context of [
        { ...r.context, region: "american" as const, cost: 0.08 },
        { era: "modern", cost: 0.08 },
        { ...r.context, era: "medieval", cost: 0.08 },
      ]) expect(design({ ...r, context }, form)).toMatchObject({ wear, age, grime });
      const road = { ...r.context, cost: 0.08, roadWear: 1, wetness: 1 };
      expect(design({ ...r, context: road }, form)).toMatchObject({
        wear: poor.wear, age: poor.age, grime: poor.grime,
      });
    }
    expect(Math.min(...low)).toBeLessThan(0.18);
    expect(Math.max(...high)).toBeGreaterThan(0.43);
    expect(Math.max(...low)).toBeGreaterThan(Math.min(...high));
    expect(Math.max(...high)).toBeGreaterThan(Math.min(...low));
  }
  for (const form of ["masonry-block","parish"] as const) {
    const actual = design(request, form);
    const cost = request.context!.cost!;
    const sample = (key: string) => dice(request.seed, form + ":" + key);
    const age = Math.round((0.27 + 0.61 * sample("patina")) * 100) / 100;
    const wear = Math.round((0.06 + (1 - cost) * 0.45 + 0.17 * sample("upkeep")) * 100) / 100;
    const grime = Math.round((wear * 0.7 + age * 0.21) * 100) / 100;
    expect(actual).toMatchObject({ age, wear, grime });
  }
});


it("a clean inexpensive house and worn affluent house both reach the real concrete finish", async () => {
  const enrolled = (cost: number) => Array.from({ length: 192 }, (_,i) => {
    const seed = request.seed + 113 * i;
    const context = { ...request.context, cost };
    return { seed, values: design({ ...request, seed, context }, "walk-up") };
  });
  const maintained = enrolled(0.08).find(p => Number(p.values.wear) < 0.18 && Number(p.values.grime) < 0.29);
  const weathered = enrolled(0.92).find(p => Number(p.values.wear) > 0.43 && Number(p.values.grime) > 0.36);
  expect(maintained).toBeDefined();
  expect(weathered).toBeDefined();

  // Resolve actual address conditions, then replay both on one real building
  // shell. Geometry, materials, colorway and placement are not substitutes for
  // a maintenance difference. The mount test does not simulate a whole city.
  const geometry = {
    ...design(request, "walk-up"), endWindows: 0, mottling: 0.30, courses: 4,
    finish: "concrete", endFinish: "concrete",
  } as const;
  function condition(p: NonNullable<typeof maintained>) {
    return { ...geometry, wear: Number(p.values.wear), age: Number(p.values.age), grime: Number(p.values.grime) };
  }
  const [clean, worn] = await Promise.all([
    buildWalkUpWorld(condition(maintained!), 76438, true, true),
    buildWalkUpWorld(condition(weathered!), 76438, true, true),
  ]);
  expect(worn.meshes).toHaveLength(clean.meshes.length);
  for (const [i, a] of clean.meshes.entries()) {
    const b = worn.meshes[i]!;
    expect(b.part).toBe(a.part);
    expect(b.positions).toEqual(a.positions);
    expect(b.indices).toEqual(a.indices);
  }
  const wall = clean.meshes.findIndex(m => m.part === "beam");
  const a=clean.meshes[wall]!, b=worn.meshes[wall]!;
  expect(a.stock).toBe("concrete");
  expect(b.stock).toBe(a.stock);
  expect(b.surfaceMap).toBeUndefined();
  expect((b.weathering ?? 0)-(a.weathering ?? 0)).toBeGreaterThan(0.10);
  expect(b.colors).not.toEqual(a.colors);
  console.info("native walk-up maintenance", JSON.stringify({
    cheapClean: { seed: maintained!.seed, wear: maintained!.values.wear, grime: maintained!.values.grime, weathering: a.weathering },
    affluentWorn: { seed: weathered!.seed, wear: weathered!.values.wear, grime: weathered!.values.grime, weathering: b.weathering },
    sharedDraws:clean.meshes.length,stock:a.stock,indices: a.indices.length,
  }));
});
