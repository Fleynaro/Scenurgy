import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { observeRiverSpans, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  districtCaveCatalog,
  districtCaveSite,
} from "../../../apps/client/composition/site-installation";
import { materializeSite, openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { excursion, front, route } from "../settlement/site-footpath";
import { walkGalleries } from "../settlement/gallery-walk";

const size = 27;
const signal = new AbortController().signal;
function region(id: string, points: [number, number][]) {
  return { id, vertices: points as readonly Cell[] };
}

/** Frozen before the first worker request. This is a disclosed development
 * challenge, not the independent North acceptance case. */
const proposal: SiteSketch = {
  size,
  cellSize: 6.25,
  relief: 0.55,
  vegetation: 0.32,
  lakes: 0,
  rivers: 0,
  style: { hue: 48, richness: 0.42, period: 0.37 },
  zones: [
    region("market", [
      [1, 6],
      [11, 6],
      [11, 20],
      [1, 20],
    ]),
    region("chalk", [
      [17, 7],
      [26, 7],
      [26, 22],
      [17, 22],
    ]),
    region("reach", [
      [13, 0],
      [17, 0],
      [17, 27],
      [13, 27],
    ]),
    region("permit", [
      [11, 9],
      [19, 11],
      [19, 17],
      [11, 17],
    ]),
  ],
  features: [{ id: "silt", kind: "river", zones: ["reach"], crossing: true }],
  decks: [{ id: "towpath", river: "silt", zones: ["permit"] }],
  samples: [24, 25, 26].map((z) => ({ at: [6, z] as const, layer: "road", value: 1 })),
  items: [
    { id: "shop", form: "built:Retail", zones: ["market"] },
    { id: "cellar", form: "hollow:Subterranean", zones: ["chalk"] },
  ],
  links: [{ from: "shop", to: "cellar", kind: "connect", via: "towpath", distance: 1 }],
  frontages: [
    {
      id: "downstreet",
      type: "built:Housing",
      min: [0, 27],
      end: [13, 56],
      count: [2, 3],
      floors: [1, 1],
    },
  ],
};

it("cold-restores a permitted retained crossing while the same world serves a separate signed district", async () => {
  const kit = await districtCaveSite();
  const root = {
    world: parseDurableId("town:old-towpath", ""),
    timeline: parseDurableId("branch:chalk-road", ""),
    seed: parseWorldSeed(49253017),
    catalog: districtCaveCatalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const telemetry = new Telemetry("test.joint.chalk", false);
  const span = telemetry.start("test.joint.chalk.world");
  const trace = telemetry.inject(span);
  const worker = transport(telemetry),
    cold = transport(telemetry);
  let ok = false;
  try {
    const host = await siteGeneration(
      journal,
      (r, stop, observation) =>
        planSite(worker.pool, r, telemetry, trace, stop, observation, root.catalog),
      { installation: kit },
    );
    const result = await host.handle(canonicalJson(siteDraft(root, proposal)), signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 1500));
    expect(worker.detached()).toBe(true);
    const checkpoint = journal.captureRootCheckpoint();
    const restored = WorldJournal.recover(root, structuredClone(checkpoint));
    const { request, plan } = await restoreSite(restored, undefined, kit);
    const shop = plan.placed.find(({ id }) => id === "shop");
    const cave = plan.placed.find(({ id }) => id === "cellar");
    const crossing = observeRiverSpans(request, plan)?.get("towpath");
    if (!shop || !cave || !crossing) throw Error("Missing independently measured retained stock");
    expect(shop.form).toBe("built:Shop");
    expect(cave.form).toBe("hollow:Cavern");
    expect(crossing.routes).toBe(1);
    const shown = await materializeSite(
      cold.pool,
      request,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      root.catalog,
    );
    const contacts = await readSiteSurfaces(shown, plan, signal);
    if (!contacts) throw Error("No real static support");
    const start = front(shop);
    const steps = [start, ...route(plan, start, front(cave))];
    let foundDeck = 0;
    await excursion(plan, contacts, signal, start, 0, ({ point, move, pose }) => {
      for (const cell of [...steps.slice(1), ...steps.slice(0, -1).reverse()]) {
        move(point(cell));
        if (cell[0] === crossing.channel[0] && cell[1] === crossing.channel[1]) {
          expect(contacts.inspect(pose().centre, [0, -1, 0], 3)).toMatchObject({
            part: "bridge-deck",
          });
          foundDeck++;
        }
      }
    });
    expect(foundDeck).toBe(2);
    const index = ([x, z]: Cell) => z * plan.size + x;
    expect(
      await walkGalleries(plan, shown, {
        id: cave.id,
        cells: steps.map(index),
        channel: index(crossing.channel),
      }),
    ).toBeGreaterThan(0);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned" || !plan.districts)
      throw Error("No separately signed real district");
    expect(plan.districts.length).toBeGreaterThanOrEqual(2);
    const read = await openFrontierReader(
      cold.pool,
      request,
      field,
      telemetry,
      trace,
      root.catalog,
    );
    const addresses = new Map<string, Cell>();
    for (const { item } of plan.districts) {
      const cell: Cell = [
        Math.floor(item.at[0] / frontierSide),
        Math.floor(item.at[1] / frontierSide),
      ];
      addresses.set(cell.join(":"), cell);
    }
    for (const cell of addresses.values()) {
      const exterior = await read(cell, signal);
      expect(
        exterior.geometry?.batches.some((b) => b.parts.some((part) => part.part === "path")),
      ).toBe(true);
    }
    expect(restored.captureRootCheckpoint()).toEqual(checkpoint);
    ok = true;
  } finally {
    worker.pool.dispose();
    cold.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 45000);

/** The region is a through condition, not a hard river trace. Keep both
 * newly authored permit widths so this test also catches over-rejection. */
async function authorizePermit(permit: ReturnType<typeof region>) {
  const kit = await districtCaveSite();
  const root = {
    world: parseDurableId("town:old-towpath", ""),
    timeline: parseDurableId("branch:chalk-road", ""),
    seed: parseWorldSeed(49253017),
    catalog: districtCaveCatalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const before = journal.captureRootCheckpoint();
  const zones = proposal.zones;
  if (!zones) throw Error("Missing permit polygons");
  const edited: SiteSketch = {
    ...proposal,
    zones: zones.map((z) => (z.id === permit.id ? permit : z)),
  };
  const telemetry = new Telemetry("test.joint.chalk.permit", false);
  const span = telemetry.start("test.joint.permit");
  const trace = telemetry.inject(span);
  const worker = transport(telemetry);
  let ok = false;
  try {
    const host = await siteGeneration(
      journal,
      (r, stop, observation) =>
        planSite(worker.pool, r, telemetry, trace, stop, observation, root.catalog),
      { installation: kit },
    );
    const result = await host.handle(canonicalJson(siteDraft(root, edited)), signal);
    ok = true;
    return { result, before, journal, kit };
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}

it("lets a through-river bend to the relocated named permit without changing deck identity", async () => {
  // This formerly dry rectangle was the untouched counterexample. The
  // original through-region still applies; it is not an all-river mask.
  const moved = region("permit", [
    [2, 9],
    [8, 9],
    [8, 15],
    [2, 15],
  ]);
  const { result, journal, kit } = await authorizePermit(moved);
  expect(result.kind).toBe("Committed");
  const { request, plan } = await restoreSite(journal, undefined, kit);
  const deck = observeRiverSpans(request, plan)?.get("towpath");
  if (!deck) throw Error("Missing original assigned deck");
  expect(deck.river).toBe("silt");
  expect(deck.routes).toBe(1);
  expect(deck.stations.length).toBeGreaterThanOrEqual(3);
  const permit = request.crossings?.find(({ id }) => id === "towpath");
  const footprint = new Set(permit?.allowedCells);
  for (const [x, z] of deck.stations) {
    expect(x).toBeGreaterThanOrEqual(2);
    expect(x).toBeLessThan(8);
    expect(z).toBeGreaterThanOrEqual(9);
    expect(z).toBeLessThan(15);
    expect(footprint.has(z * size + x)).toBe(true);
  }
  expect(plan.rivers[0]?.some(([x, z]) => x >= 13 && x < 17 && z >= 0 && z < size)).toBe(true);
  expect(plan.rivers[0]).toContainEqual(deck.channel);
});

it("cannot discharge a named crossing with a one-station permit, even by rerouting the water", async () => {
  const one = region("permit", [
    [3, 10],
    [4, 10],
    [4, 11],
    [3, 11],
  ]);
  const { result, before, journal } = await authorizePermit(one);
  expect(result).toMatchObject({ kind: "Unresolved" });
  expect(journal.head().revision).toBe(before.head.revision);
  expect(journal.read().byType("site:Surface", undefined, 1)).toEqual([]);
});
