import { importedSiteSketch } from "../../../apps/client/composition/site/imported-sketches";
import { inspectOppositeAccess, inspectSplit, occupiedPages } from "./street-seams";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import { inspectCapacity, inspectFrontCuts } from "./street-capacity";
import {
  urbanCapacityCatalog,
  urbanSpacingCatalog,
  urbanWallShareCatalog,
  urbanBearingCatalog,
  urbanGapCatalog,
  urbanLinkCatalog,
  urbanContactCatalog,
  urbanLeadCatalog,
  urbanLateralCatalog,
} from "../../../apps/client/composition/site/urban-seam.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import { auditLeadDraws, inspectPublicLead } from "./lead-survey";
import { payload } from "../../../apps/client/compute/site/packet";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  auditDensePages,
  isStreetNormal,
  promenadeFrame,
  denseProofWork,
  planSiteFrontier,
  checkDistricts,
  populateDistricts,
  SignedPlanTrace,
  verifyFrontierStock,
  frontierSide,
  densePageBytes,
  frontierContactBytes,
  frontierContactIndexBytes,
  frontierDisplayKeyBytes,
  frontierPacketBytes,
  buildFrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { sketchCandidate } from "../../../apps/client/player/site-editor/from-command";
import { inspectPromenade } from "./street-promenade";
import { inspectContinuity, slabAreas } from "./street-continuity";
import { inspectMetricFront } from "./street-fronts";

