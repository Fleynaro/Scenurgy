import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { observeRiverSpans, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { materializeSite, planSite } from "../../../apps/client/compute/site";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { transport } from "../assets/site-transport";
import { front, route } from "./site-footpath";

const n = 27,
  signal = new AbortController().signal,
  id = (value: string) => parseDurableId(value, "");
const examples = [
  { seed: 612915, transpose: false, homes: "workers", work: "fabrication" },
  { seed: 448771, transpose: true, homes: "terrace", work: "manufacture" },
  { seed: 90551, transpose: true, homes: "dwellings", work: "assembly" },
] as const;
type Survey = (typeof examples)[number];

/** Only an inland spine, district needs, a hard river region with a crossing,
 * and two road services. Neither mouths nor building/vehicle poses are retained
 * inputs. For positive cases the designated road-side edge must remain dry;
 * the river's exact channel and deck still belong to the installed engine. */
function input(sample: Survey, dry: boolean): SiteSketch {
  const { transpose, homes, work } = sample;
  const uv = ([x, z]: Cell): Cell => (transpose ? [z, x] : [x, z]);
  function zone(id: string, x: number, z: number, right: number, bottom: number) {
    return { id, vertices: [uv([x, z]), uv([right, z]), uv([right, bottom]), uv([x, bottom])] };
  }
  const district = (id: string, type: string, z: number, bottom: number, floors: Cell) => ({
    id,
    type,
    min: uv([n + 1, z]),
    end: uv([n + 36, bottom]),
    count: [2, 2] as const,
    floors,
  });
  const frontages = [
    district(homes, "built:MultiFamily", 2, 12, [3, 5]),
    district(work, "built:Production", 14, 25, [1, 2]),
  ];
  return {
    size: n,
    cellSize: 5.85,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.65, richness: 0.35, hue: 192 },
    zones: [zone("canal", 7, 3, 14, n - 2), zone("roadside", 15, 2, 25, n - 2)],
    features: [{ id: "current", kind: "river", crossing: true, zones: ["canal"] }],
    courses: [{ id: "spine", layer: "road", vertices: [uv([n - 3, 1]), uv([n - 3, n - 2])] }],
    samples: dry
      ? Array.from({ length: n }, (_, station) => ({
          at: uv([n - 1, station]),
          layer: "water" as const,
          value: 0,
        }))
      : [],
    items: [
      { id: "delivery", form: "move:Freight", uses: ["move:use.Road"], zones: ["roadside"] },
      { id: "commute", form: "move:Transit", uses: ["move:use.Road"], zones: ["roadside"] },
    ],
    links: [{ kind: "connect", from: "delivery", to: "commute", distance: 1 }],
    frontages: transpose ? frontages.reverse() : frontages,
  };
}

