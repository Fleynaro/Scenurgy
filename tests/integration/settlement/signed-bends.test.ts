import { it, assert, expect } from "vitest";
import { solveSite, type Cell, type SiteSample, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  buildFrontierBlock,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import {
  shoreSitePack,
  bendSitePack,
  installSiteProviders,
  regionalSitePack,
  tributarySitePack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { springScope } from "./tributary-fixture";
import { survey } from "./forest-work";
import { fingerprint } from "./wet-rim";
import { bendWindow } from "./bend-window";

type Trial = Awaited<ReturnType<typeof survey>>;

const source = (t: Trial) => {
  const field = planSiteFrontier(t.request, t.plan, t.kit.stock, t.kit);
  assert(field.kind === "Planned");
  return field;
};

/** @param turned - Change both flow and neighbour axes.
 * @param x - Transverse terminal. @param cellSize - Pitch in metres.
 * @returns A closed authored perimeter except for two facing outlets.
 * The author supplies no exterior height, bend profile or station. */
function fixed(turned: boolean, x: number, cellSize: number) {
  const n = 31,
    relief = 38.55;
  const at = (u: number, v: number): Cell => (turned ? [v, u] : [u, v]),
    samples: SiteSample[] = [];
  for (let i = 0; i < n; i++)
    for (const j of [0, n - 1]) {
      samples.push({ at: at(i, j), layer: "water", value: 0 });
      if (i > 0 && i !== n - 1 && i !== x) samples.push({ at: at(j, i), layer: "water", value: 0 });
    }
  return {
    size: n,
    cellSize,
    relief,
    rivers: 1,
    lakes: 0,
    vegetation: 0.17,
    style: { period: 0.05, hue: 120, richness: 0.6 },
    items: [],
    links: [],
    samples,
  };
}

for (const [turned, seed, x, pitch, q, sign] of [
  [false, 496835, 9, 4.5, [-87434, 8], 1],
  [true, 499604, 14, 7.25, [16, -87450], -1],
] as const) {
  it(
    "keeps real wet stamps open over a repaired " +
      (turned ? "Z" : "X") +
      " bend in either arrival order",
    async () => {
      const brief = fixed(turned, x, pitch);
      const old = await survey(seed, brief, shoreSitePack),
        next = await survey(seed, brief, bendSitePack);
      expect(old.kit.metadata.lock).toBe(
        "78e1d046d99b5eb6be391da79fb219743b960f5bf17f2eb97322cba1c506aec8",
      );
      expect(next.kit.metadata.lock).not.toBe(old.kit.metadata.lock);
      await expect(restoreSite(old.cold, undefined, next.kit)).rejects.toThrow();
      expect(next.plan).toEqual(old.plan);
      expect(next.contact).toBe(old.contact);
      for (const level of ["near", "far"] as const)
        expect(fingerprint(next[level].mesh)).toBe(fingerprint(old[level].mesh));
      const a = source(old),
        b = source(next);
      expect(b.ports).toEqual(a.ports);
      const dry = a.sample(q[0], q[1]),
        now = b.sample(q[0], q[1]);
      const wet = a.sample(q[0] + sign, q[1] + sign);
      expect(wet.water).toBe(true);
      expect(a.sample(q[0] + sign, q[1]).water || a.sample(q[0], q[1] + sign).water).toBe(false);
      expect(wet.y - dry.y).toBeGreaterThan(0.6);
      expect(now.y - wet.y).toBeCloseTo(0.07, 10);
      const before = await bendWindow(old, a, q, sign, now.y);
      const after = await bendWindow(next, b, q, sign, dry.y);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("Signed bend", JSON.stringify({ seed, before, after }));
      const wetProfile = (p: typeof before) =>
        p.section.map((s) => (s.part === "water" || s.part === "shallows" ? s : null));
      expect(wetProfile(after)).toEqual(wetProfile(before));
      expect(after.section.slice(0, 65).every((s) => s.y > 0.04)).toBe(true);
      expect(before.archive).toBe(
        turned
          ? "9cba049a71759cba6fb8bb59832db981c6d1e5c4c2025b5c450910cad928b064:1fc3cd05fa7c48f32471650a86cd553877216a6e0593ad748ed2e63fc2ff478c"
          : "2665054b4f45cbb8341aae76e00cb518b224f0f2feee57935a8cfaa2694ac9d7:3639f90db38a203a54250d54d3dc3c65bb1f032d7a6937f1eca68794f56792ec",
      );
      expect(after.peak).toBe(before.peak);
      expect(after.archive).not.toBe(before.archive);
      expect(after.sheet).toBe(before.sheet);
      expect(after.wetProbes).toBe(before.wetProbes);
      expect(after.intervals).toBe(before.intervals);
      expect(before.area).toBeGreaterThan(1);
      expect(after.area).toBe(0);
    },
    30000,
  );
}

it("does not borrow an old spring grant or accept an ungraded collar", async () => {
  const spring = tributarySitePack(springScope(false));
  await installSiteProviders([shoreSitePack, regionalSitePack, spring]);
  await expect(installSiteProviders([bendSitePack, regionalSitePack, spring])).rejects.toThrow(
    /tributar/,
  );
  const profile = bendSitePack.landscape;
  assert(profile);
  await expect(
    installSiteProviders([{ ...bendSitePack, landscape: { ...profile, shoulder: "upland/v1" } }]),
  ).rejects.toThrow("Invalid site terrain contract");
});

it("measures the whole wet neighbourhood, including the outer quadrant, without moving any wet stamp", async () => {
  const old = await installSiteProviders([shoreSitePack]),
    next = await installSiteProviders([bendSitePack]);
  let corrections = 0,
    corner = 0;
  for (const [seed, inlet, pitch, turned] of [
    [481681, 1, 1.125, false],
    [978817, 29, 3, true],
    [402701, 22, 6.375, true],
  ] as const) {
    const request = { seed, ...fixed(turned, inlet, pitch) };
    const w = solveSite(request, { stock: old.stock });
    assert(w.kind === "Witness");
    const a = planSiteFrontier(request, w.plan, old.stock),
      b = planSiteFrontier(request, w.plan, next.stock);
    assert(a.kind === "Planned" && b.kind === "Planned");
    // No lane or envelope formula here: measure every actual neighbour
    // in a short strip on both ends, including stations outside both axes.
    const before = (u: number, v: number) => (turned ? a.sample(v, u) : a.sample(u, v));
    for (const sign of [-1, 1])
      for (const first of [1, 71382])
        for (let depth = first; depth < first + 64; depth++) {
          const u = sign === 1 ? request.size - 1 + depth : -depth;
          for (let v = inlet - 4; v <= inlet + 4; v++) {
            const p = before(u, v),
              q = turned ? b.sample(v, u) : b.sample(u, v);
            let floor = p.y;
            if (!p.water && depth > 2)
              for (let i = u - 1; i <= u + 1; i++)
                for (let j = v - 1; j <= v + 1; j++) {
                  const neighbour = before(i, j);
                  if (neighbour.water && neighbour.y > 0)
                    floor = Math.max(
                      floor,
                      Math.min(request.relief, neighbour.y + Math.min(0.07, 0.032 * pitch)),
                    );
                }
            if (floor > p.y) {
              corrections++;
              if (v < 0 || v >= request.size) corner++;
            }
            expect(q).toEqual({ ...p, y: floor });
          }
        }
  }
  expect(corrections).toBeGreaterThan(4);
  expect(corner).toBeGreaterThan(0);
});

it("keeps a real road outlet and its signed frontage on the prior measured terrain", async () => {
  const brief: SiteSketch = {
    ...fixed(false, 9, 4.5),
    courses: [
      {
        id: "towpath",
        layer: "road",
        vertices: [
          [0, 22],
          [3, 22],
        ],
      },
    ],
    frontages: [
      { id: "quay", type: "site:House", count: [1, 1], min: [-87456, 16], end: [-87416, 26] },
    ],
  };
  const old = await survey(496835, brief, shoreSitePack, [regionalSitePack]),
    next = await survey(496835, brief, bendSitePack, [regionalSitePack]);
  const a = source(old),
    b = source(next);
  expect(b.ports.some((p) => p.kind === "road")).toBe(true);
  expect(b.ports).toEqual(a.ports);
  const home = next.plan.districts?.[0]?.item;
  assert(home);
  expect(next.plan.districts).toEqual(old.plan.districts);
  for (const station of [home.at, [-87434, 8] as const, [-87432, 22] as const]) {
    const page: Cell = [
      Math.floor(station[0] / frontierSide),
      Math.floor(station[1] / frontierSide),
    ];
    for (const lod of ["near", "far"] as const) {
      const before = buildFrontierBlock(a, page, lod).geometry,
        after = buildFrontierBlock(b, page, lod).geometry;
      assert(before && after);
      expect(fingerprint(after)).toBe(fingerprint(before));
    }
  }
}, 15000);
