import { describe, it, expect } from "vitest";
import {
  createResolver,
  openVectorGeneration,
  type Need,
  type Context,
} from "@scenurgy/generation-pack";
const loop = (x1: number, z1: number, x2: number, z2: number) => [
  { x: x1, z: z1 },
  { x: x2, z: z1 },
  { x: x2, z: z2 },
  { x: x1, z: z2 },
];
const ward = (id: string, era: string, x1: number, x2: number, z1 = -290, z2 = 290) => ({
  kind: "area",
  role: "context",
  context: { era },
  id,
  points: loop(x1, z1, x2, z2),
});
const pin = (need: Need, x = -18, context?: Context) => ({
  id: "source-pin",
  kind: "point",
  role: "object",
  at: { x, z: 54 },
  need,
  ...(context && { context }),
});
const city = { kind: "area", role: "city", id: "host", points: loop(-240, -220, 240, 220) };
const core = { version: 1, mode: "exterior", seed: 314 };
const west = ward("old-west", "medieval", -290, 0);
const mixed = { ...core, context: { density: 0 }, features: [city, west] };
const near = { page: { x: -1, z: 0 }, lod: 0 } as const;
const far = { page: { x: -2, z: 0 }, lod: 2, horizon: true } as const;
const ask = { id: "one", seed: 9248, lod: 1 as const, context: { era: "medieval", scifi: 0.7 } };
const period = createResolver([], { domain: "exterior" });
describe("Eligible stock follows the occupied land", () => {
  it("keeps the gallery mixed, but requires affirmative offers in exterior planning", async () => {
    const business = { ...ask, classId: "commercial", providerId: "buildings.commercial" };
    expect((await createResolver()(business)).asset?.providerId).toBe(business.providerId);
    expect((await period(business)).issue).toMatchObject({ code: "conflict", source: ask.id });
    const resolve = createResolver(
      [
        {
          id: "custom",
          classes: ["building", "special"],
          build() {
            throw Error("Undeclared offer reached construction");
          },
        },
      ],
      { domain: "exterior" },
    );
    expect((await resolve({ ...ask, classId: "special" })).issue?.code).toBe("conflict");
    expect((await resolve({ ...ask, classId: "building", providerId: "custom" })).issue?.code).toBe(
      "conflict",
    );
    expect((await resolve({ ...ask, classId: "building" })).asset).toMatchObject({
      providerId: "buildings.houses",
      params: { modern: 0, industrial: 0, scifi: 0 },
    });
    for (const classId of ["bench", "street-light", "apartment"])
      expect((await period({ ...ask, classId })).issue?.code).toBe("conflict");
    for (const params of [{ annex: "garage" }, { scifi: 1 }, { modern: 1 }, { interior: true }])
      expect((await period({ ...ask, classId: "house", params })).issue?.source).toBe(ask.id);
    const trough = { ...ask, classId: "stock-trough" };
    expect((await period(trough)).asset?.params).toMatchObject({ basin: "stone", plumbing: false });
    expect((await period({ ...trough, params: { plumbing: true } })).issue?.code).toBe("conflict");
    expect((await period({ ...ask, classId: "draw-well" })).asset?.params).toMatchObject({
      stock: "wood",
    });
  });
  it("detects a thin internal strip, but allows the same modern building inside a valid nested district", async () => {
    const ribbon = ward("ribbon", "medieval", -14.01, -13.97, 44, 64);
    const home = pin({ classId: "house", params: { width: 12, depth: 11, modern: 1 } });
    const trial = (regions: ReturnType<typeof ward>[]) =>
      openVectorGeneration({ ...mixed, features: [city, ...regions, home] }).page(near);
    const clipped = await trial([ribbon]);
    expect(clipped.issues[0]?.source).toBe(home.id);
    expect(clipped.issues[0]?.message).toContain(ribbon.id);
    const court = ward("inner-court", "modern", -37, -4, 33, 76);
    const nested = await trial([west, court]);
    expect(nested.issues).toEqual([]);
    expect(nested.instances.find((i) => i.providerId === "buildings.houses")?.params?.modern).toBe(
      1,
    );
  }, 30000);
  it("rejects modern pins, their context overrides and sci-fi controls with authored provenance on both levels", async () => {
    for (const p of [
      pin({ classId: "building", providerId: "buildings.commercial" }),
      pin({ classId: "house", context: { era: "modern" } }),
      pin({ classId: "house" }, -18, { era: "modern" }),
      pin({ classId: "house" }, -18, { scifi: 1 }),
      pin({ classId: "house", context: { scifi: 1 } }),
      pin({ classId: "house", params: { scifi: 1 } }),
      pin({ classId: "house", params: { annex: "garage" } }),
    ]) {
      const run = openVectorGeneration({ ...mixed, features: [...mixed.features, p] });
      for (const job of [near, far]) {
        const result = await run.page(job);
        expect(result.instances).toHaveLength(0);
        expect(result.issues[0]?.source).toBe(p.id);
        expect(result.issues[0]?.message).toContain(west.id);
      }
    }
  }, 30000);
  it("checks full measured eaves instead of the pivot, without blocking the adjacent street", async () => {
    const east = { ...near, page: { x: 0, z: 0 } };
    const home = pin({ classId: "house", params: { width: 12, depth: 11 } }, 4);
    const shop = pin({ classId: "commercial" }, 36);
    const project = (p: typeof home) =>
      openVectorGeneration({ ...mixed, features: [...mixed.features, p] }).page(east);
    const obstructed = (await project(home)).issues[0];
    expect(obstructed?.message).toContain(west.id);
    expect(obstructed).toMatchObject({
      source: home.id,
      code: "conflict",
    });
    const legal = await project(shop);
    expect(legal.issues).toEqual([]);
    expect(legal.instances.some((i) => i.providerId === "buildings.commercial")).toBe(true);
  }, 30000);
  it("identifies the tram source even when only the outer trackbed overlaps the seam", async () => {
    const thin = ward("wall", "medieval", -5.01, -4.97, 4, 5);
    const rail = {
      kind: "line",
      role: "tram",
      width: 12,
      id: "track",
      points: [
        { x: -90, z: 0 },
        { x: 90, z: 0 },
      ],
    };
    const run = openVectorGeneration({ ...core, features: [thin, rail] });
    for (const job of [near, far]) {
      const result = await run.page(job);
      expect(result.issues[0]).toMatchObject({
        source: rail.id,
        code: "conflict",
      });
      expect(result.issues[0]?.message).toContain(thin.id);
      expect(result.instances).toHaveLength(0);
    }
  });
  it("keeps native modern stock in the east only and stone streets on the protected western half", async () => {
    const run = openVectorGeneration({
      ...core,
      features: [city, west],
      context: { era: "modern", density: 0.92, scifi: 1 },
    });
    const westPage = await run.page(near);
    const eastPage = await run.page({ ...near, page: { x: 0, z: 0 } });
    expect([...westPage.issues, ...eastPage.issues]).toEqual([]);
    expect(eastPage.instances.some((i) => i.classId === "commercial")).toBe(true);
    expect(eastPage.instances.some((i) => i.classId === "street-light")).toBe(true);
    expect(westPage.instances.some((i) => i.classId === "house")).toBe(true);
    const allowed = new Set([
      "house",
      "tavern",
      "shrub",
      "stock-trough",
      "draw-well",
      "road",
      "junction",
      "tree",
      "terrain",
      "grass",
      "rock",
    ]);
    expect(westPage.instances.map((i) => i.classId).filter((id) => !allowed.has(id))).toEqual([]);
    for (const i of westPage.instances) {
      if (i.providerId === "routes:network") expect(i.context?.era).toBe("medieval");
      if (i.providerId === "buildings.houses")
        expect(i.params).toMatchObject({ modern: 0, scifi: 0 });
    }
  }, 30000);
});