async function attempt(sample: Survey, dry: boolean, closedOnly = false) {
  const kit = await bundledSite();
  const root = {
    world: id("districts:heldout"),
    timeline: id("districts:demand"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(sample.seed),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const sketch = input(sample, dry);
  const journal = new WorldJournal(root),
    before = journal.snapshot(),
    t = new Telemetry("compound.districts", false),
    span = t.start("compound.generate"),
    stream = transport(t);
  const message = canonicalJson(
    siteDraft(root, closedOnly ? { ...sketch, frontages: [] } : sketch),
  );
  let verified = false;
  try {
    // Use both normal app dispatch and the same Standard capability through its
    // production worker port. The in-process boundary really transfers ownership.
    const writer =
      sample.transpose && dry
        ? new InstalledLayoutRegistry([
            siteLayoutCapability(kit, (r, life, o) =>
              planSite(stream.pool, r, t, t.inject(span), life, o, root.catalog),
            ),
          ])
        : await installedWorldGeneration();
    const result = await writer.handle(journal, message, signal);
    verified = true;
    return {
      result,
      journal,
      root,
      before,
      writer,
      message,
      plannedOnWorker: stream.sent.length > 0,
      moved: stream.detached(),
    };
  } finally {
    stream.pool.dispose();
    t.finish(span, verified ? "ok" : "error");
  }
}

it.each(examples.slice(0, 2))(
  "composes real premises, two road services and a hard river at $seed",
  async (sample) => {
    const { journal, root, result, writer, message, plannedOnWorker, moved } = await attempt(
      sample,
      true,
    );
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    expect(plannedOnWorker).toBe(sample.transpose);
    expect(moved).toBe(true);
    const archive = journal.captureRootCheckpoint();
    expect(archive.batches).toHaveLength(1);
    const cold = WorldJournal.recover(root, structuredClone(archive));
    const kit = await siteForLock(root.catalog);
    const { plan, request } = await restoreSite(cold, undefined, kit);
    const head = cold.snapshot();
    expect(await writer.handle(cold, message, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(cold.head()).toBe(head.head);
    expect(cold.read()).toBe(head.view);

    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned" || !plan.feeders || !plan.districts)
      throw Error("Missing measured district network");
    expect(plan.feeders).toHaveLength(2);
    expect(plan.rivers).toHaveLength(1);
    expect(observeRiverSpans(request, plan)?.has("current")).toBe(true);
    expect(plan.tiles.some((t) => t.water && t.road && t.bridge)).toBe(true);
    const byPort = new Map(plan.feeders.map((f) => [f.port, f]));
    const priorLanes = new Set<number>();
    for (const arm of plan.feeders) {
      const original = arm.cells[0];
      if (original === undefined) throw Error("Missing inlet");
      expect(plan.tiles[original]).toMatchObject({ road: true, water: false, bridge: false });
      for (const i of arm.cells.slice(1)) {
        expect(priorLanes.has(i)).toBe(false);
        priorLanes.add(i);
        expect(plan.tiles[i]).toMatchObject({ road: true, water: false, bridge: false });
      }
    }
    // Reconstruct the original ports from the unchanged inland network; a
    // new dry street cannot quietly straighten the outside river or move it.
    const { frontages: discarded, ...closedRequest } = request;
    const { feeders: inferred, districts: built, ...closedPlan } = plan;
    expect(discarded).toBeDefined();
    expect(inferred).toBeDefined();
    expect(built).toBeDefined();
    const original = planSiteFrontier(
      closedRequest,
      {
        ...closedPlan,
        tiles: plan.tiles.map((t, i) => (priorLanes.has(i) ? { ...t, road: false } : t)),
      },
      kit.stock,
      kit,
    );
    if (original.kind !== "Planned") throw Error("Missing original ports");
    expect(field.ports.filter((p) => !byPort.has(p.id))).toEqual(original.ports);
    expect(checkDistricts(request, { ...plan, feeders: plan.feeders.slice(1) }, kit)).toBe(false);
    expect(plan.districts).toHaveLength(4);
    for (const [zone, form, min, max] of [
      [sample.homes, "built:Apartments", 3, 5],
      [sample.work, "built:Factory", 1, 2],
    ] as const) {
      const plots = plan.districts.filter((p) => p.zone === zone);
      expect(plots).toHaveLength(2);
      expect(new Set(plots.map((p) => p.port)).size).toBe(1);
      for (const { item, front, port } of plots) {
        expect(byPort.has(port)).toBe(true);
        expect(field.sample(...front)).toMatchObject({ road: true, water: false, port });
        expect(item.form).toBe(form);
        expect(item.floors).toBeGreaterThanOrEqual(min);
        expect(item.floors).toBeLessThanOrEqual(max);
        const page: Cell = [
          Math.floor(item.at[0] / frontierSide),
          Math.floor(item.at[1] / frontierSide),
        ];
        const { geometry } = buildFrontierBlock(field, page);
        if (!geometry) throw Error("Missing exterior construction");
        expect(geometry.owners.map((x) => x.id)).toContain(item.id);
        expect(
          geometry.batches.some((b) => b.parts.some((p) => p.owner === item.id && p.faceCount > 0)),
        ).toBe(true);
        expect(verifyFrontierStock(field, page, geometry)).toBe(true);
      }
    }

    const bus = plan.placed.find((p) => p.id === "commute"),
      lorry = plan.placed.find((p) => p.id === "delivery");
    if (!bus || !lorry) throw Error("Missing generated vehicles");
    expect([bus.form, lorry.form]).toEqual(["move:Bus", "move:Lorry"]);
    expect(bus.pin).toBeUndefined();
    expect(lorry.pin).toBeUndefined();
    expect(route(plan, front(bus), front(lorry)).length).toBeGreaterThan(0);

    const t = new Telemetry("compound.cold", false),
      span = t.start("compound.materialize"),
      stream = transport(t);
    let verified = false;
    try {
      const mesh = await materializeSite(
        stream.pool,
        request,
        plan,
        t,
        t.inject(span),
        signal,
        "near",
        root.catalog,
      );
      const runs = mesh.batches.flatMap((b) => b.parts);
      for (const id of [bus.id, lorry.id]) {
        expect(mesh.owners.some((p) => p.id === id)).toBe(true);
        expect(runs.some((p) => p.owner === id && p.faceCount > 0)).toBe(true);
      }
      expect(
        runs.some(
          (p) =>
            p.owner === null && ["bridge-deck", "deck-plank"].includes(p.part) && p.faceCount > 0,
        ),
      ).toBe(true);
      expect(stream.detached()).toBe(true);
      verified = true;
    } finally {
      stream.pool.dispose();
      t.finish(span, verified ? "ok" : "error");
    }
  },
  30_000,
);

it("does not reduce the prior river envelope for a new frontage on its flank", async () => {
  const closed = await attempt(examples[2], false, true);
  expect(closed.result.kind).toBe("Committed");
  const kit = await siteForLock(closed.root.catalog);
  const { request, plan } = await restoreSite(closed.journal, undefined, kit);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error("Missing independently readable river");
  expect(field.ports.some((p) => p.kind === "river" && p.out[1] === 1 && p.swing === 2)).toBe(true);
  const refused = await attempt(examples[2], false);
  // A bounded refusal is not a proof that every other combination is impossible.
  expect(refused.result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(refused.journal.head()).toBe(refused.before.head);
  expect(refused.journal.read()).toBe(refused.before.view);
  expect(refused.journal.batches(undefined, 1)).toEqual([]);
  expect(refused.journal.receipt(id("site:generate"))).toBeUndefined();
}, 30_000);
