import { survey } from "./forest-work";
import { expect, it } from "vitest";
import { solveSite, buildSiteGeometry, type SiteSample } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  shoulderSitePack,
  hillsideSitePack,
  seatedSitePack,
  siteSeed,
  hillsideIssue,
} from "@scenurgy/settlement-pack/specialists";
import { parseWorldSeed } from "@scenurgy/contracts";
import { shoulderLift, type CrownSector } from "@scenurgy/nature-pack/landscape";
import { surveyFoliage } from "./slope-evidence";

it("restores uphill room before refusing a steep hard forest pin", async () => {
  const samples: SiteSample[] = Array.from({ length: 9 }, (_, i) => ({
    at: [7 + (i % 3), 7 + Math.floor(i / 3)],
    layer: "height",
    value: i === 4 ? 0 : 1,
  }));
  samples.push({ at: [8, 8], layer: "forest", value: 1 });
  const current = await installSiteProviders([shoulderSitePack]);
  const before = await installSiteProviders([hillsideSitePack]);
  const baseline = await installSiteProviders([seatedSitePack]);
  for (const world of [7918353, 7918357]) {
    const seed = await siteSeed(parseWorldSeed(world), current.pin.version);
    const sketch = {
      size: 17,
      cellSize: 1,
      vegetation: 0.91,
      rivers: 1,
      lakes: 0,
      relief: 40,
      samples,
      style: { period: 0.2, richness: 0.3, hue: 77 },
      items: [],
      links: [],
    };
    const input = { seed, ...sketch };
    const original = solveSite(input, { stock: baseline.stock });
    if (original.kind !== "Witness") throw Error(original.detail);
    const prior = solveSite(input, { stock: before.stock });
    const next = solveSite(input, { stock: current.stock });

    const issue = hillsideIssue(original.plan, "sectors/v1");
    expect(prior).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
    expect(original.plan.tiles[8 + 8 * 17]).toMatchObject({ vegetation: 1, y: 0 });
    if (world === 7918353) {
      expect(next).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
      expect(issue).toMatchObject({ cause: "BuriedCrown", at: [8, 8], detail: "near" });
      await expect(survey(world, sketch, shoulderSitePack)).rejects.toThrow("Unsupported");
    } else {
      expect(issue).toBeUndefined();
      expect(next).toMatchObject({ kind: "Witness" });
      if (next.kind !== "Witness") throw Error(next.detail);
      expect(next.plan).toEqual(original.plan);
      const cold = await survey(world, sketch, shoulderSitePack);
      expect(cold.plan.tiles[8 + 8 * 17]).toMatchObject({ vegetation: 1, y: 0 });
    }
    for (const tier of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(original.plan, tier, 0, input.size, undefined, current.stock);
      const hit = surveyFoliage([{ mesh, offset: [0, 0] }], 1).get("8:8");
      if (!hit) throw Error("Lost the planted floor");
      if (issue?.cause === "BuriedCrown" && issue.detail === tier) {
        expect(hit.low).toBeLessThan(-0.2);
        expect(hit.low).toBeCloseTo(-issue.depth, 4);
      } else expect(hit.low).toBeGreaterThan(0.25);
    }
  }
}, 30000);
it("requires the directional assessment and the full supported terrain signal", async () => {
  const profile = shoulderSitePack.landscape;
  if (!hillsideSitePack.landscape) throw Error("Missing archived terrain");
  await expect(
    installSiteProviders([{ ...shoulderSitePack, landscape: hillsideSitePack.landscape }]),
  ).rejects.toThrow();
  if (!profile) throw Error("Missing raised woodland");
  for (const partial of [{ crownFit: 0.45 }, { contour: 0.25 }]) {
    await expect(
      installSiteProviders([{ ...shoulderSitePack, landscape: { ...profile, ...partial } }]),
    ).rejects.toThrow();
  }
  await expect(installSiteProviders([{ ...shoulderSitePack, assessments: [] }])).rejects.toThrow();
});
it("retains a positive vertical derivative and exact analytical gradients in every dry sector", () => {
  const fan: CrownSector = {
    x: 0,
    z: 0,
    above: 0,
    gain: 0.93,
    edges: [1.4, 0.52, 1.26, 0.79, 0, 0.46, 1.73, 0.21, 1.1],
  };
  const f = (x: number, y: number, z: number) => shoulderLift(fan, x, z, y, 7);
  const delta = 0.00001;
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      for (const a of [0.31, 0.72])
        for (const y of [0.16, 3.6, 6.9]) {
          const point = [i * a, y, j * 0.49] as const;
          const p = f(...point);
          if (!p) throw Error("Unmeasured sector");
          expect(p.yy).toBeGreaterThan(0);
          for (const [axis, v] of [p.xx, p.yy, p.zz].entries()) {
            const at = (h: number) => {
              const [x, y, z] = point;
              return (
                f(x + (axis === 0 ? h : 0), y + (axis === 1 ? h : 0), z + (axis === 2 ? h : 0))
                  ?.height ?? 0
              );
            };
            expect((at(delta) - at(-delta)) / (2 * delta)).toBeCloseTo(v, 6);
          }
        }
  expect(f(0.3, 0, 0.5)).toBeUndefined();
  expect(f(0.3, 7, 0.5)?.height).toBe(7);
});
