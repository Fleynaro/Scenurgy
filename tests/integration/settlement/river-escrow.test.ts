import { it, assert, expect } from "vitest";
import type { SiteSample, Cell } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  frontierSide as side,
} from "@scenurgy/settlement-pack/frontier";
import {
  bendSitePack,
  screenedBankSitePack,
  installSiteProviders,
  restoreSite,
  regionalSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { fingerprint } from "./wet-rim";
import { bendWindow } from "./bend-window";
/** The broad water survey admits a crossing of the frame only at the
 * two requested mouths, not a particular exterior course or bank. The
 * second outlet is an independent dry approach through the same face.
 * @param rotated - Transpose the entire survey including the dry arm.
 * @param x - Transverse stream station. @param road - Dry station.
 * @param pitch - Physical survey pitch, in metres.
 * @returns Input to the ordinary public survey. */
function watershed(rotated: boolean, x: number, road: number, pitch: number) {
  const n = 31,
    at = (u: number, v: number): Cell => (rotated ? [v, u] : [u, v]),
    samples: SiteSample[] = [];
  for (let i = 0; i < n; i++)
    for (const j of [0, n - 1]) {
      samples.push({ at: at(i, j), layer: "water", value: 0 });
      if (i > 0 && i !== n - 1 && i !== x) samples.push({ at: at(j, i), layer: "water", value: 0 });
    }
  for (let d = 0; d <= 3; d++) samples.push({ at: at(d, road), layer: "road", value: 1 });
  return {
    size: n,
    cellSize: pitch,
    relief: 36.8,
    rivers: 1,
    lakes: 0,
    vegetation: 0.23,
    style: { period: 0.62, hue: 97, richness: 0.42 },
    items: [],
    links: [],
    samples,
  };
}
const cases = [
  {
    turned: false,
    seed: 496861,
    x: 9,
    road: 22,
    pitch: 4.25,
    q: [-90221, 8],
    sign: 1,
    archived: "9f430da3c940739493a4147c0f7dbca2e9f29716f1ba32a5aebf48f268d76108",
  },
  {
    turned: true,
    seed: 499609,
    x: 15,
    road: 2,
    pitch: 5.25,
    q: [14, -90320],
    sign: 1,
    archived: "6fc65cf835351dadef7c23b13e55ae40e81c7b057506c9383aa743ce78f569a7",
  },
] as const;

async function compare(seed: number, brief: Parameters<typeof survey>[1], regional = false) {
  const extra = regional ? [regionalSitePack] : [];
  const old = await survey(seed, brief, bendSitePack, extra),
    now = await survey(seed, brief, screenedBankSitePack, extra);
  expect(old.plan).toEqual(now.plan);
  expect(old.contact).toBe(now.contact);
  for (const lod of ["near", "far"] as const)
    expect(fingerprint(old[lod].mesh)).toBe(fingerprint(now[lod].mesh));
  const source = (t: typeof old) => {
    const f = planSiteFrontier(t.request, t.plan, t.kit.stock, t.kit);
    assert(f.kind === "Planned");
    return f;
  };
  const a = source(old),
    b = source(now);
  expect(a.ports).toEqual(b.ports);
  assert(a.ports.some((p) => p.kind === "road"));
  return { old, now, a, b };
}

for (const { seed, turned, x, road, pitch, q, sign, archived } of cases)
  it(
    "keeps distant bank freeboard without touching a disjoint road: " + String(seed),
    async () => {
      const { old, now, a, b } = await compare(seed, watershed(turned, x, road, pitch));
      expect(old.kit.metadata.lock).toBe(
        "af8bcaf7c6a1732da3dca6cbba325ef61fb0dd5b1f986b6440b4b377c50275dc",
      );
      expect(now.kit.metadata.lock).toBe(
        "60d93eb3f72da31b3a3550bcb7ed27962505e319d57938a3030b205f906b8758",
      );
      await expect(restoreSite(old.cold, undefined, now.kit)).rejects.toThrow();
      const wet = a.sample(q[0] + sign, q[1] + sign),
        dry = a.sample(q[0], q[1]),
        raised = b.sample(q[0], q[1]);
      assert(wet.water && !dry.water && !dry.road && wet.y - dry.y > 0.4);
      expect(raised).toEqual({ ...dry, y: wet.y + 0.07 });
      // Independent first-ring oracle. No guide noise, lane lookup, or page
      // formulas. Include the protected join, a signed cut and both banks.
      const at = (u: number, v: number): Cell => (turned ? [v, u] : [u, v]);
      const depth = q[turned ? 1 : 0];
      let repairs = 0;
      for (const origin of [-1, depth + 34])
        for (let u = origin; u > origin - 72; u--)
          for (let v = x - 4; v <= x + 4; v++) {
            const p = at(u, v),
              before = a.sample(...p);
            let floor = before.y;
            if (!before.water && u < -2)
              for (let dx = -1; dx <= 1; dx++)
                for (let dz = -1; dz <= 1; dz++) {
                  const t = a.sample(p[0] + dx, p[1] + dz);
                  if (t.water && t.y > 0) floor = Math.max(floor, t.y + 0.07);
                }
            expect(b.sample(...p)).toEqual({ ...before, y: floor });
            if (floor > before.y) repairs++;
          }
      expect(repairs).toBeGreaterThan(0);
      const before = await bendWindow(old, a, q, sign, raised.y);
      const after = await bendWindow(now, b, q, sign, dry.y);
      expect(before.archive).toBe(archived);
      expect(before.area).toBeGreaterThan(1);
      expect(after.area).toBe(0);
      expect(after.archive).not.toBe(archived);
      expect(after.streetPages).toBeGreaterThan(0);
      expect(after.roadProbes).toBeGreaterThan(5);
      for (const k of [
        "streets",
        "streetPages",
        "roadProbes",
        "sheet",
        "wetProbes",
        "intervals",
        "peak",
      ] as const)
        expect(after[k]).toBe(before[k]);
      const open = (s: typeof before) =>
        s.section.map((p) => (p.part === "water" || p.part === "shallows" ? p : null));
      expect(open(after)).toEqual(open(before));
      expect(before.section[0]?.y).toBeLessThan(-0.4);
      expect(after.section[0]?.y).toBeCloseTo(0.07, 5);
      expect(after.section.every((p) => p.y > -1e-5)).toBe(true);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("River grade", {
          seed,
          repairs,
          before: { ...before, section: undefined },
          after: { ...after, section: undefined },
        });
    },
    42000,
  );

it("retains every overlapping road and stream page at both detail tiers", async () => {
  for (const { seed, turned, x, road, pitch, q, sign } of [
    { seed: 496887, turned: false, x: 9, road: 16, pitch: 4.25, q: [-90211, 8], sign: 1 },
    { seed: 498903, turned: true, x: 15, road: 8, pitch: 5.25, q: [16, -90269], sign: -1 },
  ] as const) {
    const { a, b } = await compare(seed, watershed(turned, x, road, pitch));
    const dry = a.sample(q[0], q[1]),
      wet = a.sample(q[0] + sign, q[1] + sign);
    assert(!dry.water && wet.water && wet.y - dry.y > 0.4);
    expect(b.sample(q[0], q[1])).toEqual(dry);
    let wetPages = 0,
      dryPages = 0;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        for (const tier of ["near", "far"] as const) {
          const cell: Cell = [Math.floor(q[0] / side) + i, Math.floor(q[1] / side) + j];
          const left = buildFrontierBlock(a, cell, tier).geometry,
            right = buildFrontierBlock(b, cell, tier).geometry;
          assert(left && right);
          if (left.batches.some((p) => p.material === "water")) wetPages++;
          if (left.batches.some((p) => p.parts.some((p) => p.part === "path"))) dryPages++;
          expect(fingerprint(left)).toBe(fingerprint(right));
        }
    expect(Math.min(wetPages, dryPages)).toBeGreaterThan(4);
  }
}, 21000);

it("does not apply the new authority to a commissioned exterior or a mismatched shoulder", async () => {
  const q: Cell = [-87434, 8];
  const { a, b, now } = await compare(
    496835,
    {
      ...watershed(false, 9, 22, 4.5),
      relief: 38.55,
      style: { period: 0.05, hue: 120, richness: 0.6 },
      vegetation: 0.17,
      frontages: [
        { id: "quay", type: "site:House", count: [1, 1], min: [-87456, 16], end: [-87416, 26] },
      ],
    },
    true,
  );
  expect(now.plan.districts).toHaveLength(1);
  expect(b.sample(q[0], q[1])).toEqual(a.sample(q[0], q[1]));
  const patio = now.plan.districts?.[0]?.item.at;
  assert(patio);
  for (const point of [patio, q] as const) {
    const cell: Cell = [Math.floor(point[0] / side), Math.floor(point[1] / side)];
    const before = buildFrontierBlock(a, cell).geometry,
      after = buildFrontierBlock(b, cell).geometry;
    assert(before && after);
    expect(fingerprint(before)).toBe(fingerprint(after));
  }
  const profile = screenedBankSitePack.landscape;
  assert(profile);
  await expect(
    installSiteProviders([
      { ...screenedBankSitePack, landscape: { ...profile, drainage: "headwaters/v1" } },
    ]),
  ).rejects.toThrow("Invalid site terrain contract");
}, 18000);