const signal = new AbortController().signal;
// One public arm per exit and three independently counted capabilities in
// each survey. Even equal bounds are charged by declaration: 3 × 66 × 41
// plus 3 × 68 × 39 = 16,074 stations under the existing 16,384 allowance.
function districtInput(): SiteSketch {
  const west = { min: [-70, -25], end: [-4, 16], subdivide: true, sharedGrade: true } as const;
  const east = { min: [27, 6], end: [95, 45], subdivide: true, sharedGrade: true } as const;
  const brick = { period: 0.38, hue: 23, richness: 0.4 },
    glass = { period: 0.94, hue: 213, richness: 0.87 };
  return {
    size: 23,
    cellSize: 7.5,
    relief: 1.2,
    vegetation: 0.35,
    lakes: 0,
    rivers: 0,
    style: { period: 0.82, hue: 165, richness: 0.5 },
    items: [{ id: "gate", form: "lamp", pin: [2, 6] }],
    samples: [],
    links: [],
    courses: [
      {
        id: "riverside",
        layer: "road",
        vertices: [
          [0, 11],
          [22, 11],
        ],
      },
    ],
    frontages: [
      {
        ...west,
        id: "cottages",
        type: "built:Dwelling",
        count: [4, 5],
        floors: [1, 2],
        style: brick,
        continuity: true,
        promenade: [
          [-65, -18],
          [-13, -12],
        ],
      },
      {
        ...west,
        id: "lofts",
        type: "built:MultiFamily",
        count: [2, 4],
        floors: [3, 5],
        walkWidth: 1.18,
      },
      { ...west, id: "goods", type: "built:Shop", count: [1, 3], floors: [1, 2] },
      {
        ...east,
        id: "offices",
        type: "built:Office",
        count: [1, 3],
        floors: [7, 10],
        style: glass,
        continuity: true,
        promenade: [
          [88, 24],
          [36, 32],
        ],
      },
      {
        ...east,
        id: "flats",
        type: "built:MultiFamily",
        count: [3, 4],
        floors: [4, 7],
        walkWidth: 1.12,
      },
      { ...east, id: "stores", type: "built:Shop", count: [1, 3], floors: [2, 4] },
    ],
  };
}
async function world(input: SiteSketch, seed: number, catalog?: string) {
  const kit = catalog ? await siteForLock(catalog) : await bundledSite(),
    vocabulary = sketchVocabulary(kit);
  const request = readSiteSketch(canonicalJson(input), vocabulary);
  const genesis = {
    world: parseDurableId("street:survey", ""),
    timeline: parseDurableId("street:origin", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const raw = canonicalJson(siteDraft(genesis, request));
  expect(sketchCandidate(raw, vocabulary)?.frontages).toEqual(request.frontages);
  const journal = new WorldJournal(genesis);
  const host = await installedWorldGeneration(
    {},
    catalog && !importedSiteSketch(catalog) ? [siteLayoutCapability(kit)] : [],
  );
  const fresh = journal.snapshot();
  const result = await host.handle(journal, raw, signal);
  if (result.kind !== "Committed") {
    expect(journal.snapshot()).toEqual(fresh);
    throw Error(canonicalJson(result));
  }
  const archive = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(archive));
  const restored = await restoreSite(cold, undefined, kit);
  const { plan } = restored;
  const field = planSiteFrontier(restored.request, plan, kit.stock, kit);
  if (field.kind !== "Planned" || !plan.districts || !plan.blockStreets)
    throw Error("Missing streets");
  return {
    field,
    kit,
    plan,
    plots: plan.districts,
    streets: plan.blockStreets,
    request: restored.request,
  };
}

it.each([70112, 4532])(
  "measures two oblique public fronts, independently in one Standard world (%i)",
  async (seed) => {
    const input = districtInput();
    const { field, plots, streets, kit, request, plan } = await world(input, seed);
    expect(plan.placed.find((p) => p.id === "gate")?.at).toEqual([2, 6]);
    expect(streets).toHaveLength(2);
    expect(new Set(streets.map((s) => s.port)).size).toBe(2);
    expect(checkDistricts(request, plan, kit)).toBe(true);
    const slopes = new Map<string, number>();
    const measures = [];
    for (const row of streets) {
      // Clamp nothing to an estimated chord. These cuts include both route
      // directions and are reconstructed from both indexed pavement lips.
      const trace = await inspectPromenade(field, row, 0);
      const west = row.promenade?.every((at) => at[0] < 0);
      expect(trace.slope).toBeCloseTo(west ? 1 / 8 : -1 / 6, 10);
      expect(trace.pages).toBeGreaterThan(2);
      expect(row.walkWidth).toBe(west ? 1.18 : 1.12);
      slopes.set(row.port, trace.slope);
      const coverage = inspectContinuity(field, 0, slabAreas, undefined, row);
      expect(coverage.minus.owners).toBeGreaterThan(0);
      expect(coverage.plus.owners).toBeGreaterThan(0);
      expect(coverage.worst).toBeLessThan(coverage.length);
      expect(coverage.plates).toBeGreaterThan(0);
      measures.push({ trace, coverage });
    }
    expect(new Set(slopes.values()).size).toBe(2);
    let peak = 0;
    const actual = [];
    expect(new Set(plots.map((p) => p.item.id)).size).toBe(plots.length);
    expect(new Set(plots.map((p) => p.item.form))).toEqual(
      new Set(["built:Apartments", "built:Dwelling", "built:Office", "built:Shop"]),
    );
    for (const target of input.frontages ?? []) {
      const members = plots.filter((l) => l.zone === target.id);
      expect(members.length).toBeGreaterThanOrEqual(target.count[0]);
      expect(members.length).toBeLessThanOrEqual(target.count[1]);
      for (const { item } of members) {
        expect(item.style).toEqual(target.style ?? input.style);
        expect(item.floors).toBeGreaterThanOrEqual(target.floors?.[0] ?? 1);
        expect(item.floors).toBeLessThanOrEqual(target.floors?.[1] ?? 12);
      }
    }
    for (const lot of plots) {
      const slope = slopes.get(lot.port),
        n = lot.frontNormal,
        { item } = lot;
      if (!n || slope === undefined) throw Error("Missing directed facade");
      expect(n[0] + n[1] * slope).toBeCloseTo(0, 10);
      expect(Math.sign(n[1])).toBe(Math.sign(lot.front[1] - item.at[1]));
      await inspectMetricFront(field, lot);
      const page: Cell = [
        Math.floor(item.at[0] / frontierSide),
        Math.floor(item.at[1] / frontierSide),
      ];
      const mesh = buildFrontierBlock(field, page).geometry;
      if (!mesh) throw Error("Missing lot");
      expect(verifyFrontierStock(field, page, mesh)).toBe(true);
      const owner = mesh.owners.find((o) => o.id === item.id);
      if (!owner) throw Error("Missing owner");
      // Charge the complete owner set of this signed page, never other pages'
      // residents or just the footprint of the building being inspected.
      const contact = frontierContactBytes(
        mesh,
        new Map(field.growth?.plots(page).map((p) => [p.item.id, p.item.y])),
      );
      if (contact === undefined) throw Error("Missing contact");
      peak = Math.max(peak, frontierPacketBytes(mesh) + contact + frontierDisplayKeyBytes(mesh));
      const { ground } = slabAreas(mesh, item.id);
      expect(ground).toBeGreaterThan(0);
      actual.push({
        form: item.form,
        floors: item.floors,
        ground,
        height: owner.bounds.max[1] - owner.bounds.min[1],
      });
    }
    expect(peak).toBeLessThan(densePageBytes);
    expect(new Set(actual.map((a) => Math.round(a.ground / 50))).size).toBeGreaterThanOrEqual(3);
    expect(new Set(actual.map((a) => Math.round(a.height))).size).toBeGreaterThanOrEqual(3);
    // A perfectly valid normal on the other street is still wrong here.
    const source = plots[0],
      other = plots.find((p) => p.port !== source?.port);
    if (!source || !other?.frontNormal) throw Error("Missing second reference");
    const normal = other.frontNormal;
    const rejected = plots.map((p) => (p === source ? { ...p, frontNormal: normal } : p));
    expect(checkDistricts(request, { ...plan, districts: rejected }, kit)).toBe(false);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("Standard multi-street", JSON.stringify({ seed, peak, measures, actual }));
  },
  60000,
);

function commissioned(both: boolean): SiteSketch {
  const input = districtInput();
  return {
    ...input,
    frontages:
      input.frontages?.map((z) =>
        z.id === "goods"
          ? {
              ...z,
              publicLead: [
                [-65, 11],
                [-13, 11],
              ] as const,
            }
          : both && z.id === "flats"
            ? {
                ...z,
                publicLead: [
                  [88, 11],
                  [36, 11],
                ] as const,
              }
            : z,
      ) ?? [],
  };
}

it.each([
  { seed: 70112, both: true },
  { seed: 4532, both: false },
])(
  "holds a finite public axis, leaving unrelated outlets intact ($seed)",
  async ({ seed, both }) => {
    const before = await world(districtInput(), seed, urbanLateralCatalog);
    const input = commissioned(both);
    const { field, plots, plan, request, kit, streets } = await world(
      input,
      seed,
      urbanLeadCatalog,
    );
    expect(plots).toEqual(before.plots);
    const limited = [
      [-70, 11],
      [-13, 11],
    ] as const;
    // The line is syntactically valid, but one of the taper collars
    // would cut outside the director's grant. Tamper with BOTH sides.
    const short = {
      ...request,
      frontages:
        request.frontages?.map((z) => (z.id === "goods" ? { ...z, publicLead: limited } : z)) ?? [],
    };
    const claimed = {
      ...plan,
      blockStreets: streets.map((r) =>
        r.publicLead?.[0][0] === -65 ? { ...r, publicLead: limited } : r,
      ),
    };
    expect(checkDistricts(short, claimed, kit)).toBe(false);
    expect(planSiteFrontier(short, claimed, kit.stock, kit).kind).toBe("Unresolved");
    expect(plan.placed).toEqual(before.plan.placed);
    expect(field.ports.filter((p) => p.lead)).toHaveLength(both ? 2 : 1);
    for (const p of field.ports) {
      if (!p.lead) {
        expect(p).toEqual(before.field.ports.find((q) => q.id === p.id));
        for (const i of [5, 7, 8])
          expect(buildFrontierBlock(field, [i, 1]).geometry).toEqual(
            buildFrontierBlock(before.field, [i, 1]).geometry,
          );
        continue;
      }
      const read = await inspectPublicLead(before.field, field, p);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.log("LEADS", seed, p.id, field.plan.seed, JSON.stringify(read));
    }
    for (const lot of plots) await inspectMetricFront(field, lot);
    const packet = {
      op: "frontier",
      version: "site:frontier/v1",
      plan,
      request,
      cell: [-5, 1],
      catalog: kit.metadata.lock,
    };
    expect(payload(packet, kit).op).toBe("frontier");
    expect(() => payload(packet, { ...kit })).toThrow();
    expect(() => payload({ ...packet, catalog: before.kit.metadata.lock }, before.kit)).toThrow();
    const stripped = streets.map((row) => {
      const copy = { ...row };
      delete copy.publicLead;
      return copy;
    });
    expect(checkDistricts(request, { ...plan, blockStreets: stripped }, kit)).toBe(false);
    expect(checkDistricts(before.request, plan, kit)).toBe(false);
    expect(checkDistricts(request, plan, before.kit)).toBe(false);
    const blocked = plots.map((p, i) =>
      i === 0 ? { ...p, item: { ...p.item, at: [-42, 11] as const } } : p,
    );
    expect(checkDistricts(request, { ...plan, districts: blocked }, kit)).toBe(false);
  },
  60000,
);

it("refuses a finite public axis over a live river and preserves the original edition", async () => {
  const base = districtInput();
  const west: SiteSketch = {
    ...base,
    rivers: 1,
    courses: [
      {
        id: "main",
        layer: "road",
        vertices: [
          [0, 11],
          [22, 11],
        ],
      },
      {
        id: "river",
        layer: "water",
        vertices: [
          [0, 19],
          [22, 19],
        ],
      },
    ],
    frontages:
      base.frontages?.filter((z) => z.min[0] < 0).map((z) => ({ ...z, end: [-4, 25] as const })) ??
      [],
  };
  const kit = await siteForLock(urbanLeadCatalog),
    prior = await siteForLock(urbanLateralCatalog);
  expect(() =>
    readSiteSketch(canonicalJson(commissioned(true)), sketchVocabulary(prior)),
  ).toThrow();
  const aligned = (at: Cell, end: Cell): SiteSketch => ({
    ...west,
    frontages:
      west.frontages?.map((z) =>
        z.id === "goods" ? { ...z, publicLead: [at, end] as const } : z,
      ) ?? [],
  });
  for (const bad of [aligned([-65, 11], [-13, 12]), aligned([-18, 11], [-13, 11])])
    expect(() => readSiteSketch(canonicalJson(bad), sketchVocabulary(kit))).toThrow();
  const control = await world(west, 70112, urbanLeadCatalog);
  const river = control.field.ports.find((p) => p.kind === "river" && p.out[0] === -1);
  if (!river) throw Error("Missing public river");
  // Derive the attempted axis from a measured procedural outlet, not from
  // a seed-specific guess or a painted strip which may not reach a port.
  const wet = river.at[1];
  expect(control.field.sample(-42, wet).water).toBe(true);
  await expect(world(aligned([-65, wet], [-13, wet]), 70112, urbanLeadCatalog)).rejects.toThrow(
    "Unresolved",
  );
}, 60000);

it("preserves finite public joins for every heading and available swing", () => {
  expect(auditLeadDraws()).toBe(1152);
});

it.each([70112, 4532])(
  "measures unchanged-prefix infill on legal signed streets (%i)",
  async (seed) => {
    const input = districtInput();
    const before = await world(input, seed, urbanLeadCatalog);
    const current = await world(input, seed, urbanCapacityCatalog);
    const evidence = inspectCapacity(before, current, seed === 70112);
    const changed = current.plots.filter((p) => !before.plots.some((q) => q.item.id === p.item.id));
    for (const p of changed) await inspectMetricFront(current.field, p);
    const spans = ({ field, streets }: typeof current) =>
      streets.map((r) => inspectContinuity(field, 0, slabAreas, undefined, r));
    const initial = spans(before),
      final = spans(current);
    const worst = (rows: typeof initial) => Math.max(...rows.map((s) => s.worst));
    const sum = (rows: typeof initial, k: "total" | "plates") => rows.reduce((c, s) => c + s[k], 0);
    expect(worst(final)).toBeLessThan(worst(initial));
    expect(sum(final, "total")).toBeGreaterThan(sum(initial, "total"));
    expect(sum(final, "plates")).toBeGreaterThan(sum(initial, "plates"));
    for (const [i, s] of final.entries()) {
      const previous = initial[i];
      if (!previous) throw Error("Missing earlier frontage");
      for (const side of ["minus", "plus"] as const) {
        expect(s[side].eligible.available).toBe(previous[side].eligible.available);
        expect(s[side].eligible.longest).toBeLessThanOrEqual(previous[side].eligible.longest);
        expect(s[side].eligible.occupied).toBeGreaterThanOrEqual(previous[side].eligible.occupied);
      }
    }
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("GAP-READ", seed, JSON.stringify({ evidence, initial, final }));
  },
  60000,
);

// One short, northbound mixed-use frontage. Moving the same directed
// line sideways keeps the service mix, cost envelope and public lead fixed.
// No frontage address, floor plan, heading or provider is prescribed.
function compactDistrict(phase: 0 | 1): SiteSketch {
  const district = {
    min: [5, -61],
    end: [43, -8],
    subdivide: true,
    sharedGrade: true,
    pageSeam: true,
    sideSeam: true,
  } as const;
  const masonry = { period: 0.52, hue: 27, richness: 0.42 },
    metal = { period: 0.86, hue: 207, richness: 0.74 };
  return {
    size: 23,
    cellSize: 6.25,
    relief: 1.05,
    vegetation: 0.32,
    lakes: 0,
    rivers: 0,
    style: { period: 0.79, hue: 61, richness: 0.59 },
    items: [{ id: "beacon", form: "lamp", pin: [17, 5] }],
    samples: [],
    links: [],
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [
          [11, 0],
          [11, 22],
        ],
      },
    ],
    frontages: [
      {
        ...district,
        id: "courts",
        type: "built:Dwelling",
        count: [4, 5],
        floors: [1, 2],
        style: masonry,
        continuity: true,
        promenade: [
          [34 + phase, -55],
          [28 + phase, -15],
        ],
      },
      {
        ...district,
        id: "residents",
        type: "built:MultiFamily",
        count: [2, 3],
        floors: [2, 4],
        walkWidth: 1.15,
      },
      {
        ...district,
        id: "market",
        type: "built:Shop",
        count: [2, 3],
        floors: [1, 2],
        publicLead: [
          [11, -55],
          [11, -15],
        ],
      },
      {
        ...district,
        id: "office",
        type: "built:Office",
        count: [1, 2],
        floors: [5, 7],
        style: metal,
      },
    ],
  };
}
/** @param seed - Independent native variant draw. @param phase - Authored
 * station offset, not a search hint or desired result.
 * @returns Actual cold street metrics and the untouched Director command. */
