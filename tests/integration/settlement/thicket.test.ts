import { surveyPigment, SurveyPigment } from "./survey-pigment";
import { assert, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  buildFrontierBlock,
  planSiteFrontier,
  frontierSide as side,
} from "@scenurgy/settlement-pack/frontier";
import {
  screenedBankSitePack,
  thicketSitePack,
  restoreSite,
  installSiteProviders,
} from "@scenurgy/settlement-pack/specialists";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { survey } from "./forest-work";
import { projection } from "./slope-evidence";
import { signedWindow } from "./runnel-window";
import { watershed } from "./watershed";
import { fingerprint } from "./wet-rim";
import { brushRead } from "./brush-read";
import { compare, inspectShrub } from "./brush-probes";
type RecordList = ReturnType<typeof brushRead>;
import { solveSite, buildSiteGeometry, type SiteSample } from "@scenurgy/settlement-pack";
import { environment } from "./blade-read";

const report = process.env.SCENURGY_REPORT_SETTLEMENT === "1";
const cases = [
  {
    turned: false,
    seed: 655199,
    x: 7,
    road: 22,
    pitch: 3.375,
    relief: 26.6,
    vegetation: 0.42,
    issued:
      "bc7103561d3a098164f40c2cc35d39eb4a4998a6b6fedcda8282e1758d6f62de:1b75a43ce9097085ac2d5a44bb939fd908f1d6d08a790084e07ef3b5ed75bc0a",
  },
  {
    turned: true,
    seed: 734989,
    x: 13,
    road: 26,
    pitch: 5.125,
    relief: 33.75,
    vegetation: 0.49,
    issued:
      "eb8d47c5acb727a5be697cbfb73d6968c62aed71b3e9fc700756f48b05c801b3:f4928b0c42cec0c921901b2f9151aa07f75a2d31a8e193140081054103bd9ab5",
  },
];

/** @param seed - World key. @param brief - Common abstract director request.
 * @returns Independent cold editions. Geometry can change but no placement,
 * contact count, packet allocation or historical catalog may follow it. */
async function pair(seed: number, brief: Parameters<typeof survey>[1]) {
  const old = await survey(seed, brief, screenedBankSitePack);
  const now = await survey(seed, brief, thicketSitePack);
  expect(now.plan).toEqual(old.plan);
  expect(old.kit.metadata.lock).toBe(
    "60d93eb3f72da31b3a3550bcb7ed27962505e319d57938a3030b205f906b8758",
  );
  expect(now.kit.metadata.lock).toBe(
    "8ebd15c4b433e55b14057fec9e2cebd28bad3a5ee09be5a886809fd1cb89519d",
  );
  await expect(restoreSite(old.cold, undefined, now.kit)).rejects.toThrow(
    "Unsupported site edition",
  );
  await expect(restoreSite(now.cold, undefined, old.kit)).rejects.toThrow(
    "Unsupported site edition",
  );
  for (const lod of ["near", "far"] as const) {
    const a = old[lod],
      b = now[lod];
    expect([b.bytes, b.wire, b.triangles, b.draws, b.packets]).toEqual([
      a.bytes,
      a.wire,
      a.triangles,
      a.draws,
      a.packets,
    ]);
  }
  expect(now.charge).toBe(old.charge);
  return { old, now };
}

