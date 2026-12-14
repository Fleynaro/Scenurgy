import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  siteRangeBehavior,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  densePageBytes,
  fitFrontierBlocks,
  frontierContactBytes,
  frontierDisplayKeyBytes,
  frontierHalo,
  frontierOwnerHeaderBytes,
  frontierPacketBytes,
  frontierSide,
  planSiteFrontier,
  supportsFrontierArms,
  verifyFrontierStock,
  visitPad,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { densePageAuthorCatalog } from "../../../apps/client/composition/site/dense-page.edition";
import { openFrontierReader, siteOutputBytes } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { transport } from "../assets/site-transport";

const suffix = "b94abb9a-ec66-4991-b8d6-d8c89e36b228";
const stop = new AbortController().signal;

/** One long north/south approach, with a second rim exit fixing the alignment.
 * 0.78 forest cover is intentional. Full foliage remains in the city and the
 * sparse market and apartment bands must not starve the earlier dense pair. */
const corridor: SiteSketch = {
  size: 27,
  cellSize: 6,
  relief: 0,
  vegetation: 0.78,
  lakes: 0,
  rivers: 0,
  style: { period: 0.38, richness: 0.57, hue: 54 },
  items: [],
  links: [],
  samples: [],
  courses: [
    {
      id: "local-spine",
      layer: "road",
      vertices: [
        [4, 24],
        [23, 24],
      ],
    },
    {
      id: "parallel-rim",
      layer: "road",
      vertices: [
        [13, 24],
        [13, 26],
      ],
    },
    {
      id: "corridor",
      layer: "road",
      vertices: [
        [16, 24],
        [16, 26],
      ],
    },
  ],
  frontages: [
    {
      id: "homes",
      type: "built:Dwelling",
      min: [16, 31],
      end: [24, 41],
      count: [2, 2],
      floors: [1, 1],
    },
    {
      id: "market",
      type: "built:Shop",
      min: [16, 41],
      end: [24, 81],
      count: [5, 5],
      floors: [2, 2],
    },
    {
      id: "town",
      type: "built:Apartments",
      min: [16, 81],
      end: [24, 121],
      count: [5, 5],
      floors: [3, 3],
    },
  ],
};

/** @param geometry - Actual independently transferred page. Verify the
 * exact Float32 bounds by scanning *all* raw points in the test, including
 * foliage the production source validates while already emitting it. */
function checkRoundedBounds(geometry: SiteGeometry): void {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of geometry.batches)
    for (let i = 0; i < positions.length; i += 3)
      for (const k of [0, 1, 2] as const) {
        const v = Number(positions[i + k]);
        min[k] = Math.min(min[k] ?? Infinity, v);
        max[k] = Math.max(max[k] ?? -Infinity, v);
      }
  expect(min).toEqual(geometry.bounds.min.map(Math.fround));
  expect(max).toEqual(geometry.bounds.max.map(Math.fround));
}