async function compactReview(seed: number, phase: 0 | 1) {
  const input = compactDistrict(phase);
  const { field, kit, request, plan, plots, streets } = await world(
    input,
    seed,
    urbanCapacityCatalog,
  );
  const [street] = streets;
  if (!street?.promenade || streets.length !== 1) throw Error("No oblique public street");
  expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([17, 5]);
  expect(checkDistricts(request, plan, kit)).toBe(true);
  const profile = await inspectPromenade(field, street, 1);
  expect(profile.pages).toBeGreaterThan(4);
  expect(profile.slope).toBeCloseTo(-1 / 6, 10);
  expect(street.walkWidth).toBe(1.15);
  // Measure the entire independent census including all affected neighbors;
  // not only the set of owner pages or one side of each foundation cut.
  const budget = new SpatialBudget(denseProofWork);
  expect(auditDensePages(request, plan, kit, budget)).toBe("Fits");
  const coverage = inspectContinuity(field, 1, slabAreas);
  // Count each untrimmed pad exactly once. Ground plates are independently
  // summed from the clipped indexed halves by inspectContinuity instead.
  let foundations = 0,
    stockOwners = 0,
    cuts = 0;
  const counts = [];
  let smallest = Infinity;
  for (const role of input.frontages ?? []) {
    const served = plots.filter((p) => p.zone === role.id);
    expect(served.length).toBeGreaterThanOrEqual(role.count[0]);
    expect(served.length).toBeLessThanOrEqual(role.count[1]);
    counts.push(served.length);
    for (const lot of served) {
      const { item, frontNormal: n } = lot;
      if (!n) throw Error("Missing physical frontage");
      expect(n[1] + n[0] * profile.slope).toBeCloseTo(0, 10);
      expect(item.style).toEqual(role.style ?? input.style);
      expect(item.floors).toBeGreaterThanOrEqual(role.floors?.[0] ?? 1);
      expect(item.floors).toBeLessThanOrEqual(role.floors?.[1] ?? 12);
      foundations += item.width * item.depth * plan.cellSize ** 2;
      if (occupiedPages(item).length > 1) {
        const proof = await inspectSplit(field, lot, slabAreas, 1);
        smallest = Math.min(...proof.sections, smallest);
        cuts++;
      } else await inspectMetricFront(field, lot);
      stockOwners++;
    }
  }
  expect(new Set(plots.map((p) => p.item.id)).size).toBe(stockOwners);
  expect(new Set(plots.map((p) => p.item.form)).size).toBe(4);
  expect(coverage.minus.owners + coverage.plus.owners).toBe(stockOwners);
  expect(coverage.plates).toBeLessThan(foundations);
  expect(cuts).toBe(4);
  expect(smallest).toBeGreaterThan(1);
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.log(
      "COMPACT",
      seed,
      phase,
      JSON.stringify({ profile, coverage, foundations, cuts, counts, smallest, work: budget.used }),
    );
  return { coverage, plots, plan, request, kit, counts };
}
it.each([
  [45813, 10],
  [7376, 11],
] as const)(
  "checks compact mixed frontage after a lateral station shift (%i)",
  async (seed, shiftedCount) => {
    const a = await compactReview(seed, 0);
    const b = await compactReview(seed, 1);
    expect(a.counts).toEqual([5, 2, 2, 1]);
    expect(b.counts).toEqual([shiftedCount - 6, 2, 3, 1]);
    expect(a.plots.length).toBe(10);
    expect(b.plots.length).toBe(shiftedCount);
    expect(a.coverage.length).toBe(b.coverage.length);
    expect(a.plan.placed).toEqual(b.plan.placed);
    // The west side pays for this trade: do not mistake a smaller maximum
    // for a reduction in every individual gap, or a larger building count.
    expect(b.coverage.minus.all.longest).toBeGreaterThan(a.coverage.minus.all.longest);
    expect(b.coverage.plus.all.longest).toBeLessThan(a.coverage.plus.all.longest);
    expect(b.coverage.worst).toBeLessThan(a.coverage.worst);
    expect(b.coverage.total).toBeGreaterThan(a.coverage.total);
    expect(b.coverage.plates).toBeGreaterThan(a.coverage.plates);
    expect(checkDistricts(a.request, b.plan, a.kit)).toBe(false);
  },
  60000,
);
it("compact mixed frontage never drops the hard minimum when the wider survey exceeds its proof allowance", async () => {
  // Changing survey pitch is a different metric problem, not a scalar
  // enlargement of the same stock. world() checks the journal is untouched.
  await expect(
    world({ ...compactDistrict(0), cellSize: 6.5 }, 45813, urbanCapacityCatalog),
  ).rejects.toThrow('"reason":"BudgetExceeded"');
}, 45000);

it.each([
  { seed: 70112, lead: true },
  { seed: 4532, lead: false },
  { seed: 70691, lead: true },
])(
  "measures front-only grants over both oblique streets ($seed)",
  async ({ seed, lead }) => {
    const original = lead ? commissioned(true) : districtInput();
    const input: SiteSketch = {
      ...original,
      frontages: original.frontages?.map((z) => ({ ...z, pageSeam: true as const })) ?? [],
    };
    const before = await world(original, seed, urbanCapacityCatalog);
    const current = await world(input, seed, urbanCapacityCatalog);
    const evidence = await inspectFrontCuts(before, current);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("FRONT-ONLY", seed, JSON.stringify(evidence));
  },
  60000,
);

// Only the required number of roles is fixed. Instance dimensions, variants
// and lawful stations still come from the installed stock and the signed
// field. Reorient the *entire* authored request, never the generated result.
function exactSurvey(base: SiteSketch, flip: boolean, counts?: readonly number[]): SiteSketch {
  const turn = (p: Cell): Cell => (flip ? [p[1], p[0]] : p);
  const pair = ([a, b]: readonly [Cell, Cell]) => [turn(a), turn(b)] as const;
  return {
    ...base,
    items: base.items.map((q) => ({ ...q, ...(q.pin && { pin: turn(q.pin) }) })),
    courses: base.courses?.map((r) => ({ ...r, vertices: r.vertices.map(turn) })) ?? [],
    frontages:
      base.frontages?.map((q, i) => {
        const c = counts?.[i] ?? q.count[0];
        return {
          ...q,
          min: turn(q.min),
          end: turn(q.end),
          count: [c, c] as const,
          ...(q.publicLead && { publicLead: pair(q.publicLead) }),
          ...(q.promenade && { promenade: pair(q.promenade) }),
        };
      }) ?? [],
  };
}

type ColdSurvey = Awaited<ReturnType<typeof world>>;

// Sort by tangent, not by the generated address: an honest move changes
// the ID. Neither side, order, heights, styles nor pad sizes may be traded.
function sideRoster(q: ColdSurvey, axis: 0 | 1) {
  return q.plots
    .slice()
    .sort((a, b) => a.item.turn - b.item.turn || a.front[axis] - b.front[axis])
    .map(({ zone, item, port }) => ({
      port,
      zone,
      bearing: item.turn,
      form: item.form,
      width: item.width,
      depth: item.depth,
      floors: item.floors,
      style: item.style,
      y: item.y,
    }));
}

function gapRead(q: ColdSurvey, axis: 0 | 1) {
  const budget = new SpatialBudget(denseProofWork);
  expect(checkDistricts(q.request, q.plan, q.kit)).toBe(true);
  expect(auditDensePages(q.request, q.plan, q.kit, budget)).toBe("Fits");
  return {
    work: budget.used,
    rows: q.streets.map((r) => inspectContinuity(q.field, axis, slabAreas, undefined, r)),
  };
}

it.each([
  { seed: 70691, compact: false, flip: false, gains: 2 },
  { seed: 70112, compact: false, flip: true, gains: 1 },
  { seed: 27542, compact: true, flip: true, gains: 0 },
])(
  "measured gaps respect both sides, retained walls and a pinned local owner ($seed)",
  async ({ seed, compact, flip, gains }) => {
    const input = compact
      ? exactSurvey(compactDistrict(1), flip, [4, 2, 3, 1])
      : exactSurvey(commissioned(true), flip);
    const axis = compact === flip ? 0 : 1;
    const before = await world(input, seed, urbanCapacityCatalog);
    const after = await world(input, seed, urbanSpacingCatalog);
    expect(after.request).toEqual(before.request);
    expect(after.streets).toEqual(before.streets);
    expect(after.plan.placed).toEqual(before.plan.placed);
    const pin = input.items[0];
    expect(after.plan.placed.find((p) => p.id === pin?.id)?.at).toEqual(pin?.pin);
    expect(after.plots.length).toBe(compact ? 10 : 12);
    expect(sideRoster(after, axis)).toEqual(sideRoster(before, axis));
    const first = gapRead(before, axis),
      last = gapRead(after, axis);
    let improved = 0,
      extraWall = 0;
    for (const [i, row] of first.rows.entries()) {
      const next = last.rows[i];
      if (!next) throw Error("An entire public arm disappeared");
      expect(next.plates + 0.01).toBeGreaterThanOrEqual(row.plates);
      for (const side of ["minus", "plus"] as const) {
        const old = row[side],
          now = next[side];
        expect(now.owners).toBe(old.owners);
        expect(now.all.longest).toBeLessThanOrEqual(old.all.longest + 0.0001);
        expect(now.all.occupied).toBeGreaterThanOrEqual(old.all.occupied - 0.0001);
        if (old.all.longest - now.all.longest > 5) improved++;
        extraWall += now.all.occupied - old.all.occupied;
      }
    }
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("MASONRY", seed, JSON.stringify({ first, last }));
    expect(improved).toBe(gains);
    if (compact) {
      // The tempting larger displacement would lengthen a real opposite gap.
      // A complete world must remain unchanged where no improvement fits.
      expect(after.plots).toEqual(before.plots);
      expect(last).toEqual(first);
    } else {
      expect(extraWall).toBeGreaterThan(1);
      const moved = after.plots.filter((p) => !before.plots.some((q) => q.item.id === p.item.id));
      expect(moved.length).toBeGreaterThan(0);
      for (const lot of moved) await inspectMetricFront(after.field, lot);
      const tampered = after.plots.map((p) =>
        moved.includes(p) ? { ...p, advanceMm: (p.advanceMm ?? 0) + 1 } : p,
      );
      expect(checkDistricts(after.request, { ...after.plan, districts: tampered }, after.kit)).toBe(
        false,
      );
      const packet = {
        op: "frontier",
        version: "site:frontier/v1",
        plan: after.plan,
        request: after.request,
        cell: [0, 0],
        catalog: urbanSpacingCatalog,
      };
      expect(payload(packet, after.kit).op).toBe("frontier");
      expect(() => payload(packet, before.kit)).toThrow();
    }
  },
  60000,
);

