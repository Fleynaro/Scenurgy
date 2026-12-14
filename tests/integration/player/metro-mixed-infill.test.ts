import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  frontierSide,
  planSiteFrontier,
  supportsFrontierArms,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { transport } from "../assets/site-transport";
import { front, route } from "../settlement/site-footpath";

const suffix = "50068b7d-9ef4-4110-8d6d-5a27396caf25";
const signal = new AbortController().signal;

interface Survey {
  readonly seed: number;
  readonly transpose: boolean;
  readonly pitch: number;
  readonly period: number;
  readonly richness: number;
  readonly extent: number;
  readonly workType: string;
  readonly workLevels: Cell;
  readonly counts: readonly [homes: Cell, work: Cell];
}

const mill: Survey = {
  seed: 612915,
  transpose: false,
  pitch: 5.85,
  period: 0.65,
  richness: 0.35,
  extent: 240,
  workType: "built:Production",
  workLevels: [1, 2],
  counts: [
    [3, 24],
    [3, 24],
  ],
};
const market: Survey = {
  seed: 816415,
  transpose: true,
  pitch: 6,
  period: 0.38,
  richness: 0.57,
  extent: 248,
  workType: "built:Shop",
  workLevels: [2, 2],
  counts: [
    [4, 23],
    [3, 25],
  ],
};

/** @param survey - Ordinary seed, signed station extents and mixed district intent.
 * @returns Two connected street axes and bounded land use, with no assigned lot,
 * concrete transit/freight supplier, or vehicle position. Parallel arms fix the
 * broad circulation geometry without replacing apron or placement decisions. */
function requirements(survey: Survey): SiteSketch {
  const uv = ([x, z]: Cell): Cell => (survey.transpose ? [z, x] : [x, z]);
  const road = (id: string, a: Cell, b: Cell) => ({
    id,
    layer: "road" as const,
    vertices: [uv(a), uv(b)],
  });
  const [homes, work] = survey.counts,
    end = survey.extent;
  return {
    size: 27,
    cellSize: survey.pitch,
    relief: 0,
    vegetation: 0.24,
    rivers: 0,
    lakes: 0,
    style: { period: survey.period, richness: survey.richness, hue: 104 },
    items: [
      { id: "supplier", form: "move:Freight", uses: ["move:use.Road"], zones: ["vehiclebay"] },
      { id: "shuttle", form: "move:Transit", uses: ["move:use.Road"], zones: ["vehiclebay"] },
    ],
    zones: [
      {
        id: "vehiclebay",
        vertices: (
          [
            [14, 14],
            [25, 14],
            [25, 25],
            [14, 25],
          ] as const
        ).map(uv),
      },
    ],
    samples: [],
    links: [{ kind: "connect", from: "supplier", to: "shuttle", distance: 1 }],
    courses: [
      road("market-east", [3, 16], [26, 16]),
      road("main-south", [16, 16], [16, 26]),
      road("park-south", [13, 16], [13, 26]),
      road("service-join", [21, 13], [21, 16]),
      road("service-east", [21, 13], [26, 13]),
    ],
    frontages: [
      {
        id: "academy",
        type: "built:MultiFamily",
        min: uv([16, 31]),
        end: uv([25, end]),
        count: homes,
        floors: [3, 3],
      },
      {
        id: "workshops",
        type: survey.workType,
        min: uv([31, 16]),
        end: uv([end, 25]),
        count: work,
        floors: survey.workLevels,
      },
    ],
  };
}

/** @param survey - Detached, hand-authored settings for the Standard tool.
 * @returns Normal registered review/F11 outcome and exact pre-attempt World references. */
