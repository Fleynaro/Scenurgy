import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { Cell, SiteDetail, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  frontierSide,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { hillsideSitePack, shoulderSitePack } from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { fingerprint } from "./wet-rim";
import { preserved } from "./slope-range";

/** @param s - Cold reopened site. @returns The authoritative exterior,
 * including exactly the relief and growth edition that created the site. */
function frontier(s: Awaited<ReturnType<typeof survey>>) {
  const f = planSiteFrontier(s.request, s.plan, s.kit.stock, s.kit);
  if (f.kind !== "Planned") throw Error("Missing signed survey");
  return f;
}

/** @param f - Recovered survey. @returns Nine adjacent addresses at one
 * river outlet. No intervening stations are visited or cached. */
function square(f: SiteFrontier): Cell[] {
  const port = f.ports.find((p) => p.kind === "river");
  if (!port) throw Error("No through water");
  const d = 91037;
  const pos = (i: 0 | 1) => Math.floor((port.at[i] + port.out[i] * d) / frontierSide);
  return Array.from({ length: 9 }, (_, i) => [
    pos(0) + (i % 3) - 1,
    pos(1) + Math.floor(i / 3) - 1,
  ]);
}
/** @param f - Verified source. @param cell - Requested page. @param tier - Native projection.
 * @returns Complete geometry. An interior or missing block is not a cheap sample. */
function build(f: SiteFrontier, cell: Cell, tier: SiteDetail) {
  const mesh = buildFrontierBlock(f, cell, tier).geometry;
  if (!mesh) throw Error("Missing signed page");
  return mesh;
}

/** @param mesh - Actual signed near or far output. @param field - Same
 * address space. @returns Counts for the whole mix, including grass and
 * trees immediately next to wet stations. A water-only page or a forest
 * control without a shore would not stress both growth laws. */
function stats(mesh: SiteGeometry, field: SiteFrontier) {
  const plants = new Set<string>();
  let trees = 0,
    grass = 0,
    water = 0,
    bankTrees = 0,
    bankGrass = 0,
    faces = 0,
    lo = Infinity,
    hi = -Infinity;
  for (const batch of mesh.batches) {
    faces += batch.indices.length / 3;
    if (batch.material === "water") water += batch.indices.length / 3;
    for (const p of batch.parts) {
      if (p.part === "ground") {
        const start = 3 * p.firstFace;
        for (let j = start; j < start + 3 * p.faceCount; j++) {
          const y = Number(batch.positions[3 * Number(batch.indices[j]) + 1]);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
      }
      if (!p.part.startsWith("plant:")) continue;
      const [, a, b, form] = p.part.split(":");
      if (!a || !b || !form) throw Error("Missing signed vegetation address");
      const key = a + ":" + b;
      if (plants.has(key)) continue;
      plants.add(key);
      if (form === "shrub") continue;
      const x = Number(a),
        z = Number(b);
      if (field.sample(x, z).water) throw Error("Wet plant station");
      const bank =
        field.sample(x - 1, z).water ||
        field.sample(x + 1, z).water ||
        field.sample(x, z - 1).water ||
        field.sample(x, z + 1).water;
      if (form === "tuft") {
        grass++;
        if (bank) bankGrass++;
      } else {
        trees++;
        if (bank) bankTrees++;
      }
    }
  }
  return { trees, grass, water, bankTrees, bankGrass, faces, relief: hi - lo };
}

/** @param xs - Positive odd number of paired observations.
 * @returns Middle sample, without ordering away the original pairings. */
function median(xs: number[]) {
  return Number(xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)]);
}

/** @param before - Earlier installed growth. @param current - Directional growth.
 * @param cells - Shared work list. @param tier - One independent optical LOD.
 * Timing is opt-in. Each lap builds the same nine complete pages; hash
 * oracles and setup stay outside the interval. Report process CPU (including
 * GC), not frame latency, transport, native cooking or a mobile gate. */
