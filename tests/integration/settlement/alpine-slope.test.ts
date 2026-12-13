import { surveyPigment } from "./survey-pigment";
import { it, assert, expect } from "vitest";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  beddedSitePack,
  rootedSitePack,
  installSiteProviders,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import {
  planSiteFrontier,
  buildFrontierBlock,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import { census } from "../player/nature-census";
import { substrate } from "./contour-measure";
import { projection } from "./slope-evidence";
import { survey } from "./forest-work";
import { fingerprint } from "./wet-rim";
import { blades, environment, type Blade } from "./blade-read";
import { signedWindow } from "./runnel-window";
import { withGalleryGround } from "./gallery-walk";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";

type Trial = Awaited<ReturnType<typeof survey>>;
const pitch = 3.875;
/** @param wet - Add a river and lake to otherwise common free uplands.
 * @returns Independent pressures for rough and wooded zones, three
 * elevation samples and one known forest station. No plant locations. */
function uplands(wet: boolean): SiteSketch {
  const brief: SiteSketch = {
    size: 29,
    cellSize: pitch,
    relief: 34.75,
    vegetation: 0.51,
    lakes: wet ? 1 : 0,
    rivers: wet ? 1 : 0,
    style: { period: 0.76, hue: 103, richness: 0.83 },
    links: [],
    items: [],
    zones: [
      {
        id: "talus",
        vertices: [
          [1, 3],
          [10, 1],
          [13, 16],
          [4, 13],
        ],
      },
      {
        id: "grove",
        vertices: [
          [15, 1],
          [26, 1],
          [25, 24],
          [17, 22],
        ],
      },
    ],
    features: [
      { id: "spur", kind: "rock", area: 39, zones: ["talus"] },
      { id: "copse", kind: "forest", area: 55, zones: ["grove"] },
    ],
    samples: [
      { at: [5, 8], layer: "height", value: 0.89 },
      { at: [6, 8], layer: "height", value: 0.74 },
      { at: [6, 9], layer: "height", value: 0.68 },
      { at: [24, 14], layer: "forest", value: 0.91 },
    ],
  };

  return brief;
}

/** @param current - Cold near materialization. @param rows - Candidate
 * observations. Grass is optical, not a new collision owner. Ray to the
 * measured soil under the original air gap after native admission. */
async function contact(current: Trial, rows: Blade[]) {
  const tips = rows
    .filter((r) => r.oldLow > 0.08 && r.high > 0.05 && r.after < 0)
    .sort((a, b) => b.before - a.before)
    .slice(0, 12);
  expect(tips.length).toBeGreaterThan(4);
  let peak = 0;
  await withGalleryGround(current.plan, current.near.mesh, (land, _, scene) => {
    const ray = createSolidRayQuery(scene, () => land.current(), 2, siteWalker.endpointError);
    for (const { x, z, ground: y } of tips) {
      const hit = ray({ ...land.current(), from: [x, y + 0.1, z], to: [x, y - 0.1, z] });
      if (hit.kind !== "Hit" || hit.owner !== "survey:land") throw Error("Lost grass soil");
      peak = Math.max(peak, Math.abs(hit.position[1] - y) * Math.abs(hit.normal[1]));
    }
    return tips.length;
  });
  expect(peak).toBeLessThan(0.004);
  return { probes: tips.length, peak };
}

/** @param next - 1.14 reader. @param old - 1.13 untouched survey.
 * @returns Signed receipts on a distant river; compare reversed page
 * reconstruction and use the adjacent owner's independently read soil. */
async function signed(next: Trial, old: Trial) {
  const field = (s: Trial) => planSiteFrontier(s.request, s.plan, s.kit.stock, s.kit);
  const source = field(next),
    prior = field(old);
  assert(source.kind === "Planned" && prior.kind === "Planned");
  const port = source.ports.find((p) => p.kind === "river");
  assert(port);
  const centre = (i: 0 | 1) => Math.floor((port.at[i] + port.out[i] * 137729) / frontierSide);
  const moves = [0, 0],
    across = [0, 0];
  const costs = await signedWindow(next, old, (near, far, archive, _, collar) => {
    const sample = projection([...near, ...collar], pitch);
    for (let k = 24; k >= 0; k--) {
      const cell = [centre(0) + (k % 5) - 2, centre(1) + Math.floor(k / 5) - 2] as const;
      const again = buildFrontierBlock(source, cell, "near").geometry;
      const coarse = buildFrontierBlock(prior, cell, "far").geometry;
      const a = near[k],
        b = far[k],
        before = archive[k];
      assert(a && b && before && again && coarse);
      expect(fingerprint(again)).toBe(fingerprint(a.mesh));
      for (const [i, rows] of [blades(before, a, sample), blades(coarse, b, sample)].entries())
        for (const r of rows) {
          if (!r.changed) continue;
          if (r.foot > -0.0009 || r.after > -0.0009 || r.after < -0.04)
            throw Error("Floating or buried remote grass " + JSON.stringify(r));
          moves[i] = Number(moves[i]) + 1;
          for (const axis of [0, 1] as const)
            if (r.local[axis] < -3.5 * pitch) across[axis] = Number(across[axis]) + 1;
        }
    }
  });
  expect(Math.min(...moves)).toBeGreaterThan(200);
  expect(Math.min(...across)).toBeGreaterThan(10);
  expect(costs.added).toBe(0);
  return { ...costs, moves, across };
}
it.each([
  {
    seed: 9241637,
    wet: true,
    archive: {
      near: "17de988d7d72f9e0ebbb720e51c55b1fbd67bf6bac5c2d10ed21133e4e626c21:bb553059d620396532188f60a643fba9e00ecb8b5ffe6335ef6afc4f1f4fec3f",
      far: "9326f48473b99b37a0b08434a75d401cf4b1124a76b5811fe5f442584c4f051b:9fe9357799055a2e4531ed3dc2fe389f92936f08b644f5da09699ad966e4fd46",
      native: "7cddcc918c130a7f5682df052a4f61f4079b841db315fd5935dcf6db93a53715",
    },
  },
  {
    seed: 6129481,
    wet: false,
    archive: {
      near: "72edc317ef6c05b3f78c466a3af3b8e709a0f32ebaa426264f0458527a3eeb7e:ae34684f1a590234555a855b2b92cc5b9b7eaa86834150e1661f33dd1c7196d6",
      far: "628b2ea35a168c354d7eb4db54390da9108fe9a214aa820f794bae827ded8810:d27c818e58359679cbc07fb59417160591bd38470185748e686a997d872a733b",
      native: "c69c89991be4cd8468927cbd8173295137f32c2fad69db7ef67d72e37a5d0a71",
    },
  },
])(
  "grounds actual grass on dry slope facets at $seed",
  async ({ seed, wet, archive }) => {
    const input = uplands(wet);
    const old = await survey(seed, input, beddedSitePack),
      next = await survey(seed, input, rootedSitePack);
    expect(next.plan).toEqual(old.plan);
    // Independent readback: real water membership, rock and forest
    // patches, seven rendered habits and grade > 1, not just paint pins.
    const { plan } = next;
    expect(plan.rivers.length).toBe(Number(wet));
    expect(plan.lakes.length).toBe(Number(wet));
    for (const [name, count] of [
      ["copse", 55],
      ["spur", 39],
    ] as const)
      expect(plan.patches?.find((p) => p.id === name)?.cells).toHaveLength(count);
    const canopy = census(next.near.mesh, plan).stations;
    expect(census(next.far.mesh, plan).stations).toEqual(canopy);
    const populations: Record<string, number> = {};
    for (const kind of canopy.values()) populations[kind] = (populations[kind] ?? 0) + 1;
    const steep = substrate(next.near.mesh).facets.filter(({ a, b, c }) => {
      const normal = b.subtract(a).cross(c.subtract(a));
      return Math.hypot(normal.x, normal.z) > normal.y;
    }).length;
    expect(steep).toBeGreaterThan(100);
    expect(old.contact).toBe(archive.native);
    expect(next.contact).toBe(old.contact);
    expect(next.charge).toBe(old.charge);
    await expect(restoreSite(old.cold, undefined, next.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(next.cold, undefined, old.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    for (const tier of ["near", "far"] as const) {
      const current = next[tier],
        prior = old[tier];
      expect(surveyPigment(prior.mesh)).toBe(archive[tier]);
      for (const k of ["bytes", "wire", "triangles", "draws", "packets"] as const)
        expect(current[k]).toEqual(prior[k]);
      const page = { mesh: current.mesh, offset: [0, 0] as const };
      const rows = blades(prior.mesh, page, projection([page], pitch));
      const fit = rows.filter((r) => environment(next.plan, r.id) === "dry");
      let worst = -Infinity;
      for (const r of rows) {
        if (environment(next.plan, r.id) !== "dry") {
          if (r.changed) throw Error("Moved protected grass");
        } else {
          worst = Math.max(worst, r.after);
          if (r.foot > -0.0009 || r.after > -0.0009 || r.after < -0.04)
            throw Error("Poor grass seat " + JSON.stringify(r));
        }
      }
      const before = fit.filter((r) => r.oldLow > 0.005).length,
        after = fit.filter((r) => r.low > 0.005).length;
      expect(before).toBeGreaterThan(100);
      expect(after).toBe(0);
      expect(rows.length - fit.length).toBeGreaterThan(20);
      if (wet) expect(rows.some((r) => environment(next.plan, r.id) === "water")).toBe(true);
      const hits = tier === "near" ? await contact(next, fit) : undefined;
      const window = wet && tier === "near" ? await signed(next, old) : undefined;
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info(
          "ALP",
          seed,
          tier,
          JSON.stringify({
            fit: fit.length,
            populations,
            steep,
            all: rows.length,
            before,
            after,
            worst,
            original: rows.filter((r) => r.oldLow > 0.005).length,
            remaining: rows.filter((r) => r.low > 0.005).length,
            hits,
            window,
            wire: current.wire,
            draws: current.draws,
            triangles: current.triangles,
          }),
        );
    }
  },
  35000,
);
it("seals the grass reader together with its dry fan and burial policy", async () => {
  const landscape = rootedSitePack.landscape;
  assert(landscape);
  const { rockBurial, ...without } = landscape;
  expect(rockBurial).toBeGreaterThan(0);
  const { bladeSeat, ...original } = landscape;
  expect(bladeSeat).toBe("facet/v1");
  const live = await installSiteProviders([rootedSitePack]);
  const unseated = await installSiteProviders([{ ...rootedSitePack, landscape: original }]);
  expect(live.metadata.lock).not.toBe(unseated.metadata.lock);
  await expect(installSiteProviders([{ ...rootedSitePack, landscape: without }])).rejects.toThrow();
});
it("leaves the unchanged stock beside road cuts and reserved clearings", async () => {
  const input: SiteSketch = {
    size: 17,
    cellSize: 3.125,
    relief: 18.5,
    vegetation: 0.56,
    lakes: 0,
    rivers: 0,
    style: { period: 0.2, hue: 64, richness: 0.3 },
    links: [],
    items: [],
    samples: [
      { at: [8, 4], layer: "clear", value: 1 },
      { at: [8, 12], layer: "exclude", value: 1 },
    ],
    courses: [
      {
        id: "pass",
        layer: "road",
        vertices: [
          [2, 8],
          [14, 8],
        ],
      },
    ],
  };
  const a = await survey(853976, input, beddedSitePack),
    b = await survey(853976, input, rootedSitePack);
  expect(a.plan).toEqual(b.plan);
  expect(a.contact).toBe(b.contact);
  for (const tier of ["near", "far"] as const) {
    const page = { mesh: b[tier].mesh, offset: [0, 0] as const };
    const rows = blades(a[tier].mesh, page, projection([page], input.cellSize));
    for (const guard of ["path", "reserved"] as const) {
      const held = rows.filter((r) => environment(b.plan, r.id) === guard);
      expect(held.length).toBeGreaterThan(2);
      expect(held.every((r) => !r.changed)).toBe(true);
    }
  }
}, 20000);