it.each(cases)(
  "maintains connected woody understory on both sides of a signed river: $seed",
  async ({ turned, seed, x, road, pitch, relief, vegetation, issued }) => {
    const { old, now } = await pair(seed, {
      ...watershed(turned, x, road, pitch),
      relief,
      vegetation,
    });
    const current = planSiteFrontier(now.request, now.plan, now.kit.stock, now.kit);
    assert(current.kind === "Planned");
    const prior = planSiteFrontier(old.request, old.plan, old.kit.stock, old.kit);
    assert(prior.kind === "Planned");
    expect(current.ports).toEqual(prior.ports);
    const port = prior.ports.find((p) => p.kind === "river");
    assert(port);
    assert(prior.ports.some((p) => p.kind === "road"));
    const centre = (d: 0 | 1) => Math.floor((port.at[d] + port.out[d] * 137729) / side);
    // Survey half-lines extend past its corners. Both stations of an
    // incident split quad retain the archived profile, even far away.
    const eligible = (key: string) => {
      const [, u, v] = key.split(":").map(Number);
      assert(u !== undefined && v !== undefined);
      if ([-1, 0, now.plan.size - 1, now.plan.size].some((n) => u === n || v === n)) return false;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const t = prior.sample(u + i, v + j);
          if (t.road || t.bridge || t.excluded || t.water || (!t.vegetation && !t.rock))
            return false;
        }
      return true;
    };
    const archive = new SurveyPigment();
    let claim: RecordList[number] | undefined;
    const stats = await signedWindow(now, old, (near, far, previous, contacts, collar) => {
      const tiers: RecordList[] = [];
      for (const pages of [near, far]) {
        const grade = projection([...pages, ...collar], pitch);
        tiers.push(
          pages.flatMap((page, i) => {
            const original =
              pages === near
                ? previous[i]
                : buildFrontierBlock(
                    prior,
                    [centre(0) + (i % 5) - 2, centre(1) + Math.floor(i / 5) - 2],
                    "far",
                  ).geometry;
            assert(original);
            // Earlier in-process Worker requests arrived from opposite
            // corners; now independently rebuild in simple row order.
            const direct = buildFrontierBlock(
              current,
              [centre(0) + (i % 5) - 2, centre(1) + Math.floor(i / 5) - 2],
              page.mesh.detail,
            );
            assert(direct.geometry);
            expect(fingerprint(direct.geometry)).toBe(fingerprint(page.mesh));
            archive.page(original);
            return brushRead(
              original,
              page,
              grade,
              eligible,
              pages === near ? contacts[i] : undefined,
            );
          }),
        );
      }
      const [a, b] = tiers;
      assert(a && b);
      compare(a, b);
      expect(a.filter((row) => row.changed && row.across).length).toBeGreaterThan(5);
      expect(b.filter((row) => row.changed && row.across).length).toBeGreaterThan(5);
      claim = b.find((row) => row.changed);
    });
    assert(claim);
    await expect(
      readSiteSurfaces(
        claim.mesh,
        { size: side, cellSize: pitch, placed: [] },
        new AbortController().signal,
      ),
    ).resolves.toBeUndefined();
    expect(stats.added).toBe(0);
    expect(archive.finish()).toBe(issued);
    if (report) console.info("PROOF", seed, now.kit.metadata.lock, JSON.stringify(stats));
  },
  45000,
);
it("uses the same projection on retained lake slopes", async () => {
  const { old, now } = await pair(971033, {
    size: 27,
    cellSize: 3.81,
    relief: 39.1,
    vegetation: 0.45,
    rivers: 0,
    lakes: 1,
    items: [],
    links: [],
    style: { period: 0.67, richness: 0.55, hue: 154 },
    samples: [],
    features: [
      { id: "spine", kind: "rock", area: 23 },
      { id: "grove", kind: "forest", area: 35 },
    ],
  });
  const rows = (lod: "near" | "far") => {
    const page = { mesh: now[lod].mesh, offset: [0, 0] as const };
    const eligible = (key: string) => environment(now.plan, key) === "dry";
    expect(surveyPigment(old[lod].mesh)).toBe(
      lod === "near"
        ? "5c13b0ea32634bb77bc2f446f9efd83638087d8c198df0cf365df896997531c6:4e0cac60064faffd9ece2903ef0ff8ebaa99ce346b84ae9b0355cdbf941a0764"
        : "60133ebdefd2eaa99c73a307062f119c92d1f6f9be9e6f0e1a3e68e9bfa2fe6b:a6a13c7c9d68ef36ab6cab7314481ec2349e99555a344745da415d2dea0103a2",
    );
    if (report) console.info("LOCAL", lod, now[lod].bytes, now[lod].triangles, now.charge);
    return brushRead(
      old[lod].mesh,
      page,
      projection([page], now.plan.cellSize),
      eligible,
      lod === "near" ? now.surfaces.contacts[0] : undefined,
    );
  };
  const near = rows("near");
  compare(near, rows("far"));
  await inspectShrub(now, near);
}, 30000);
it("requires a signed directional profile, not just a newer version", async () => {
  const profile = thicketSitePack.landscape;
  assert(profile);
  const { rockBurial, ...noBearing } = profile;
  assert(rockBurial);
  await expect(
    installSiteProviders([{ ...thicketSitePack, landscape: noBearing }]),
  ).rejects.toThrow("Invalid site terrain contract");
  await expect(installSiteProviders([{ ...thicketSitePack, assessments: [] }])).rejects.toThrow();
});
it("does not replace a pinned station on an excessive cliff", async () => {
  const kits = [
    await installSiteProviders([screenedBankSitePack]),
    await installSiteProviders([thicketSitePack]),
  ];
  const samples: SiteSample[] = Array.from({ length: 9 }, (_, i) => ({
    at: [7 + (i % 3), 7 + Math.floor(i / 3)],
    layer: "height",
    value: i === 4 ? 0 : 1,
  }));
  samples.push({ at: [8, 8], layer: "forest", value: 1 });
  // This hostile pit could only be cleared by collapsing the shrub.
  // It is a fallback control, *not* a successful clearance assertion.
  const [old, fresh] = kits;
  assert(old && fresh);
  const seed = 3114;
  const input = {
    seed,
    size: 17,
    cellSize: 1,
    vegetation: 0.37,
    rivers: 0,
    lakes: 0,
    relief: 40,
    items: [],
    links: [],
    samples,
    style: { period: 0.47, richness: 0.37, hue: 55 },
  };
  const retained = solveSite(input, { stock: old.stock });
  assert(retained.kind === "Witness");
  const before = buildSiteGeometry(retained.plan, "far", 0, input.size, undefined, old.stock);
  assert(before.batches.some((b) => b.parts.some((p) => p.part === "plant:8:8:shrub:stock")));
  const plan = solveSite(input, { stock: fresh.stock });
  assert(plan.kind === "Witness");
  expect(plan.plan).toEqual(retained.plan);
  expect(plan.plan.tiles[8 * 17 + 8]).toMatchObject({ vegetation: 1, y: 0 });
  // Keep the exact vertex stream of the archived plant in the same slot.
  for (const tier of ["near", "far"] as const) {
    const read = (k: typeof old) => {
      const mesh = buildSiteGeometry(plan.plan, tier, 0, input.size, undefined, k.stock);
      const hash = createHash("sha256");
      for (const b of mesh.batches)
        for (const part of b.parts) {
          if (!part.part.startsWith("plant:8:8:shrub:")) continue;
          hash.update(part.part);
          for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i++) {
            const v = Number(b.indices[i]);
            hash
              .update(b.positions.subarray(3 * v, 3 * v + 3))
              .update(b.normals.subarray(3 * v, 3 * v + 3))
              .update(b.colors.subarray(4 * v, 4 * v + 4));
          }
        }
      return hash.digest("hex");
    };
    expect(read(fresh)).toBe(read(old));
  }
}, 30000);
