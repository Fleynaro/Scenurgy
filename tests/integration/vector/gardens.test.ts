import { describe, expect, it } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import {
  frontages,
  routeProviders,
  streets,
  garden,
  plans,
  groundUse,
  openUse,
  gardenStock,
  relative,
} from "@scenurgy/generation-pack/urban";
import { examples } from "../../../apps/client/generation/examples";

const layout = examples[0]?.map;
if (!layout) throw Error("Missing populated exterior");
const p = (x: number, z: number) => ({ x, z });
const map: VectorMap = {
  ...layout,
  features: [
    {
      id: "hook",
      kind: "area",
      role: "city",
      points: [
        p(-480, -420),
        p(512, -420),
        p(512, 490),
        p(384, 490),
        p(384, 160),
        p(256, 160),
        p(256, 490),
        p(-480, 490),
      ],
    },
  ],
};
const surface = surfaceFor(map);
const epsilon = 1e-7;
const intersect = (a: number, w: number, b: number, d: number) =>
  Math.min(a + w / 2, b + d / 2) - Math.max(a - w / 2, b - d / 2);

describe("Land use and physical approaches", () => {
  it("follows the signed, concave edge instead of the bounding box and clamps outside the taper", () => {
    const values = [96, 144, 176, 208, 239, 256, 272, 288].map((x) =>
      surface.urbanityAt(p(x, 299)),
    );
    expect(values[0]).toBe(1);
    expect(values.at(-1)).toBe(0);
    expect(values[5]).toBeLessThan(0.12);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeLessThan(Number(values[i - 1]));
    expect(surface.urbanityAt(p(256, 48))).toBeGreaterThan(0.9);
    expect(surface.urbanityAt(p(256 - epsilon, 299))).toBeCloseTo(
      surface.urbanityAt(p(256 + epsilon, 299)),
      7,
    );
  });
  it("covers each plot exactly once and leaves a connected, traversable approach", () => {
    for (const plan of plans)
      for (const [width, depth] of [
        [21, 19],
        [27.43, 24.35],
        [42, 37],
      ] as const) {
        const cells = garden(plan, width, depth);
        expect(cells.reduce((a, c) => a + c.width * c.depth, 0)).toBeCloseTo(width * depth, 6);
        const access = cells.filter((c) => c.use === "gate" || c.use === "path");
        const reached = new Set(
          access.filter((c) => Math.abs(c.z + c.depth / 2 - depth / 2) < epsilon),
        );
        const test = (a: (typeof cells)[number], b: (typeof cells)[number]) => {
          const x = intersect(a.x, a.width, b.x, b.width),
            z = intersect(a.z, a.depth, b.z, b.depth);
          return Math.min(x, z) >= -epsilon && Math.max(x, z) >= 1.9;
        };
        for (const c of cells) {
          expect(Math.abs(c.x) + c.width / 2).toBeLessThanOrEqual(width / 2 + epsilon);
          expect(Math.abs(c.z) + c.depth / 2).toBeLessThanOrEqual(depth / 2 + epsilon);
          expect(Math.min(c.width, c.depth)).toBeGreaterThan(0);
          for (const b of cells)
            if (c !== b && intersect(c.x, c.width, b.x, b.width) > epsilon)
              expect(intersect(c.z, c.depth, b.z, b.depth)).toBeLessThanOrEqual(epsilon);
        }
        for (const a of reached) for (const b of access) if (test(a, b)) reached.add(b);
        expect(reached.size).toBeGreaterThan(0);
        expect(reached.size).toBe(access.length);
        for (const focus of cells.filter((c) => c.use === "rest" || c.use === "focus"))
          expect(access.some((path) => test(path, focus))).toBe(true);
      }
  });
  it("selects different programs by use; preserves paths and gates across page cuts", () => {
    const outcomes = new Set<string>(),
      approaches = new Set<string>();
    const known = new Map<string, string>(),
      returns = new Map<string, string>();
    const resolve = createResolver(routeProviders);
    const ground = surfaceFor(layout);
    for (const x of [-2, -1, 0, 1])
      for (const z of [-1, 0, 1]) {
        const input = {
          page: p(x, z),
          bounds: pageBounds(p(x, z)),
          map: layout,
          contextAt: () => layout.context ?? {},
          resolve,
          reservations: [],
          lod: 1 as const,
        };
        const lots = frontages(streets(input, ground), input, ground);
        for (const lot of lots) {
          for (const use of ["commercial", "apartment", "house", "industrial"]) {
            const purpose = groundUse(lot, use, layout.seed);
            approaches.add(purpose);
            if (use === "house") expect(purpose).toBe("private");
            if (use === "industrial") expect(purpose).toBe("service");
            if (["retail", "hospitality"].includes(purpose))
              expect(lot.kerbReach > 0 && !lot.court && !lot.exposed).toBeTruthy();
          }
          for (const link of lot.returns) {
            expect(lot.court && (lot.station === 0 || lot.station === lot.count - 1)).toBe(true);
            const local = relative(lot.at, lot.yaw, link.at);
            expect(Math.abs(local.x)).toBeCloseTo((lot.pavingWidth + link.width) / 2, 6);
            expect(local.z).toBeCloseTo((lot.depth + link.depth) / 2, 6);
            expect(link.depth).toBeGreaterThanOrEqual(1.9);
            if (returns.has(link.id)) expect(returns.get(link.id)).toBe(JSON.stringify(link));
            returns.set(link.id, JSON.stringify(link));
          }
          const plan = openUse(lot, layout.seed);
          if (!plan) continue;
          outcomes.add(plan);
          const sites = gardenStock(lot, plan, layout.seed, 0.23);
          const signature = JSON.stringify([plan, sites]);
          if (known.has(lot.id)) expect(known.get(lot.id)).toBe(signature);
          known.set(lot.id, signature);
          for (const slot of sites) {
            const here = relative(lot.at, lot.yaw, slot.at);
            for (const cell of garden(plan, lot.pavingWidth, lot.depth).filter(
              (c) => c.use === "gate" || c.use === "path",
            ))
              if (intersect(cell.x, cell.width, here.x, slot.width) > epsilon)
                expect(intersect(cell.z, cell.depth, here.z, slot.depth)).toBeLessThanOrEqual(
                  epsilon,
                );
          }
        }
      }
    expect(returns.size).toBeGreaterThan(0);
    expect(approaches).toEqual(new Set(["lobby", "private", "retail", "hospitality", "service"]));
    expect(outcomes).toEqual(new Set(["pocket", "square", "walk", "play"]));
  });
  it("joins a skew street along both outer corners without moving the inner seam", async () => {
    const resolve = createResolver(routeProviders);
    for (const side of [-1, 1])
      for (const skew of [-0.55, 0.32])
        for (const lod of [0, 1, 2] as const) {
          const result = await resolve({
            classId: "public-paving",
            id: "skew",
            seed: 321,
            lod,
            params: { width: 2.75, depth: 1.9, rise: 0.23, skew, side },
          });
          const positions = result.asset?.meshes[0]?.positions;
          if (!positions) throw Error("No return geometry");
          let top = 0;
          for (let i = 0; i < positions.length; i += 3) {
            const x = side * Number(positions[i]),
              y = Number(positions[i + 1]),
              z = Number(positions[i + 2]);
            expect(Math.abs(z)).toBeCloseTo(1.9 / 2, 6);
            if (x < 0) expect(x).toBeCloseTo(-2.75 / 2, 6);
            else expect(x).toBeCloseTo(2.75 / 2 - (skew * z < 0 ? Math.abs(skew) : 0), 6);
            top = Math.max(top, y);
          }
          expect(top).toBeCloseTo(0.23, 6);
        }
  });
  it("keeps planted plots and fences stable across LOD; never puts a tower on a park", async () => {
    const simulate = async (lod: 1 | 2) => {
      const session = openVectorGeneration(layout);
      const result = await session.page({ page: p(0, 0), lod });
      expect(result.issues).toEqual([]);
      const parks = result.instances.filter((i) =>
        ["pocket", "square", "walk", "play"].includes(String(i.params?.layout)),
      );
      expect(parks.length).toBeGreaterThan(0);
      for (const item of parks) {
        expect(item.meshes.some((m) => m.material === "garden-soil")).toBe(true);
        expect(result.instances.some((i) => i.id === item.id.slice(0, -7))).toBe(false);
      }
      return result.instances
        .filter((i) => i.source && (i.id.includes(":garden:") || i.params?.layout))
        .map(({ at, yaw, id, classId }) => ({ at, yaw, id, classId }));
    };
    expect(await simulate(2)).toEqual(await simulate(1));
  }, 30000);
});
