import { surveyPigment } from "./survey-pigment";
import { expect, it } from "vitest";
import {
  runnelSitePack,
  beddedSitePack,
  shoulderSitePack,
  installSiteProviders,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { excursion } from "./site-footpath";
import { compare } from "./mineral-read";
import { signedWindow } from "./runnel-window";
import {
  observeRiverSpans,
  buildSiteGeometry,
  type SiteSketch,
  type SiteSample,
} from "@scenurgy/settlement-pack";
import { survey } from "./forest-work";
import { withGalleryGround } from "./gallery-walk";
import { substrate, matchingFaces } from "./contour-measure";
import { fingerprint } from "./wet-rim";
import { readGrooves } from "./runnel-read";
import { basinBrief } from "../player/p20-basin-input";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";

/** @returns An independent crossing request with an unalterably steep pocket. */
function adverse(): SiteSketch {
  // A raised rim opposite a deep trough. The hard pins create sectors
  // too steep to refine. Suppress trees there, not the rock pressure.
  const samples: SiteSample[] = [];
  for (let i = 0; i < 16; i++) {
    const x = 4 + (i % 4),
      z = 12 + Math.floor(i / 4);
    samples.push(
      { at: [x, z], layer: "forest", value: 0 },
      { at: [x, z], layer: "rock", value: 0.9 },
    );
    if (x >= 5 && x <= 6 && z >= 13 && z <= 14)
      samples.push({ at: [x, z], layer: "height", value: x === 5 ? 0.06 : z === 13 ? 0.98 : 0.9 });
  }
  return {
    size: 26,
    cellSize: 3.53,
    relief: 31.63,
    vegetation: 0.63,
    rivers: 1,
    lakes: 0,
    style: { period: 0.62, hue: 14, richness: 0.33 },
    zones: [
      {
        id: "banks",
        vertices: [
          [11, 6],
          [24, 6],
          [24, 21],
          [11, 21],
        ],
      },
    ],
    features: [{ id: "pass", kind: "river", crossing: true, zones: ["banks"] }],
    items: [],
    links: [],
    samples,
  };
}

it.each([
  {
    seed: 356093,
    brief: basinBrief(0.8, 4.25, 36.8),
    archive: {
      near: "f51f85c8aa292efeeb530d1554c79f73dbe17237ae5c221c5096e8848ccfbc8a:7c2334048f0a3b94a29bc289bfc6fc70232323efaf0bd8d7b1ae02a98e9e66f5",
      far: "c4ff35141bb327c1bb46c999a81ea26af039d3e52163c9be7666f0306ee9862b:5ca089a5febcfa7a3181e0f0c93820fa71de8aaf95c0254487e764c15584c276",
    },
  },
  {
    seed: 7341097,
    brief: adverse(),
    archive: {
      near: "2884a4b2c7c8ba785ba7d524abe305a4a7e69115731119505a96cdcddddf4ad5:c664df3c4f8e7d2de8d2d31ac786d5be1245c2e5d0faa2a138d25410f86406a5",
      far: "42149a0b844689fb8c36c603ba29cfa3737eccaca2b3ee1e0656e6d66c0821ee:88953f990c7acc11ab749810026a7ac77186edbc5dabbac711e806aa251b83c6",
    },
  },
])(
  "cuts actual dry slopes below the old envelope at $seed",
  async ({ seed, brief, archive }) => {
    const old = await survey(seed, brief, shoulderSitePack),
      next = await survey(seed, brief, runnelSitePack);
    expect(old.plan).toEqual(next.plan);
    await expect(restoreSite(old.cold, undefined, next.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(next.cold, undefined, old.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    const pitch = next.plan.cellSize;
    const near = substrate(next.near.mesh),
      far = substrate(next.far.mesh),
      prior = substrate(old.near.mesh);
    expect(far.ground).toBe(near.ground);
    expect(near.fixed).toBe(prior.fixed);
    expect(near.residual).toEqual(prior.residual);
    expect(near.feet).toEqual(prior.feet);
    const { changed, ...margin } = readGrooves(near, prior, pitch);
    for (const tier of ["near", "far"] as const) {
      const a = old[tier],
        b = next[tier];
      expect(surveyPigment(a.mesh)).toBe(archive[tier]);
      expect(b.draws).toBe(a.draws);
      expect(b.packets.length).toBe(a.packets.length);
      expect(b.triangles - a.triangles).toBe(2 * changed.length);
      expect(b.bytes - a.bytes).toBeLessThan(0.02 * a.bytes);
    }
    expect(next.charge - old.charge).toBeLessThan(0.05 * old.charge);
    if (seed === 356093) {
      expect(surveyPigment(next.near.mesh)).toBe(
        "3c4a2dad7628a14cfde610a9bff25f1b0030550daa2e9c1a3c6952e02f27ba20:8da6ea7a78cbe983c5debf09724ea2a3ba5507ea5ef849f391bab0db18fe1857",
      );
    } else {
      expect(margin.extreme).toBeGreaterThan(0);
      const x = (6.5 - next.plan.size / 2) * pitch,
        z = (13.5 - next.plan.size / 2) * pitch;
      expect(near.at(x, z)).toBeCloseTo(0.98 * brief.relief, 4);
      const cross = async (site: typeof old) => {
        const pass = observeRiverSpans(site.request, site.plan)?.get("pass");
        const start = pass?.stations[0];
        if (!pass || !start) throw Error("No dry approach");
        const heights: number[] = [];
        const ticks = await excursion(
          site.plan,
          site.surfaces,
          new AbortController().signal,
          start,
          0.019,
          ({ point, move, pose }) => {
            for (const station of [
              ...pass.stations.slice(1),
              ...pass.stations.slice(0, -1).reverse(),
            ]) {
              move(point(station));
              heights.push(pose().centre[1]);
              if (station[0] === pass.channel[0] && station[1] === pass.channel[1])
                expect(site.surfaces.inspect(pose().centre, [0, -1, 0], 3)?.part).toBe(
                  "bridge-deck",
                );
            }
          },
        );
        return { ticks, heights };
      };
      const previous = await cross(old),
        live = await cross(next);
      expect(live.ticks).toBeGreaterThan(120);
      expect(live).toEqual(previous);
      // Both signed controls and the physical bridge crossing are held
      // fixed if a later provider independently seats the dry minerals.
      const seated = await survey(seed, brief, beddedSitePack);
      expect(seated.plan).toEqual(next.plan);
      expect(compare(next.near.mesh, seated.near.mesh).size).toBeGreaterThan(5);
      expect(await cross(seated)).toEqual(live);
      const window = await signedWindow(next, old);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("Runnel trial", { live, window });
    }
    expect(margin.easy).toBeGreaterThan(180);
    expect(margin.minGrade).toBeGreaterThan(0.699);
    expect(margin.maxGrade).toBeLessThan(4.501);
    expect(margin.peak).toBeLessThan(0.151 * pitch);
    expect(changed.length).toBeGreaterThan(120);
    const contacts = next.surfaces.contacts.find((c) => c.owner === null);
    if (!contacts) throw Error("Absent native ground");
    // The far tier is NOT a second physical authority. Match every actual
    // far land triangle against the native near input rather than retagging.
    expect(
      await readSiteSurfaces(next.far.mesh, next.plan, new AbortController().signal),
    ).toBeUndefined();
    for (const terrain of [near, far])
      expect(matchingFaces(terrain, contacts)).toBe(terrain.facets.length);
    for (const p of near.feet.values()) expect(near.at(p.x, p.z)).toBeCloseTo(p.y, 3);
    const checked = await withGalleryGround(
      next.plan,
      next.near.mesh,
      (ground, surfaces, scene) => {
        const ray = createSolidRayQuery(scene, () => ground.current(), 5, siteWalker.endpointError);
        let n = 0;
        for (const p of changed) {
          const original = prior.at(p.x, p.z);
          if (original === undefined || original - p.y < 0.035) continue;
          const from = [p.x, p.y + 0.031, p.z] as const,
            to = [p.x, p.y - 0.025, p.z] as const;
          const visible = surfaces.inspect(from, [0, -1, 0], 0.056);
          expect(visible?.part).toBe("ground");
          const hit = ray({ ...ground.current(), from, to });
          if (hit.kind !== "Hit") throw Error("Visual-only incision");
          expect(hit.owner).toBe("survey:land");
          expect(Math.abs(hit.position[1] - p.y)).toBeLessThan(0.004);
          expect(far.at(p.x, p.z)).toBeCloseTo(p.y, 4);
          expect(ground.controller.reset(ground.current(), [p.x, p.y + 1.14, p.z])).toMatchObject({
            kind: "Blocked",
            reason: "grade",
          });
          if (++n === 24) break;
        }
        return n;
      },
    );
    expect(checked).toBe(24);
  },
  45000,
);

it("pins the incision pressure and leaves zero pressure byte-identical", async () => {
  const profile = runnelSitePack.landscape;
  if (!profile) throw Error("No rocky ground");
  const at = (runnel: number) =>
    installSiteProviders([{ ...runnelSitePack, landscape: { ...profile, runnel } }]);
  for (const p of [NaN, -0.05, 1.01, Infinity])
    await expect(at(p)).rejects.toThrow("Invalid site terrain contract");
  await expect(installSiteProviders([{ ...runnelSitePack, assessments: [] }])).rejects.toThrow();
  const [old, zero, mid, full] = await Promise.all([
    installSiteProviders([shoulderSitePack]),
    at(0),
    at(0.5),
    at(1),
  ]);
  expect(new Set([old, zero, mid, full].map((k) => k.metadata.lock)).size).toBe(4);
  const { plan } = await survey(356093, basinBrief(0.8, 4.25, 36.8), shoulderSitePack);
  const land = (kit: typeof old) =>
    buildSiteGeometry(plan, "far", 0, plan.size, undefined, kit.stock);
  const base = land(old);
  expect(fingerprint(land(zero))).toBe(fingerprint(base));
  const shape = substrate(base);
  const relief = (k: typeof old) => readGrooves(substrate(land(k)), shape, plan.cellSize);
  expect(relief(mid).peak).toBeCloseTo(relief(full).peak * 0.5, 4);
}, 30000);