it("publishes a forested mixed 12-building corridor without mistaking all foliage for indexed proof work", async () => {
  const context = allocatePlayerDraft(parseWorldSeed(477391), suffix);
  const { capability, genesis } = await resolvePlayerCatalog(densePageAuthorCatalog, context);
  const authored = await capability.author(
    context.seed,
    suffix,
    new Map([["sketch", canonicalJson(corridor)]]),
  );
  const journal = new WorldJournal(genesis);
  const host = await installedWorldGeneration();
  const result = await host.handle(journal, authored.command, stop);
  // Before: this same valid reviewed 12-building layout exhausted the
  // 300k readback work meter on background foliage of its first feasible
  // tuple. No envelopes, footprint dimensions or budget values were widened.
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Committed",
    outcome: { hash: authored.hash },
  });
  expect(journal.head().revision).toBe(1);
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  const { request, plan } = await restoreSite(cold, undefined, kit);
  expect(request.vegetation).toBe(0.78);
  expect(request.frontages).toEqual(corridor.frontages);
  expect(plan.feeders).toBeUndefined();
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned" || !field.growth || !plan.districts)
    throw Error("Missing signed district");
  const { growth } = field;
  const plots = plan.districts;
  expect(plots.map(({ zone }) => zone)).toEqual([
    "homes",
    "homes",
    ...Array.from({ length: 5 }, () => "market"),
    ...Array.from({ length: 5 }, () => "town"),
  ]);
  expect(plots.map(({ item }) => item.form).sort()).toEqual([
    ...Array.from({ length: 5 }, () => "built:Apartments"),
    "built:Dwelling",
    "built:Dwelling",
    ...Array.from({ length: 5 }, () => "built:Shop"),
  ]);
  expect(plots.every(({ item }) => item.pin === undefined)).toBe(true);
  const port = field.ports.find(({ at }) => at[0] === 16 && at[1] === 26);
  if (!port) throw Error("Missing signed public approach");
  for (const { front, port: bound } of plots) {
    expect(bound).toBe(port.id);
    expect(field.sample(...front)).toMatchObject({ road: true, water: false, port: port.id });
  }
  const dense: Cell = [2, 4];
  expect(growth.plots(dense).map(({ item }) => item.at)).toEqual([
    [18, 33],
    [18, 38],
  ]);
  for (let z = 5; z <= 14; z++) expect(growth.plots([2, z])).toHaveLength(1);
  // The original halo dimension is still the dependency, even for pages
  // with no stock. Enumerate that independently from expanded apron boxes.
  const cells = new Map<string, Cell>();
  for (const { item } of plots) {
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity;
    visitPad(item, (x, z) => {
      x0 = Math.min(x0, x);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
      return true;
    });
    for (
      let x = Math.floor((x0 - frontierHalo) / frontierSide);
      x <= Math.floor((x1 + frontierHalo) / frontierSide);
      x++
    )
      for (
        let z = Math.floor((z0 - frontierHalo) / frontierSide);
        z <= Math.floor((z1 + frontierHalo) / frontierSide);
        z++
      )
        cells.set([x, z].join(":"), [x, z]);
  }
  const telemetry = new Telemetry("dense.city", false),
    span = telemetry.start("dense.city.cold");
  const worker = transport(telemetry);
  let ok = false;
  try {
    const read = await openFrontierReader(
      worker.pool,
      request,
      field,
      telemetry,
      telemetry.inject(span),
      kit.metadata.lock,
    );
    let worst = 0,
      emitted = 0,
      checked = 0;
    const owned = new Set<string>();
    // Demand from the far end first: neither the actor nor the Worker can
    // depend on road-neighbour visit order or the earlier authoring transfer.
    for (const cell of [...cells.values()].reverse()) {
      const { geometry } = await read(cell, stop);
      if (!geometry) throw Error("Missing an affected exterior page");
      const page = growth.plots(cell);
      expect(geometry.owners.map(({ id }) => id)).toEqual(page.map(({ item }) => item.id));
      for (const { id } of geometry.owners) owned.add(id);
      expect(verifyFrontierStock(field, cell, geometry)).toBe(true);
      expect(supportsFrontierArms(field, cell, geometry)).toBe(true);
      checkRoundedBounds(geometry);
      const contact = frontierContactBytes(
        geometry,
        new Map(page.map(({ item }) => [item.id, item.y])),
      );
      if (contact === undefined) throw Error("Lost a named solid input");
      const bytes = frontierPacketBytes(geometry) + contact + frontierDisplayKeyBytes(geometry);
      expect(bytes).toBeLessThanOrEqual(densePageBytes);
      worst = Math.max(worst, bytes);
      for (const batch of geometry.batches) {
        emitted += batch.indices.length / 3;
        for (const run of batch.parts)
          if (run.owner !== null || siteRangeBehavior(batch, run).solid) checked += run.faceCount;
      }
      if (cell[0] === dense[0] && cell[1] === dense[1]) {
        const [measured] =
          fitFrontierBlocks(
            field,
            [cell],
            densePageBytes - frontierOwnerHeaderBytes(page.length),
            stop,
            { measuredExtents: true },
          ) ?? [];
        expect(await fingerprint(measured?.geometry)).toBe(await fingerprint(geometry));
      }
    }
    expect([...owned].sort()).toEqual(plots.map(({ item }) => item.id).sort());
    expect(worker.detached()).toBe(true);
    expect(worker.packets.every((n) => n <= siteOutputBytes)).toBe(true);
    const constructorCredit = (cells.size + 1) * 4096;
    // Retain both limits. The old extra optical scan would burn too much
    // readback work even though every actual full resident page still fits.
    expect(constructorCredit + emitted).toBeGreaterThan(300_000);
    expect(constructorCredit + checked).toBeLessThan(300_000);
    expect(worst).toBeGreaterThan(1_000_000);
    ok = true;
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 30_000);