// Commission a fraction of *all* signed frontage per side, not a number
// of lots, their projected collars or two services sharing one slab.
function requiredWalls(flip: boolean, share: number): SiteSketch {
  const source = exactSurvey(compactDistrict(1), flip, flip ? [3, 3, 3, 1] : [2, 3, 4, 1]);
  return {
    ...source,
    frontages:
      source.frontages?.map((z) => (z.id === "residents" ? { ...z, wallShare: share } : z)) ?? [],
  };
}

it.each([
  { seed: 729, flip: false, share: 0.35 },
  { seed: 34921, flip: true, share: 0.33 },
])(
  "holds a real wall share on both entire sides of one short street ($seed)",
  async ({ seed, flip, share }) => {
    const axis = flip ? 0 : 1;
    const input = requiredWalls(flip, share);
    const prior = await siteForLock(urbanSpacingCatalog);
    expect(() => readSiteSketch(canonicalJson(input), sketchVocabulary(prior))).toThrow();
    const without = {
      ...input,
      frontages:
        input.frontages?.map((z) => {
          const copy = { ...z };
          delete copy.wallShare;
          return copy;
        }) ?? [],
    };
    const control = await world(without, seed, urbanSpacingCatalog);
    const q = await world(input, seed, urbanWallShareCatalog);
    expect(q.request.frontages).toEqual(input.frontages);
    expect(q.streets).toEqual(control.streets);
    expect(q.plan.placed).toEqual(control.plan.placed);
    expect(q.plots).toHaveLength(10);
    expect(new Set(q.plots.map((p) => p.item.form)).size).toBe(4);
    expect(new Set(q.plots.map((p) => p.item.floors)).size).toBeGreaterThan(2);
    expect(new Set(q.plots.map((p) => p.item.width * p.item.depth)).size).toBeGreaterThan(1);
    for (const demand of input.frontages ?? [])
      expect(q.plots.filter((p) => p.zone === demand.id)).toHaveLength(demand.count[0]);
    const [street] = q.streets;
    if (!street) throw Error("Missing measured street");
    const {
      rows: [row],
      work,
    } = gapRead(q, axis);
    if (!row) throw Error("Missing wall metrics");
    // The existing independent reader's 'whole' includes both transition
    // strips. Add the two complete endpoint hubs, even where unbuildable.
    const length = row.whole + 2 * q.plan.cellSize;
    const small = Math.min(row.minus.all.occupied, row.plus.all.occupied) / length;
    const mean = row.total / (2 * length);
    expect(length).toBeCloseTo(259.311, 3);
    expect(small).toBeGreaterThanOrEqual(share);
    expect(mean).toBeGreaterThan(small);
    // A threshold between the shorter side and the mean would pass an
    // aggregate-only or clipped denominator test. Never accept it.
    const stricter = (small + mean) / 2;
    const raised = {
      ...q.request,
      frontages:
        q.request.frontages?.map((z) => (z.wallShare ? { ...z, wallShare: stricter } : z)) ?? [],
    };
    expect(checkDistricts(raised, q.plan, q.kit)).toBe(false);
    const amended = {
      ...q.request,
      frontages:
        q.request.frontages?.map((z) => (z.wallShare ? { ...z, wallShare: small + 0.00001 } : z)) ??
        [],
    };
    expect(checkDistricts(amended, q.plan, q.kit)).toBe(false);
    const packet = {
      op: "frontier",
      version: "site:frontier/v1",
      request: q.request,
      plan: q.plan,
      cell: [0, 0],
      catalog: q.kit.metadata.lock,
    };
    expect(payload(packet, q.kit).op).toBe("frontier");
    expect(() => payload({ ...packet, catalog: prior.metadata.lock }, prior)).toThrow();
    if (!flip) {
      const old = inspectContinuity(control.field, axis, slabAreas);
      expect(Math.min(old.plus.all.occupied, old.minus.all.occupied)).toBeLessThan(share * length);
      expect(old.total).toBeGreaterThan(share * 2 * length);
      expect(q.plots).not.toEqual(control.plots);
      expect(checkDistricts(q.request, control.plan, q.kit)).toBe(false);
    } else expect(q.plots).toEqual(control.plots);
    const profile = await inspectPromenade(q.field, street, axis);
    const access = await inspectOppositeAccess(q.field, axis);
    let cuts = 0;
    for (const owner of q.plots) {
      if (occupiedPages(owner.item).length === 2) {
        await inspectSplit(q.field, owner, slabAreas, 1);
        cuts++;
      } else await inspectMetricFront(q.field, owner);
    }
    expect(cuts).toBeGreaterThan(0);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("WALLSHARE", seed, JSON.stringify({ row, work, length, profile, access, cuts }));
  },
  90000,
);
it("rejects an impossible real wall share without publishing the lower target", async () => {
  await expect(world(requiredWalls(false, 1), 729, urbanWallShareCatalog)).rejects.toThrow(
    /Unresolved/,
  );
  const kit = await siteForLock(urbanWallShareCatalog);
  const checked = (s: SiteSketch) => readSiteSketch(canonicalJson(s), sketchVocabulary(kit));
  const input = requiredWalls(true, 0.3);
  for (const t of [-0.5, 0, 1.001]) expect(() => checked(requiredWalls(true, t))).toThrow();
  const changed = (patch: object) => ({
    ...input,
    frontages: input.frontages?.map((z) => (z.id === "courts" ? { ...z, ...patch } : z)) ?? [],
  });
  expect(() => checked(changed({ wallShare: 0.1 }))).toThrow();
  expect(() => checked(changed({ count: [3, 4] }))).toThrow();
  expect(() => checked(changed({ promenade: null }))).toThrow();
}, 30000);

it("keeps the real wall share when a disjoint optional page exhausts its allowance", async () => {
  const source = districtInput();
  // Only the west survey has a measured minimum. The eastern services
  // retain variable upper counts but cannot supply that frontage.
  const input: SiteSketch = {
    ...source,
    frontages:
      source.frontages?.map((z) =>
        z.min[0] < 0
          ? {
              ...z,
              count: [z.count[0], z.count[0]] as const,
              ...(z.id === "goods" && { wallShare: 0.06 }),
            }
          : z,
      ) ?? [],
  };
  const { plan, kit, request, plots } = await world(input, 70112, urbanWallShareCatalog);
  const base = { ...plan };
  delete base.districts;
  delete base.blockStreets;
  const mandatory = input.frontages?.reduce((n, z) => n + z.count[0], 0) ?? 0;
  expect(plots.length).toBeGreaterThan(mandatory);
  const decisions = new SignedPlanTrace();
  const serve = (cap: number) =>
    populateDistricts(request, { kind: "Witness", plan: base, work: 0 }, kit, {
      signal,
      retained: false,
      decisions,
      dense: new SpatialBudget(cap),
    });
  // Charge the actual approved terrain and all native stock on the
  // original roster. No mock page receipt or synthetic role may pass.
  const kept = serve(240000);
  if (kept.kind !== "Witness") throw Error(canonicalJson(kept));
  expect(kept.plan.districts?.length).toBe(mandatory);
  expect(kept.plan.blockStreets).toEqual(plan.blockStreets);
  expect(checkDistricts(request, kept.plan, kit)).toBe(true);
  expect(decisions.attributes()["scenurgy.site.signed.work_limit"]).toBe(1);
  expect(serve(1)).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
}, 30000);

// Cover the full survey shape domain independently of generation. Reversing
// the endpoints, moving far from origin and swapping lateral sign do not
// turn a legal station ratio into an approximate or nearest-bin direction.
it("preserves every old bearing and every exact bounded endpoint ratio", () => {
  let additions = 0;
  for (let span = 24; span <= 124; span++)
    for (let drift = 6; drift * 4 <= span; drift++) {
      const rise = span % 2 ? -drift : drift;
      const a: Cell = [-830921, 413901];
      const b: Cell = [a[0] + span + 4, a[1] + rise];
      const prior = promenadeFrame([a, b]);
      const frame = promenadeFrame([b, a], true);
      if (!frame) throw Error("Lost an exact bounded station ratio");
      expect(frame.run * rise).toBe(span * frame.rise);
      if (prior) expect(frame).toEqual(prior);
      else {
        additions++;
        expect(frame.run).toBe(span);
        expect(isStreetNormal([-frame.rise, frame.run])).toBe(false);
      }
      expect(isStreetNormal([-frame.rise, frame.run], true)).toBe(true);
    }
  expect(additions).toBeGreaterThan(1000);
  expect(
    promenadeFrame(
      [
        [0, 0],
        [129, 7],
      ],
      true,
    ),
  ).toBeUndefined();
  expect(
    promenadeFrame(
      [
        [0, 0],
        [39, 6.5],
      ],
      true,
    ),
  ).toBeUndefined();
  expect(isStreetNormal([36, 6], true)).toBe(false); // old 12:2 is canonical
});

