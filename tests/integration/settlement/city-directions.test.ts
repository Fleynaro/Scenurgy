import { inspectCapacity } from "./street-capacity";
import {
  urbanCapacityCatalog,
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
  planSiteFrontier,
  checkDistricts,
  verifyFrontierStock,
  frontierSide,
  densePageBytes,
  frontierContactBytes,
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
  const host = await installedWorldGeneration({}, catalog ? [siteLayoutCapability(kit)] : []);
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
