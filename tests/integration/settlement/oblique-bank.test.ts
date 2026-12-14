import { measureHillside } from "./oblique-escrow";
import { checkStreetWalk } from "./oblique-walk";
import { expect, assert, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { solveSite, type Cell, type SiteSketch, type SiteSample } from "@scenurgy/settlement-pack";
import { checkDistricts, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  siteDraft,
  siteLayoutCapability,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { urbanBearingCatalog } from "../../../apps/client/composition/site/urban-seam.edition";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
const signal = new AbortController().signal;
function request(flip: boolean, relief: number): SiteSketch {
  const size = 23;
  const chart = (x: number, z: number): Cell => (flip ? [z, x] : [x, z]);
  const samples: SiteSample[] = [];
  for (let i = 0; i < size; i++)
    for (const j of [0, size - 1]) {
      if (i !== 3) samples.push({ at: chart(i, j), layer: "water", value: 0 });
      if (i > 0 && i < size - 1) samples.push({ at: chart(j, i), layer: "water", value: 0 });
    }
  const housing = flip ? 3 : 2;
  const district = {
    min: chart(5, -61),
    end: chart(43, -8),
    subdivide: true,
    sharedGrade: true,
    pageSeam: true,
    sideSeam: true,
  } as const;
  return {
    size,
    cellSize: 6.25,
    relief,
    vegetation: 0.34,
    lakes: 0,
    rivers: 0,
    style: { period: 0.82, hue: 38, richness: 0.53 },
    samples,
    links: [],
    items: [],
    features: [{ id: "estuary", kind: "river" }],
    courses: [{ id: "through", layer: "road", vertices: [chart(11, 0), chart(11, 22)] }],
    frontages: [
      {
        ...district,
        id: "family",
        type: "built:Dwelling",
        count: [housing, housing],
        floors: [1, 2],
        continuity: true,
        promenade: flip ? [chart(26, -54), chart(32, -15)] : [chart(34, -56), chart(27, -15)],
      },
      {
        ...district,
        id: "trade",
        type: "built:Shop",
        count: [2, 2],
        floors: [1, 3],
        walkWidth: 1.15,
      },
      {
        ...district,
        id: "lofts",
        type: "built:MultiFamily",
        count: [housing, housing],
        floors: [3, 5],
      },
    ],
  };
}
async function generate(flip: boolean, seed: number, relief: number) {
  const kit = await siteForLock(urbanBearingCatalog);
  const genesis = {
    world: parseDurableId("street:relief", ""),
    timeline: parseDurableId("terrain:bearing", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const writer = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  const journal = new WorldJournal(genesis);
  const command = canonicalJson(siteDraft(genesis, request(flip, relief)));
  const result = await writer.handle(journal, command, signal);
  assert(result.kind === "Committed", canonicalJson(result).slice(0, 380));
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const { request: input, plan } = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(input, plan, kit.stock, kit);
  assert(field.kind === "Planned" && plan.districts && plan.blockStreets);
  expect(plan.districts).toHaveLength(flip ? 8 : 6);
  // The reference survey keeps every original river and road constraint.
  // Drop only the commissioned overlays, never previously admitted outlets.
  const plain = { ...input },
    terrain = { ...plan };
  delete plain.frontages;
  delete terrain.blockStreets;
  delete terrain.districts;
  const original = planSiteFrontier(plain, terrain, kit.stock);
  assert(original.kind === "Planned");
  return { kit, plan, input, field, original, cold, plain };
}

for (const [turned, seed, relief] of [
  [false, 729, 4.92],
  [true, 34921, 5.18],
] as const)
  it(
    "keeps a riverside bend and graded native entries connected on " + (turned ? "X" : "Z"),
    async () => {
      const { field, original, plan, input, kit, cold, plain } = await generate(
        turned,
        seed,
        relief,
      );
      const head = cold.head();
      const audit = measureHillside(field, original);
      const report = await checkStreetWalk(field, original, audit);
      expect(checkDistricts(input, plan, kit)).toBe(true);
      // An independently solved higher-relief bare survey is valid. Reusing
      // these parcels at its actual port elevation would exceed their dry permit.
      const steep = { ...plain, relief: 40 };
      const hillside = solveSite(steep, { stock: kit.stock });
      assert(hillside.kind === "Witness", hillside.kind);
      const cliff = planSiteFrontier(steep, hillside.plan, kit.stock);
      assert(cliff.kind === "Planned");
      const highPort = cliff.ports.find((p) => p.id === audit.port.id);
      assert(highPort);
      const rawHeights = audit.foundation.map((p) => Math.abs(cliff.sample(...p).y - highPort.y));
      expect(Math.max(...rawHeights)).toBeGreaterThan(3);
      assert(plan.districts && plan.blockStreets);
      const attempted = {
        ...hillside.plan,
        blockStreets: plan.blockStreets,
        districts: plan.districts.map((p) => ({ ...p, item: { ...p.item, y: highPort.y } })),
      };
      const demand = { ...input, relief: 40 };
      expect(checkDistricts(demand, attempted, kit)).toBe(false);
      expect(planSiteFrontier(demand, attempted, kit.stock, kit).kind).toBe("Unresolved");
      expect(cold.head()).toBe(head);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("Slope", seed, {
          ...audit.report,
          ...report,
          cliffDelta: Math.max(...rawHeights),
        });
    },
    45000,
  );
