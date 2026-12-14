import { surveyPigment } from "./survey-pigment";
import { it, assert, expect } from "vitest";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  frontierSide as side,
  frontierHalo,
  supportsValleyCourse,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  installSiteProviders,
  districtSitePack,
  restoreSite,
  thicketSitePack,
  valleySitePack,
} from "@scenurgy/settlement-pack/specialists";
import { frontierReply } from "../../../apps/client/compute/site/packet";
import { survey } from "./forest-work";
import { bendWindow } from "./bend-window";
import { watershed } from "./watershed";
import { fingerprint } from "./wet-rim";

const trials = [
  {
    seed: 428379,
    pitch: 4.625,
    turned: false,
    d: 90266,
    old: 18,
    fresh: 22,
    reliefSaved: 4.38386747,
    q: [-90264, 19],
    prior:
      "7d058eaeb9de59eb5596627f4cd8453d163eb581cc7ef5d4df0e8cef5b8beb57:476f9afe13e5e82485d10a9f7f6825ca727fb7b368c41e7c19d03399cfea92d4",
  },
  {
    seed: 193571,
    pitch: 4.375,
    turned: true,
    d: 90206,
    old: 16,
    fresh: 18,
    reliefSaved: 3.75143331,
    q: [16, -90204],
    prior:
      "92b2c2bf2a8cffa22aede7e6788fa10ab64db64d1d052a92ce25924c79b7bb99:3de4a15357d22cc9681bdd2dd0ec057c3143bd6091d2912dbe7c1d4294b2e810",
  },
] as const;
const brief = (cellSize: number): SiteSketch => ({
  size: 31,
  cellSize,
  relief: 35.75,
  rivers: 1,
  lakes: 0,
  vegetation: 0.2,
  style: { period: 0.15, hue: 103, richness: 0.77 },
  items: [],
  links: [],
  samples: [],
});
const open = (t: Awaited<ReturnType<typeof survey>>) => {
  const field = planSiteFrontier(t.request, t.plan, t.kit.stock, t.kit);
  assert(field.kind === "Planned");
  return field;
};

// Remove one triangle along the independently expected wet leg. Keep
// both terminal stamps, their heights, allocated streams and valid part
// coverage. A no-contact ray or an endpoint check would both still pass.
function removeLeg(field: SiteFrontier, turned: boolean, station: Cell) {
  const cell: Cell = [Math.floor(station[0] / side), Math.floor(station[1] / side)];
  const block = buildFrontierBlock(field, cell);
  frontierReply(block, field, cell);
  const mesh = block.geometry;
  assert(mesh);
  const u = turned ? 0 : 1;
  const x = Math.fround((station[u] - (cell[u] + 0.5) * side + 0.5) * field.plan.cellSize);
  const v = turned ? 1 : 0,
    y = Math.fround((station[v] - (cell[v] + 0.5) * side) * field.plan.cellSize);
  for (const b of mesh.batches) {
    if (b.material !== "water") continue;
    const at = (i: number, j: number) => Number(b.positions[3 * Number(b.indices[i]) + 2 * j]);
    // A wet leg has either a vertex or a full edge across the halfway point.
    for (let i = 0; i < b.indices.length; i += 3)
      for (let e = 0; e < 3; e++) {
        const a = i + e,
          d = i + ((e + 1) % 3);
        if (
          at(a, u) !== x ||
          at(d, u) !== x ||
          at(a, v) === at(d, v) ||
          (at(a, v) - y) * (at(d, v) - y) > 0
        )
          continue;
        const del = i / 3;
        const parts = b.parts
          .map((p) => ({
            ...p,
            firstFace: p.firstFace - Number(p.firstFace > del),
            faceCount: p.faceCount - Number(p.firstFace <= del && del < p.firstFace + p.faceCount),
          }))
          .filter((p) => p.faceCount);
        const clipped = { ...b, parts, indices: b.indices.filter((_, j) => j < i || j >= i + 3) };
        const bad = {
          cell,
          geometry: {
            ...mesh,
            batches: mesh.batches.map((batch) => (batch === b ? clipped : batch)),
          },
        };
        expect(() => frontierReply(bad, field, cell)).toThrow("Broken signed valley section");
        return;
      }
  }
  throw Error("Expected an indexed river leg");
}