function compare(before: SiteFrontier, current: SiteFrontier, cells: Cell[], tier: SiteDetail) {
  const lap = (f: SiteFrontier) => {
    let size = 0;
    const at = process.cpuUsage();
    for (const cell of cells)
      for (const batch of build(f, cell, tier).batches) size += batch.indices.length;
    const diff = process.cpuUsage(at);
    return { size, cost: (diff.user + diff.system) / cells.length / 1000 };
  };
  const a: number[] = [],
    b: number[] = [],
    delta: number[] = [];
  for (let i = -5; i < 13; i++) {
    const first = lap(i % 2 ? before : current),
      second = lap(i % 2 ? current : before);
    const old = i % 2 ? first : second,
      next = i % 2 ? second : first;
    expect(old.size).toBeGreaterThan(0);
    expect(next.size).toBe(old.size);
    if (i >= 0) {
      a.push(old.cost);
      b.push(next.cost);
      delta.push(next.cost / old.cost);
    }
  }
  console.info("Signed CPU ms/page", tier, {
    hillside: median(a),
    shoulder: median(b),
    pairedRatio: median(delta),
    pairs: a.length,
  });
}

// Fingerprints were recorded on the original unoptimised 1.10 and 1.11
// readers. Include actual indexed geometry, pigment and optical part runs.
it.each([
  {
    seed: 906733,
    cellSize: 3.48,
    relief: 37.9,
    near: [
      "455b30651136b09adb7ca4d6684a4b608e5e39b1941a07c88fcd74baac8211c1",
      "72e3fd1e5317bcf0072028ece96a73f92ad093c19bd2e66dd90a4a4dd0c29f23",
    ],
    far: [
      "172fe193c4bb1b083f3b0abe380bb03582b5468db3b3000786a3d690e9945851",
      "624e034e0fe6cdc21ddf57d256efc11872858d3848d6e994e10c3bb56567a7a6",
    ],
  },
  {
    seed: 2557793,
    cellSize: 2.37,
    relief: 34.06,
    near: [
      "93d83a2e25052dd296ed2b75d3b926ec1c8d2c00e6aa95f4b7f70425d3ddd75d",
      "ccbf40dcbb2912b9e69860563a6724faf9769d38f3417e4d323657163a6a90e3",
    ],
    far: [
      "988df0084f6f23b5c524dfaf3243be3d066fa0f2b56445aedb6a22046905ea30",
      "3e8ebfb5f8bf322858c5ddbb90e6d45aebff66406733e8166a4c78402a6ccb88",
    ],
  },
])(
  "retains cold outlet and planted signed shoulders at $seed",
  async (row) => {
    const { seed, cellSize, relief } = row;
    const brief = {
      size: 21,
      cellSize,
      relief,
      vegetation: 0.97,
      rivers: 1,
      lakes: 0,
      items: [],
      links: [],
      samples: [],
      style: { period: 0.19, richness: 0.64, hue: 65 },
    };
    const old = await survey(seed, brief, hillsideSitePack),
      fresh = await survey(seed, brief, shoulderSitePack);
    const f = frontier(old),
      g = frontier(fresh),
      cells = square(f);
    expect(old.plan).toEqual(fresh.plan);
    expect(square(g)).toEqual(cells);
    for (const tier of ["near", "far"] as const) {
      const previous = createHash("sha256"),
        current = createHash("sha256");
      const rows = [];
      for (const cell of cells) {
        const a = build(f, cell, tier),
          b = build(g, cell, tier);
        preserved(a, b);
        previous.update(fingerprint(a));
        current.update(fingerprint(b));
        const cover = stats(b, g);
        expect(cover).toEqual(stats(a, f));
        rows.push(cover);
      }
      expect([previous.digest("hex"), current.digest("hex")]).toEqual(row[tier]);
      expect(rows.reduce((s, c) => s + c.trees, 0)).toBeGreaterThan(250);
      expect(rows.reduce((s, c) => s + c.grass, 0)).toBeGreaterThan(90);
      expect(rows.some((c) => c.water && c.bankGrass)).toBe(true);
      expect(rows.some((c) => c.water && c.bankTrees)).toBe(true);
      expect(rows.some((c) => !c.water && c.relief > 25 && c.trees > 30)).toBe(true);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") compare(f, g, cells, tier);
    }
  },
  60000,
);