function convergingBlock(): SiteSketch {
  const base = exactSurvey(compactDistrict(1), false, [3, 2, 3, 1]);
  const port = (right: boolean) =>
    (base.frontages ?? []).map((z) => {
      const x = right ? 18 : 4;
      return {
        ...z,
        id: (right ? "east" : "west") + z.id,
        min: [right ? 11 : -22, -61] as const,
        end: [right ? 45 : 11, -8] as const,
        ...(z.promenade && {
          promenade: right
            ? ([
                [34, -56],
                [27, -15],
              ] as const)
            : ([
                [-12, -54],
                [-6, -15],
              ] as const),
        }),
        ...(z.publicLead && {
          publicLead: [
            [x, right ? -56 : -54],
            [x, -15],
          ] as const,
        }),
        ...(z.id === "residents" && { wallShare: 0.2 }),
      };
    });
  return {
    ...base,
    size: 23,
    relief: 1.8,
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [
          [4, 0],
          [4, 10],
          [18, 10],
          [18, 0],
        ],
      },
    ],
    frontages: [...port(false), ...port(true)],
  };
}

// The two existing public outlets share one local U. The authored district
// supplies use counts, grade permissions and ranges, never a lot address,
// provider ID, exact height or building pose.
it("ties two nonparallel exact bearing fronts to one occupied survey", async () => {
  const input = convergingBlock();
  const previous = await siteForLock(urbanWallShareCatalog);
  expect(() => readSiteSketch(canonicalJson(input), sketchVocabulary(previous))).toThrow(/eighths/);
  const q = await world(input, 34921, urbanBearingCatalog);
  expect(q.plan.placed.find((p) => p.id === "beacon")?.at).toEqual([17, 5]);
  expect(q.plots).toHaveLength(18);
  expect(new Set(q.plots.map((p) => p.item.id)).size).toBe(18);
  expect(new Set(q.plots.map((p) => p.item.form)).size).toBe(4);
  expect(new Set(q.plots.map((p) => p.item.floors)).size).toBeGreaterThan(3);
  expect(new Set(q.plots.map((p) => p.item.width * p.item.depth)).size).toBeGreaterThan(1);
  expect(new Set(q.streets.map((r) => r.port)).size).toBe(2);
  for (const role of input.frontages ?? []) {
    expect(q.plots.filter((p) => p.zone === role.id)).toHaveLength(role.count[0]);
  }
  const { rows, work } = gapRead(q, 1);
  const profiles = [];
  for (const [i, r] of q.streets.entries()) {
    const east = r.promenade?.every((p) => p[0] > 0);
    const [run, rise] = east ? ([37, -7] as const) : ([35, 6] as const);
    const trace = await inspectPromenade(q.field, r, 1);
    expect(trace.slope).toBeCloseTo(rise / run, 12);
    expect(r.walkWidth).toBe(1.15);
    const row = rows[i];
    if (!row) throw Error("Missing near-wall measurement");
    const length = row.whole + 2 * q.plan.cellSize;
    expect(row.minus.all.occupied / length).toBeGreaterThanOrEqual(0.2);
    expect(row.plus.all.occupied / length).toBeGreaterThanOrEqual(0.2);
    profiles.push({ trace, length, row });
    for (const p of q.plots.filter((p) => p.port === r.port)) {
      const normal = p.frontNormal;
      if (!normal) throw Error("Missing native normal");
      expect(Math.abs(normal[0])).toBe(run);
      expect(normal[0] * rise + normal[1] * run).toBe(0);
    }
  }
  let cuts = 0;
  for (const p of q.plots) {
    if (occupiedPages(p.item).length === 2) {
      await inspectSplit(q.field, p, slabAreas, 1);
      cuts++;
    } else await inspectMetricFront(q.field, p);
  }
  expect(cuts).toBeGreaterThan(0);
  const access = await inspectOppositeAccess(q.field, 1);
  const packet = {
    op: "frontier",
    version: "site:frontier/v1",
    request: q.request,
    plan: q.plan,
    cell: [4, -5],
    catalog: q.kit.metadata.lock,
  };
  expect(payload(packet, q.kit).op).toBe("frontier");
  expect(() => payload({ ...packet, catalog: previous.metadata.lock }, previous)).toThrow();
  // Even the very same direction at a noncanonical integer scale is not
  // an authorized receipt. A different real street's tangent fails too.
  const p = q.plots[0],
    donor = q.plots.find((o) => o.port !== p?.port);
  if (!p?.frontNormal || !donor?.frontNormal) throw Error("Missing authenticated normals");
  const n = p.frontNormal;
  const transplanted: Cell[] = [donor.frontNormal, [2 * n[0], 2 * n[1]]];
  for (const normal of transplanted) {
    const districts = q.plots.map((o) => (o === p ? { ...o, frontNormal: normal } : o));
    expect(checkDistricts(q.request, { ...q.plan, districts }, q.kit)).toBe(false);
  }

  if (process.env.SCENURGY_WRITE_STREET_PLAN === "1") {
    const { buildSiteGeometry } = await import("@scenurgy/settlement-pack");
    const { writeBearingPlan } = await import("./street-bearing-plan");
    console.log(
      "BEARCPU",
      writeBearingPlan(
        q.field,
        buildSiteGeometry(q.plan, "near", 0, q.plan.size, undefined, q.kit.stock),
      ),
    );
  }
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.log(
      "BEARPLAN",
      JSON.stringify({ work, cuts, access, profiles, floors: q.plots.map((p) => p.item.floors) }),
    );
}, 90000);
function singleBearing(flip: boolean): SiteSketch {
  const base = exactSurvey(compactDistrict(1), flip, [3, 2, 3, 1]);
  const xy = (x: number, z: number): Cell => (flip ? [z, x] : [x, z]);
  const anchors = flip
    ? ([xy(26, -54), xy(32, -15)] as const)
    : ([xy(34, -56), xy(27, -15)] as const);
  return {
    ...base,
    relief: 2.54,
    frontages:
      base.frontages?.map((z) => ({
        ...z,
        ...(z.promenade && { promenade: anchors }),
        ...(z.publicLead && { publicLead: [xy(11, flip ? -54 : -56), xy(11, -15)] as const }),
        ...(z.id === "residents" && { wallShare: 0.22 }),
      })) ?? [],
  };
}

it.each([
  { flip: true, seed: 34921 },
  { flip: false, seed: 729 },
])(
  "proves each exact bearing kept both entrances supported ($seed)",
  async ({ flip, seed }) => {
    const axis = flip ? 0 : 1;
    const q = await world(singleBearing(flip), seed, urbanBearingCatalog);
    const {
      rows: [row],
      work,
    } = gapRead(q, axis);
    const [route] = q.streets;
    if (!route || !row) throw Error("Missing transposed route");
    const profile = await inspectPromenade(q.field, route, axis);
    expect(profile.slope).toBeCloseTo(flip ? 6 / 35 : -7 / 37, 12);
    const access = await inspectOppositeAccess(q.field, axis);
    expect(access.distance).toBeGreaterThan(30);
    for (const p of q.plots) {
      if (!p.frontNormal) throw Error("Missing transposed metric normal");
      const [x, z] = p.frontNormal;
      expect(Math.abs(flip ? z : x)).toBe(flip ? 35 : 37);
      expect(flip ? x * 35 + z * 6 : z * 37 - x * 7).toBe(0);
    }
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("BEARTRANSPOSE", JSON.stringify({ seed, work, row, profile, access }));
  },
  60000,
);
it("bearing authority refuses an impossible fit without snapping or omitting a role", async () => {
  const source = singleBearing(true),
    kit = await siteForLock(urbanBearingCatalog);
  const updated = (delta: object) => ({
    ...source,
    frontages: source.frontages?.map((z) => (z.promenade ? { ...z, ...delta } : z)) ?? [],
  });
  expect(() =>
    readSiteSketch(
      canonicalJson(
        updated({
          promenade: [
            [-54, 26],
            [-15, 35],
          ],
        }),
      ),
      sketchVocabulary(kit),
    ),
  ).toThrow();
  await expect(
    world(
      {
        ...source,
        frontages: source.frontages?.map((z) => (z.wallShare ? { ...z, wallShare: 1 } : z)) ?? [],
      },
      34921,
      urbanBearingCatalog,
    ),
  ).rejects.toThrow(/Unresolved/);
}, 30000);