for (const v of trials)
  it(
    "takes a bounded lower saddle without changing the head: " + String(v.seed),
    async () => {
      const input = brief(v.pitch);
      const old = await survey(v.seed, input, thicketSitePack),
        now = await survey(v.seed, input, valleySitePack);
      const a = open(old),
        b = open(now);
      expect(a.valleyCourse).toBeUndefined();
      expect(b.valleyCourse).toBe("guides/v1");
      expect(old.kit.metadata.lock).toBe(
        "8ebd15c4b433e55b14057fec9e2cebd28bad3a5ee09be5a886809fd1cb89519d",
      );
      expect(now.kit.metadata.lock).toBe(
        "862dd3552139e92e9f6bc9b50e6dbdcc05ddfd5a82c7ae284d1698c985a0d6b6",
      );
      await expect(restoreSite(old.cold, undefined, now.kit)).rejects.toThrow();
      expect(now.plan).toEqual(old.plan);
      expect(now.contact).toBe(old.contact);
      expect(b.ports).toEqual(a.ports);
      const at = (depth: number, cross: number): Cell =>
        v.turned ? [cross, -depth] : [-depth, cross];
      const mouth = b.ports[0],
        terrain = now.kit.stock.landscape;
      assert(mouth && terrain);
      // Both outward faces retain their full legacy stitch, not only the sampled mouth.
      for (const p of b.ports)
        for (let d = 1; d <= side; d++)
          for (let dc = -4; dc <= 4; dc++) {
            const x = p.at[0] + p.out[0] * d + p.out[1] * dc,
              z = p.at[1] + p.out[1] * d - p.out[0] * dc;
            expect(b.sample(x, z)).toEqual(a.sample(x, z));
          }
      const axis = mouth.at[v.turned ? 0 : 1];
      const page: Cell = [Math.floor(v.q[0] / side), Math.floor(v.q[1] / side)];
      // Count the installed field's actual work from an empty cache. This
      // isolated instrumented edition never writes or opens the cold archive.
      let reads = 0;
      const meter = await installSiteProviders([
        districtSitePack,
        {
          ...valleySitePack,
          version: "1.19.1",
          landscape: {
            ...terrain,
            version: "1.19.1",
            sample: (q) => {
              reads++;
              return terrain.sample(q);
            },
          },
        },
      ]);
      const fresh = planSiteFrontier(now.request, now.plan, meter.stock, meter);
      assert(fresh.kind === "Planned");
      reads = 0;
      const probe = buildFrontierBlock(fresh, page).geometry;
      const halo = (side + 2 * frontierHalo) ** 2;
      expect(reads).toBeGreaterThan(halo);
      expect(reads).toBeLessThanOrEqual(halo + 25);
      assert(probe);
      const before = buildFrontierBlock(a, page).geometry,
        after = buildFrontierBlock(b, page).geometry;
      assert(before && after);
      expect(surveyPigment(before)).toBe(v.prior);
      expect(fingerprint(probe)).toBe(fingerprint(after));
      expect(surveyPigment(after)).not.toBe(v.prior);
      for (const lod of ["near", "far"] as const) {
        expect(fingerprint(old[lod].mesh)).toBe(fingerprint(now[lod].mesh));
        const first = at(1, Math.floor(axis / side));
        const prior = buildFrontierBlock(a, first, lod).geometry,
          kept = buildFrontierBlock(b, first, lod);
        assert(prior && kept.geometry);
        expect(fingerprint(kept.geometry)).toBe(fingerprint(prior));
        if (lod === "near") frontierReply(kept, b, first);
        const mesh = buildFrontierBlock(b, page, lod).geometry;
        assert(mesh && supportsValleyCourse(b, page, mesh));
      }
      // Inspect just a local reach, not the 90,000 intermediate rows.
      const natural = (offset: number) => {
        const [x, z] = at(v.d, offset);
        return terrain.sample({
          seed: now.plan.seed,
          x,
          z,
          pitch: v.pitch,
          extent: now.plan.size * v.pitch,
          relief: input.relief,
          vegetation: input.vegetation,
          shore: Infinity,
        }).y;
      };
      expect(natural(v.old) - natural(v.fresh)).toBeCloseTo(v.reliefSaved, 5);
      for (const [field, c] of [
        [a, v.old],
        [b, v.fresh],
      ] as const)
        for (const d of [v.d, v.d + 1]) expect(field.sample(...at(d, c)).water).toBe(true);
      let previous: number[] = [];
      for (let depth = v.d - 20; depth <= v.d + 20; depth++) {
        const wet: number[] = [];
        for (let c = axis - 4; c <= axis + 4; c++) {
          const p = b.sample(...at(depth, c));
          if (!p.water) continue;
          expect(p.port).toBe(mouth.id);
          expect(p.y).toBe(mouth.y);
          expect(Math.abs(c - axis)).toBeLessThanOrEqual(mouth.swing);
          wet.push(c);
        }
        assert(wet.length === 1 || (wet.length === 2 && Number(wet[1]) - Number(wet[0]) === 1));
        if (previous.length) expect(wet.some((x) => previous.includes(x))).toBe(true);
        previous = wet;
      }
      removeLeg(b, v.turned, at(v.d, v.fresh));
      const prior = a.sample(v.q[0], v.q[1]);
      assert(prior.water && !b.sample(v.q[0], v.q[1]).water);
      const result = await bendWindow(now, b, v.q, 1, prior.y);
      expect(result.area).toBe(0);
      expect(result.streetPages).toBe(0);
    },
    35000,
  );

it("does not adopt guides beside a protected road or an unsealed collar", async () => {
  const profile = valleySitePack.landscape;
  assert(profile);
  await expect(
    installSiteProviders([
      { ...valleySitePack, landscape: { ...profile, bendCollar: "diagonal/v1" } },
    ]),
  ).rejects.toThrow("Invalid site terrain contract");
  const input = watershed(false, 9, 16, 4.25);
  const a = open(await survey(496887, input, thicketSitePack));
  const b = open(await survey(496887, input, valleySitePack));
  expect(b.valleyCourse).toBeUndefined();
  expect(b.ports).toEqual(a.ports);
  assert(b.ports.some((p) => p.kind === "road"));
  for (const j of [0, 1, 2, 3])
    for (const lod of ["near", "far"] as const) {
      const page: Cell = [Math.floor(-90211 / side), j];
      const was = buildFrontierBlock(a, page, lod).geometry,
        now = buildFrontierBlock(b, page, lod).geometry;
      assert(was && now);
      expect(fingerprint(now)).toBe(fingerprint(was));
    }
}, 20000);