async function publish(survey: Survey) {
  const initial = await bundledSite(),
    writer = await installedWorldGeneration();
  const context = allocatePlayerDraft(parseWorldSeed(survey.seed), suffix);
  const { capability, genesis } = await resolvePlayerCatalog(initial.metadata.lock, context);
  const sketch = requirements(survey);
  const approved = await capability.author(
    context.seed,
    suffix,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const result = await writer.handle(journal, approved.command, signal);
  return { result, approved, genesis, journal, before, sketch, writer };
}

it.each([mill, market])(
  "keeps fully measured mixed street districts when optional infill runs out of stock work ($seed)",
  async (survey) => {
    const { result, approved, genesis, journal, sketch, writer } = await publish(survey);
    // Before: both complete mandatory sets and more compatible stock were
    // measured, but one more optional fabrication exceeded the face meter
    // and the entire ordinary request became BudgetExceeded.
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: approved.hash },
    });
    const archive = journal.captureRootCheckpoint();
    expect(archive.batches).toHaveLength(1);
    const cold = WorldJournal.recover(genesis, structuredClone(archive));
    const kit = await siteForLock(cold.head().catalog);
    const { request, plan } = await restoreSite(cold, undefined, kit);
    expect(request.frontages).toEqual(sketch.frontages);
    const head = cold.snapshot();
    expect(await writer.handle(cold, approved.command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(cold.head()).toBe(head.head);
    expect(cold.read()).toBe(head.view);

    const field = planSiteFrontier(request, plan, kit.stock, kit);
    const lots = plan.districts,
      zones = sketch.frontages;
    if (field.kind !== "Planned" || !field.growth || !lots || !zones)
      throw Error("Missing checked mixed street network");
    expect(plan.feeders).toBeUndefined();
    expect(lots.length).toBeGreaterThanOrEqual(20);
    expect(lots.length).toBeLessThan(48);
    expect(lots.every(({ item }) => item.pin === undefined)).toBe(true);
    expect(new Set(lots.map(({ item }) => item.id)).size).toBe(lots.length);

    const bus = plan.placed.find((p) => p.id === "shuttle"),
      lorry = plan.placed.find((p) => p.id === "supplier");
    if (!bus || !lorry) throw Error("Missing unpinned road services");
    expect([bus.form, lorry.form]).toEqual(["move:Bus", "move:Lorry"]);
    expect(bus.pin).toBeUndefined();
    expect(lorry.pin).toBeUndefined();
    expect(route(plan, front(bus), front(lorry)).length).toBeGreaterThan(0);

    const telemetry = new Telemetry("metro.infill.cold", false),
      span = telemetry.start("metro.infill.cold.read"),
      worker = transport(telemetry);
    let verified = false;
    let routeAnchor: Cell | undefined;
    try {
      const read = await openFrontierReader(
        worker.pool,
        request,
        field,
        telemetry,
        telemetry.inject(span),
        kit.metadata.lock,
      );
      for (const [i, zone] of zones.entries()) {
        const members = lots.filter((lot) => lot.zone === zone.id);
        expect(members.length).toBeGreaterThanOrEqual(zone.count[0]);
        expect(members.length).toBeLessThanOrEqual(zone.count[1]);
        const axis = survey.transpose ? 1 - i : i;
        for (const { front: landing, item, port } of members) {
          const origin = field.ports.find((p) => p.id === port);
          if (!origin) throw Error("Lot supplied by an unobserved road");
          expect(origin.out).toEqual(axis === 0 ? [0, 1] : [1, 0]);
          expect(field.sample(...landing)).toMatchObject({ road: true, water: false, port });
          // Check the two authored axes themselves and the separately
          // authored bus-to-lorry connection. The draft does not assert
          // that these optional road berths can reach every other outlet.
          if (routeAnchor && (routeAnchor[0] !== origin.at[0] || routeAnchor[1] !== origin.at[1]))
            expect(route(plan, routeAnchor, origin.at).length).toBeGreaterThan(0);
          else routeAnchor ??= origin.at;
          const row = kit.stock.form(item.form);
          expect(row && kit.metadata.isSubtype(row.type, zone.type)).toBe(true);
          expect(item.floors).toBeGreaterThanOrEqual(zone.floors?.[0] ?? 1);
          expect(item.floors).toBeLessThanOrEqual(zone.floors?.[1] ?? 12);
          const [x, z] = item.at,
            page: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
          expect(field.growth.plots(page).map((p) => p.item.id)).toEqual([item.id]);
        }
        const witness = members.at(-1);
        if (!witness) throw Error("Missing native building");
        const [x, z] = witness.item.at,
          page: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
        const { geometry } = await read(page, signal);
        if (!geometry) throw Error("Missing cold transferred page");
        expect(geometry.owners.map(({ id }) => id)).toEqual([witness.item.id]);
        expect(verifyFrontierStock(field, page, geometry)).toBe(true);
        expect(supportsFrontierArms(field, page, geometry)).toBe(true);
      }
      const mesh = await materializeSite(
        worker.pool,
        request,
        plan,
        telemetry,
        telemetry.inject(span),
        signal,
        "near",
        kit.metadata.lock,
      );
      const visible = mesh.batches.flatMap((batch) => batch.parts);
      for (const vehicle of [bus, lorry]) {
        expect(mesh.owners.some(({ id }) => id === vehicle.id)).toBe(true);
        expect(visible.some(({ owner, faceCount }) => owner === vehicle.id && faceCount > 0)).toBe(
          true,
        );
      }
      expect(worker.detached()).toBe(true);
      verified = true;
    } finally {
      worker.pool.dispose();
      telemetry.finish(span, verified ? "ok" : "error");
    }
  },
  25_000,
);

it("does not publish the same multi-axis stock when the unmet counts are mandatory", async () => {
  const { result, journal, before, approved } = await publish({
    ...mill,
    counts: [
      [20, 20],
      [20, 20],
    ],
  });
  expect(result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
  const wire = JSON.parse(approved.command) as { commandId: string };
  expect(journal.receipt(parseDurableId(wire.commandId, ""))).toBeUndefined();
}, 25_000);