// Exactly the same compact request as the coverage experiment. The gap
// and share are deliberately commissioned by two different services, not
// on two different roads. Neither one can count only its own occupants.
function restrictGap(input: SiteSketch, metres: number): SiteSketch {
  return {
    ...input,
    frontages: input.frontages?.map((z) => (z.promenade ? { ...z, maxWallGap: metres } : z)) ?? [],
  };
}
it.each([
  { seed: 729, flip: false, share: 0.35 },
  { seed: 34921, flip: true, share: 0.33 },
])(
  "holds the maximum street-wall gap on both measured sides ($seed)",
  async ({ seed, flip, share }) => {
    const axis = flip ? 0 : 1;
    const input = requiredWalls(flip, share);
    const bounded = restrictGap(input, 42);
    const prior = await world(input, seed, urbanBearingCatalog);
    const q = await world(bounded, seed, urbanGapCatalog);
    expect(q.request.frontages).toEqual(bounded.frontages);
    expect(q.streets).toEqual(prior.streets);
    expect(q.plan.placed).toEqual(prior.plan.placed);
    expect(q.plots).toHaveLength(10);
    expect(new Set(q.plots.map((p) => p.item.form)).size).toBe(4);
    expect(new Set(q.plots.map((p) => p.item.width * p.item.depth)).size).toBeGreaterThan(1);
    expect(new Set(q.plots.map((p) => p.item.floors)).size).toBeGreaterThan(2);
    for (const g of bounded.frontages ?? [])
      expect(q.plots.filter((p) => p.zone === g.id)).toHaveLength(g.count[0]);
    const before = gapRead(prior, axis),
      after = gapRead(q, axis);
    const [old] = before.rows,
      [row] = after.rows,
      [street] = q.streets;
    if (!old || !row || !street) throw Error("Missing declared street");
    const whole = row.whole + 2 * q.plan.cellSize;
    expect(whole).toBeCloseTo(259.311, 3);
    expect(old.length).toBeCloseTo(row.length, 8);
    expect(old.worst).toBeGreaterThan(51);
    expect(row.worst).toBeLessThanOrEqual(42);
    expect(row.worst).toBeLessThan(old.worst - 9);
    for (const side of [old.minus, old.plus, row.minus, row.plus]) {
      expect(side.all.occupied).toBeGreaterThanOrEqual(share * whole);
      expect(side.all.available).toBeCloseTo(row.length, 8);
    }
    // A command with the observed mean would pass an aggregate-only check.
    // One side failing by a single centimetre must still veto the publication.
    for (const limit of [(row.minus.all.longest + row.plus.all.longest) / 2, row.worst - 0.01]) {
      const raised = {
        ...q.request,
        frontages:
          q.request.frontages?.map((z) => (z.maxWallGap ? { ...z, maxWallGap: limit } : z)) ?? [],
      };
      expect(checkDistricts(raised, q.plan, q.kit)).toBe(false);
    }
    expect(checkDistricts(q.request, prior.plan, q.kit)).toBe(false);
    expect(checkDistricts(q.request, q.plan, prior.kit)).toBe(false);
    const packet = {
      op: "frontier",
      version: "site:frontier/v1",
      request: q.request,
      plan: q.plan,
      cell: [0, 0],
      catalog: q.kit.metadata.lock,
    };
    expect(payload(packet, q.kit).op).toBe("frontier");
    expect(() => payload({ ...packet, catalog: prior.kit.metadata.lock }, prior.kit)).toThrow();
    expect(() => readSiteSketch(canonicalJson(bounded), sketchVocabulary(prior.kit))).toThrow();
    const profile = await inspectPromenade(q.field, street, axis);
    let cuts = 0;
    for (const p of q.plots) {
      if (occupiedPages(p.item).length === 2) {
        await inspectSplit(q.field, p, slabAreas, 1);
        cuts++;
      } else await inspectMetricFront(q.field, p);
    }
    expect(cuts).toBeGreaterThan(0);
    expect(street.walkWidth).toBe(1.15);
    const access = await inspectOppositeAccess(q.field, axis);
    expect(access.distance).toBeGreaterThan(25);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("WALLGAP", seed, JSON.stringify({ before, after, whole, profile, cuts, access }));
  },
  90000,
);

it("rejects an unattainable maximum street-wall gap without dropping it", async () => {
  const bounded = restrictGap(requiredWalls(false, 0.35), 0.001);
  // No occupancy waiver: a valid but impossible limit reaches the actual
  // planner and cannot replace the original journal with a partial plan.
  await expect(world(bounded, 729, urbanGapCatalog)).rejects.toThrow(/Unresolved/);
  const kit = await siteForLock(urbanGapCatalog);
  const checked = (s: SiteSketch) => readSiteSketch(canonicalJson(s), sketchVocabulary(kit));
  for (const gap of [-1, 0]) expect(() => checked(restrictGap(bounded, gap))).toThrow();
  const edited = (change: object) => ({
    ...bounded,
    frontages:
      bounded.frontages?.map((z) => (z.id === "residents" ? { ...z, ...change } : z)) ?? [],
  });
  expect(() => checked(edited({ maxWallGap: 0.2 }))).toThrow();
  expect(() => checked(edited({ count: [3, 4] }))).toThrow();
  expect(() => checked(edited({ walkWidth: null }))).toThrow();
}, 45000);

it("keeps an unrestricted draw and accepts a standalone maximum street-wall gap", async () => {
  const source = requiredWalls(false, 0.35);
  const before = await world(source, 729, urbanBearingCatalog);
  const unbounded = await world(source, 729, urbanGapCatalog);
  expect(unbounded.plots).toEqual(before.plots);
  expect(unbounded.streets).toEqual(before.streets);
  // The existing 51.25 m unbroken opening is acceptable under a
  // 55 m limit; it is not a reason to reject an otherwise legal plan.
  const broad = {
    ...unbounded.request,
    frontages:
      unbounded.request.frontages?.map((z) => (z.promenade ? { ...z, maxWallGap: 55 } : z)) ?? [],
  };
  expect(checkDistricts(broad, unbounded.plan, unbounded.kit)).toBe(true);
  // A measured maximum is not a soft continuity preference. Do not
  // require the fraction or the preference to enable the independent test.
  const alone = {
    ...source,
    frontages:
      source.frontages?.map((z) => {
        const copy = { ...z };
        delete copy.wallShare;
        delete copy.continuity;
        return copy;
      }) ?? [],
  };
  const q = await world(restrictGap(alone, 42), 729, urbanGapCatalog);
  const {
    rows: [row],
  } = gapRead(q, 1);
  if (!row) throw Error("Missing recovered gap");
  expect(row.worst).toBeLessThanOrEqual(42);
}, 60000);

// Same two independent groups, an original house pin and a beacon. Only
// the client selects which service receives the high-rise floor grants.
// Native planning must not infer a centre from cardinal position.
function linkedRequest(row: number, flip: boolean, core: "west" | "east") {
  const base = convergingBlock();
  const local = exactSurvey(
    { ...base, items: [...base.items, { id: "lookout", form: "house", pin: [6, 6] }] },
    flip,
  );
  const station = (x: number): Cell => (flip ? [row, x] : [x, row]);
  const pair = [station(4), station(18)] as const;
  const frontages = (local.frontages ?? []).map((z) => {
    const high = z.id.startsWith(core);
    const levels =
      z.type === "built:Office"
        ? high
          ? 12
          : 3
        : z.type === "built:Shop"
          ? high
            ? 5
            : 1
          : z.type === "built:MultiFamily"
            ? high
              ? 6
              : 2
            : 1;
    return {
      ...z,
      ...(z.publicLead && {
        crossLink: z.id.startsWith("east") ? ([pair[1], pair[0]] as const) : pair,
      }),
      floors: [levels, levels] as const,
    };
  });
  return { ...local, frontages };
}

function withoutLink<T extends { readonly crossLink?: readonly [Cell, Cell] }>(record: T) {
  const copy = { ...record };
  Reflect.deleteProperty(copy, "crossLink");
  return copy;
}

async function recordedDistricts(q: ColdSurvey, core: "west" | "east") {
  const { throughDoors, compiledFloors } = await import("./street-link");
  expect(q.plots).toHaveLength(18);
  expect(q.plan.placed.find((p) => p.id === "beacon")?.at).toEqual([17, 5]);
  expect(q.plan.placed.find((p) => p.id === "lookout")?.at).toEqual([6, 6]);
  const { rows, work } = gapRead(q, 1);
  const link = q.streets[0]?.crossLink;
  if (!link) throw Error("Missing public handoff");
  expect(q.streets).toHaveLength(2);
  const measures = q.streets.map((s, i) => {
    const role = q.request.frontages?.find((z) => z.id === s.zone);
    const survey = rows[i];
    if (!role || !s.crossLink || !survey) throw Error("Incomplete street");
    const side = s.zone.startsWith("east") ? "east" : "west";
    const high = side === core;
    const { data, top, area, base } = compiledFloors(q.field, s.port);
    const land = (role.end[0] - role.min[0]) * (role.end[1] - role.min[1]) * q.plan.cellSize ** 2;
    const ratio = area / land;
    expect(data).toHaveLength(9);
    expect(new Set(data.map((p) => p.form)).size).toBe(4);
    expect(data.map((p) => p.levels).sort((a, b) => a - b)).toEqual(
      high ? [1, 1, 1, 5, 5, 5, 6, 6, 12] : [1, 1, 1, 1, 1, 1, 2, 2, 3],
    );
    expect(top).toBeCloseTo(high ? 41.8 : 7.6, 4);
    expect(high ? ratio > 0.21 : ratio < 0.06).toBe(true);
    expect(base).toBeCloseTo(survey.plates, 3);
    const full = survey.whole + 2 * q.plan.cellSize;
    const walls = [survey.minus.all, survey.plus.all].map((r) => r.occupied / full);
    expect(Math.min(...walls)).toBeGreaterThanOrEqual(0.2);
    return { side, top, area, base, ratio, land, walls, gap: survey.worst };
  });
  const access = await throughDoors(q.field, link);
  expect(access.distance).toBeCloseTo(550.28, 1);
  expect(access.ticks).toBeGreaterThan(5000);
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.log(
      "LINK",
      core,
      JSON.stringify({
        measures,
        work,
        steps: access.ticks,
        distance: access.distance,
        peak: access.peak,
      }),
    );
  return { core, measures, access, field: q.field };
}

