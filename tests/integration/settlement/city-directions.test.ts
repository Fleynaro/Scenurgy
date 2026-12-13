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
async function world(input: SiteSketch, seed: number) {
  const kit = await bundledSite(),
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
  const host = await installedWorldGeneration({});
  const result = await host.handle(journal, raw, signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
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