it("crosses two consenting public leads door to door and swaps measured core and edge", async () => {
  const input = linkedRequest(-35, false, "east");
  const prior = await world(
    { ...input, frontages: input.frontages.map(withoutLink) },
    34921,
    urbanLinkCatalog,
  );
  const east = await world(input, 34921, urbanLinkCatalog);
  const west = await world(linkedRequest(-35, false, "west"), 34921, urbanLinkCatalog);
  // Original authoring / same-edition control: adding the mutually
  // requested transfer changes only the street receipts in this case.
  expect({ ...east.plan, blockStreets: east.streets.map(withoutLink) }).toEqual(prior.plan);
  expect({ ...east.plan, districts: west.plots }).toEqual(west.plan);
  expect(checkDistricts(east.request, prior.plan, east.kit)).toBe(false);
  expect(checkDistricts(prior.request, east.plan, east.kit)).toBe(false);
  expect(checkDistricts(west.request, east.plan, west.kit)).toBe(false);
  const line = east.streets[0]?.crossLink;
  if (!line) throw Error("Missing public link");
  let added = 0;
  for (let z = -61; z < 0; z++)
    for (let x = -22; x < 45; x++) {
      const t = east.field.sample(x, z),
        before = prior.field.sample(x, z),
        swapped = west.field.sample(x, z);
      if (t.road || swapped.road) expect(t).toEqual(swapped);
      if (z === -35 && x > 4 && x < 18) {
        expect(t.road && !before.road).toBe(true);
        expect(t.port).toBe(east.field.sample(x < 11 ? 4 : 18, z).port);
        added++;
      } else if (z < -36 || z > -34 || x <= 4 || x >= 18) {
        if (JSON.stringify(t) !== JSON.stringify(before)) expect(t).toEqual(before);
      }
    }
  expect(added).toBe(13);
  const { inspectCrossSections } = await import("./street-link");
  expect(await inspectCrossSections(east.field, prior.field, line)).toBe(5);
  const a = await recordedDistricts(east, "east"),
    b = await recordedDistricts(west, "west");
  // Support queries on the same indexed pavement can differ by a
  // binary32 ULP when the surrounding body census is different.
  expect(a.access.trail.length).toBe(b.access.trail.length);
  for (const [i, [x, y, z]] of a.access.trail.entries()) {
    const point = b.access.trail[i];
    if (!point) throw Error("Incomplete swapped traversal");
    expect([point[0], point[2]]).toEqual([x, z]);
    expect(Math.abs(point[1] - y)).toBeLessThan(1e-6);
  }
  const old = await siteForLock(urbanGapCatalog);
  const packet = {
    op: "frontier",
    version: "site:frontier/v1",
    request: east.request,
    plan: east.plan,
    cell: [1, -5],
    catalog: east.kit.metadata.lock,
  };
  expect(payload(packet, east.kit).op).toBe("frontier");
  expect(() => payload({ ...packet, catalog: old.metadata.lock }, old)).toThrow();
  const torn = { ...east.plan, blockStreets: east.streets.map((r, i) => (i ? withoutLink(r) : r)) };
  expect(checkDistricts(east.request, torn, east.kit)).toBe(false);
  expect(() => payload({ ...packet, plan: torn }, east.kit)).toThrow();
  if (process.env.SCENURGY_WRITE_LINK_PLAN === "1") {
    const { buildSiteGeometry } = await import("@scenurgy/settlement-pack");
    const { writeTwinPlans } = await import("./street-bearing-plan");
    const original = buildSiteGeometry(
      east.plan,
      "near",
      0,
      east.plan.size,
      undefined,
      east.kit.stock,
    );
    console.log(
      "LINK-CPU",
      writeTwinPlans([
        { ...a, original },
        { ...b, original },
      ]),
    );
  }
}, 115000);

function rotatedTransfer() {
  const input = linkedRequest(-32, true, "east");
  return {
    ...input,
    frontages: input.frontages.map((z) => ({
      ...z,
      ...(z.wallShare && { wallShare: 0.1 }),
      count: z.id.endsWith("office") ? z.count : ([2, 2] as const),
    })),
  };
}

it("turns the public transfer across the other axis without flattening the old outlets", async () => {
  const q = await world(rotatedTransfer(), 729, urbanLinkCatalog);
  expect(q.plots).toHaveLength(14);
  expect(gapRead(q, 0).work).toBeLessThan(denseProofWork);
  const first = q.field.sample(-32, 4),
    last = q.field.sample(-32, 18);
  expect(first.port).not.toBe(last.port);
  expect(last.y - first.y).toBeGreaterThan(1.17);
  for (let z = 4; z <= 18; z++) {
    const t = q.field.sample(-32, z);
    expect(t.road && !t.bridge && !t.water).toBe(true);
    expect(t.y).toBeCloseTo(
      first.y + ((last.y - first.y) * Math.max(0, Math.min(12, z - 5))) / 12,
      10,
    );
  }
  const { verifyStreetWindow } = await import("./street-seams");
  expect(await verifyStreetWindow(q.field, [-4, 1])).toBeLessThan(densePageBytes);
}, 65000);

it("refuses one-sided authority, intersecting shoulders and unfit public crossing scopes", async () => {
  const input = linkedRequest(-35, false, "east");
  const current = sketchVocabulary(await siteForLock(urbanLinkCatalog));
  const old = sketchVocabulary(await siteForLock(urbanGapCatalog));
  expect(() => readSiteSketch(canonicalJson(input), old)).toThrow(/Unknown sketch field/);
  for (const side of ["west", "east"]) {
    const one = {
      ...input,
      frontages: input.frontages.map((z) => (z.id.startsWith(side) ? withoutLink(z) : z)),
    };
    expect(() => readSiteSketch(canonicalJson(one), current)).toThrow(/adjacent/);
  }
  for (const other of [-52, -17]) {
    expect(() =>
      readSiteSketch(canonicalJson(linkedRequest(other, false, "east")), current),
    ).toThrow(/straight public leads/);
  }
  // Only the neighbouring band is notched out; the actual centre
  // station remains in the grant. The clipped-out shoulder is declared
  // by a different service than the one that requested the crossing.
  const clipped = {
    ...input,
    frontages: input.frontages.map((z) =>
      z.id === "westresidents"
        ? {
            ...z,
            outline: [
              [-22, -61],
              [11, -61],
              [11, -37],
              [9, -37],
              [9, -35],
              [11, -35],
              [11, -8],
              [-22, -8],
            ] as const,
          }
        : z,
    ),
  };
  const unlinked = await world(
    { ...clipped, frontages: clipped.frontages.map(withoutLink) },
    34921,
    urbanLinkCatalog,
  );
  expect(unlinked.plots).toHaveLength(18);
  await expect(world(clipped, 34921, urbanLinkCatalog)).rejects.toThrow('"kind":"Unresolved"');
  await expect(world(linkedRequest(-35, true, "east"), 34921, urbanLinkCatalog)).rejects.toThrow(
    '"reason":"BudgetExceeded"',
  );
}, 65000);

function contactInfills(limit: number, balanced: boolean, high: "east" | "west" = "east") {
  const input = linkedRequest(-35, false, high);
  return {
    ...input,
    frontages: input.frontages.map((z) => {
      const add = balanced && (z.id === "eastcourts" || z.id === "westmarket");
      const count = z.count[0] + Number(add);
      return {
        ...z,
        count: [count, count] as const,
        ...(z.wallShare !== undefined && { maxWallGap: limit }),
      };
    }),
  };
}
// Same approved use counts, grade and two real local pins. A stronger
// measurable frontage requirement may move any unpinned regional address.
it("retains signed contact width archives and shortens both streets without changing counts", async () => {
  const { pageHash } = await import("./street-contact");
  const old = await world(linkedRequest(-35, false, "east"), 34921, urbanLinkCatalog);
  // Originally captured with 1.11 before the narrower owner preflight,
  // including an uncut lot, a seam page and the transverse connector.
  expect(await pageHash(old.field, [3, -3])).toBe(
    "d7495198ebcc4ea303e800a6ce5e9242550848d72ad8c93bfddb597309798bd0",
  );
  expect(await pageHash(old.field, [3, -4])).toBe(
    "ee14b547c653b7f027823670dffda9cdbe627c9c51b89085fa435e06ac4000f6",
  );
  expect(await pageHash(old.field, [1, -5])).toBe(
    "1e56b936ec54ab983716d578109003582f4655ed023dd42f652b7a3e8ed5ddc4",
  );
  const demand = contactInfills(50, false);
  await expect(world(demand, 34921, urbanLinkCatalog)).rejects.toThrow('"reason":"BudgetExceeded"');
  const current = await world(demand, 34921, urbanContactCatalog);
  expect(current.plan.placed).toEqual(old.plan.placed);
  expect(current.streets).toEqual(old.streets);
  const counts = (q: ColdSurvey) =>
    q.plots.map((p) => [p.zone, p.item.form, p.item.floors].join(":")).sort();
  expect(counts(current)).toEqual(counts(old));
  expect(checkDistricts(current.request, current.plan, old.kit)).toBe(false);
  const before = gapRead(old, 1),
    after = gapRead(current, 1);
  expect(after.rows).toHaveLength(2);
  for (const [i, b] of before.rows.entries()) {
    const a = after.rows[i];
    if (!a) throw Error("Missing original public arm");
    expect(a.worst).toBeLessThan(b.worst);
    expect(a.worst).toBeLessThanOrEqual(50);
    expect(a.total).toBeGreaterThanOrEqual(b.total - 1e-4);
    expect(a.plates).toBeGreaterThanOrEqual(b.plates - 1e-4);
    expect(a.length).toBe(b.length);
  }
  if (process.env.SCENURGY_WRITE_CONTACT_PLAN === "1") {
    const { buildSiteGeometry } = await import("@scenurgy/settlement-pack");
    const { writeWallComparison } = await import("./street-bearing-plan");
    const panel = (q: ColdSurvey, report: ReturnType<typeof gapRead>) => {
      const east = q.streets.findIndex((street) => street.zone.startsWith("east"));
      const endpoints = q.streets[east]?.promenade,
        coverage = report.rows[east];
      if (!endpoints || !coverage) throw Error("Expected a measured east arm");
      return {
        field: q.field,
        original: buildSiteGeometry(q.plan, "near", 0, q.plan.size, undefined, q.kit.stock),
        endpoints,
        coverage,
      };
    };
    console.log("CONTACT-CPU", writeWallComparison([panel(old, before), panel(current, after)]));
  }
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.log("BOOK:SAME", JSON.stringify([before, after]));
}, 85000);

it("reserves signed contact width per uncut owner and walks balanced infill after cold replay", async () => {
  const { throughDoors } = await import("./street-link");
  const { contactCensus } = await import("./street-contact");
  const q = await world(contactInfills(50, true), 34921, urbanContactCatalog);
  expect(q.plots).toHaveLength(20);
  expect(q.plan.placed.find((p) => p.id === "lookout")?.at).toEqual([6, 6]);
  expect(q.plan.placed.find((p) => p.id === "beacon")?.at).toEqual([17, 5]);
  for (const z of q.request.frontages ?? []) {
    const supplied = q.plots.filter((p) => p.zone === z.id);
    expect(supplied).toHaveLength(z.count[0]);
    expect(supplied.every((p) => p.item.floors === z.floors?.[0])).toBe(true);
  }
  const { rows, work } = gapRead(q, 1);
  expect(rows.map((r) => Math.ceil(r.worst))).toEqual([50, 42]);
  expect(rows.reduce((sum, r) => sum + r.total, 0)).toBeCloseTo(347.02, 2);
  expect(rows.reduce((sum, r) => sum + r.plates, 0)).toBeCloseTo(5529.52, 2);
  const link = q.streets[0]?.crossLink;
  if (!link) throw Error("No bilateral public connection");
  const { ticks, distance, peak } = await throughDoors(q.field, link, [
    [-4, -26],
    [25, -20],
  ]);
  expect(ticks).toBeGreaterThan(5300);
  expect(distance).toBeCloseTo(586.7, 1);
  const census = await contactCensus(q.field);
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.log("BOOK:BALANCED", JSON.stringify({ rows, census, ticks, distance, peak, work }));
  // A real hard maximum must still be checked on cold input. No radius may
  // be shortened by trimming off the unfilled endpoint.
  expect(
    checkDistricts(
      {
        ...q.request,
        frontages:
          q.request.frontages?.map((z) => (z.maxWallGap ? { ...z, maxWallGap: 49 } : z)) ?? [],
      },
      q.plan,
      q.kit,
    ),
  ).toBe(false);
  await expect(world(contactInfills(49, true), 34921, urbanContactCatalog)).rejects.toThrow(
    '"reason":"BudgetExceeded"',
  );
}, 95000);

it("keeps the signed contact width wide without a whole-owner 16-bit proof", () => {
  expect(frontierContactIndexBytes(65535)).toBe(2);
  for (const n of [65536, NaN, Number.POSITIVE_INFINITY, 1.5, -1])
    expect(frontierContactIndexBytes(n)).toBe(4);
});

// These are fresh demands, not a before/after optimizer or an extra right
// to build. Keep the two real streets, both pins, floor mix and one full
// station between occupied pads. A shorter blank end is not proof that a
// gap between two facades closed.
function frontageSurvey(q: ColdSurvey, axis: 0 | 1) {
  const { work, rows } = gapRead(q, axis);
  const cross = axis === 0 ? 1 : 0;
  let tangent = 0,
    whole = 0,
    occupied = 0,
    terminals = 0,
    plates = 0,
    extra = 0;
  const worst: number[] = [];
  for (const [i, street] of q.streets.entries()) {
    const r = rows[i],
      line = street.promenade;
    if (!r || !line) throw Error("Unmeasured frontage");
    tangent += 2 * r.length;
    whole += 2 * r.whole;
    occupied += r.total;
    plates += r.plates;
    terminals += r.minus.terminals + r.plus.terminals;
    const [a, b] = line[0][axis] < line[1][axis] ? line : ([line[1], line[0]] as const);
    const slope = (b[cross] - a[cross]) / (b[axis] - a[axis] - 4);
    const along = q.plan.cellSize / Math.hypot(1, slope);
    const group = q.plots.filter((p) => p.port === street.port);
    for (const side of [r.minus, r.plus]) {
      expect(side.separate).toBe(true);
      worst.push(side.all.longest);
      const lots = group
        .filter(
          ({ item }) =>
            item.at[cross] - a[cross] - slope * (item.at[axis] - a[axis] - 2) > 0 ===
            (side === r.plus),
        )
        .sort((p, v) => p.item.at[axis] - v.item.at[axis]);
      expect(lots).toHaveLength(side.owners);
      for (const [j, { item }] of lots.entries()) {
        const previous = lots[j - 1]?.item;
        if (!previous) continue;
        // Only the longitudinal component beyond the mandatory station.
        // Excludes lateral drift and pad-to-facade inset. Neither this
        // residual nor the bare gap alone implies a legal vacant lot.
        const spare = item.at[axis] - previous.at[axis] - (item.width + previous.width) / 2 - 1;
        expect(spare).toBeGreaterThanOrEqual(0);
        extra += spare * along;
      }
    }
  }
  expect(worst).toHaveLength(4);
  return {
    work,
    whole,
    tangent,
    occupied,
    terminals,
    internal: tangent - occupied - terminals,
    mean: (tangent - occupied) / (q.plots.length + 4),
    extra,
    worst,
    plates,
    clear: Math.min(...rows.map((r) => r.minClear)),
  };
}

function additionalFrontage(turned: boolean) {
  const input = linkedRequest(turned ? -32 : -35, turned, "east");
  return {
    ...input,
    frontages: input.frontages.map((z) => {
      const n =
        z.type === "built:Dwelling"
          ? turned
            ? 5
            : 4
          : !turned && z.id === "westmarket"
            ? 4
            : z.count[0];
      return {
        ...z,
        count: [n, n] as const,
        ...(z.wallShare !== undefined && {
          wallShare: turned ? 0.25 : 0.26,
          maxWallGap: turned ? 55 : 50,
        }),
      };
    }),
  };
}

it.each([false, true])(
  "measures additional approved frontage on unchanged historic streets (turned: %s)",
  async (turned) => {
    const seed = turned ? 729 : 34921,
      axis = turned ? 0 : 1;
    const old = await world(
      turned ? rotatedTransfer() : contactInfills(50, false),
      seed,
      urbanContactCatalog,
    );
    const fresh = await world(additionalFrontage(turned), seed, urbanContactCatalog);
    expect(fresh.plan.cellSize).toBe(6.25);
    expect(fresh.plan.tiles).toEqual(old.plan.tiles);
    expect(fresh.plan.placed).toEqual(old.plan.placed);
    expect(fresh.streets).toEqual(old.streets);
    expect(old.plots).toHaveLength(turned ? 14 : 18);
    expect(fresh.plots).toHaveLength(turned ? 22 : 21);
    for (const z of fresh.request.frontages ?? []) {
      const supplied = fresh.plots.filter((p) => p.zone === z.id);
      expect(supplied).toHaveLength(z.count[0]);
      expect(supplied.every((p) => p.item.floors === z.floors?.[0])).toBe(true);
    }
    const link = fresh.streets[0]?.crossLink;
    if (!link) throw Error("Missing bilateral street");
    const cross = turned ? 1 : 0;
    const first = Math.min(link[0][cross], link[1][cross]),
      last = Math.max(link[0][cross], link[1][cross]);
    expect((last - first) * fresh.plan.cellSize).toBe(87.5);
    let grade = 0,
      previous: number | undefined;
    for (let i = first; i <= last; i++) {
      const station: Cell = turned ? [link[0][axis], i] : [i, link[0][axis]];
      const t = fresh.field.sample(...station);
      expect(t).toEqual(old.field.sample(...station));
      expect(t.road && !t.bridge && !t.water && !t.excluded).toBe(true);
      if (previous !== undefined)
        grade = Math.max(grade, Math.abs(t.y - previous) / (fresh.plan.cellSize * (1 - 2 * 0.247)));
      previous = t.y;
    }
    expect(grade).toBeLessThanOrEqual(0.05);
    const before = frontageSurvey(old, axis),
      after = frontageSurvey(fresh, axis);
    expect(after.tangent).toBe(before.tangent);
    expect(after.whole).toBe(before.whole);
    expect(after.work).toBeLessThan(denseProofWork);
    expect(after.extra).toBeLessThan(before.extra - 45);
    expect(after.occupied).toBeGreaterThan(before.occupied + 35);
    expect(after.terminals).toBeLessThan(before.terminals);
    expect(after.plates).toBeGreaterThan(before.plates);
    expect(after.mean).toBeLessThan(before.mean);
    expect(Math.max(...after.worst)).toBeLessThanOrEqual(turned ? 55 : 50);
    const { contactCensus } = await import("./street-contact");
    const census = await contactCensus(fresh.field, "survey");
    const { throughDoors } = await import("./street-link");
    const addresses: readonly [Cell, Cell] = turned
      ? [
          [-20, -3],
          [-20, 25],
        ]
      : [
          [-4, -20],
          [25, -20],
        ];
    const { ticks, distance, peak } = await throughDoors(fresh.field, link, addresses);
    expect(distance).toBeCloseTo(turned ? 511.11 : 547.64, 2);
    expect(peak).toBeLessThan(densePageBytes);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log(
        "INFILL",
        JSON.stringify({ seed, before, after, census, ticks, distance, peak, grade }),
      );
  },
  95000,
);
