import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { compactCommercialSiteBuildings, siteBuildings } from "@scenurgy/buildings-pack/site";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  siteStockRegistry,
  stockExtents,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  bundledSite,
  installPinnedSiteProviders,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import { planSite } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { transport } from "../assets/site-transport";

const nonce = "ae989587-633f-46c1-9f4f-7f0e66670435";
const tiers = ["near", "far"] as const;
const home = { period: 0.52, richness: 0.28, hue: 145 };
const office = {
  form: "built:Office",
  supplied: "built:Office",
  floors: 12,
  seed: 3758412,
  pitch: 6.2,
  style: { period: 0.94, richness: 0.87, hue: 212 },
  turned: false,
} as const;
const retail = {
  form: "built:Retail",
  supplied: "built:Shop",
  floors: 10,
  seed: 7254105,
  pitch: 7.1,
  style: { period: 0.21, richness: 0.74, hue: 28 },
  turned: false,
} as const;
const opposite = {
  ...retail,
  floors: 12,
  style: { period: 0.27, richness: 0.62, hue: 44 },
  turned: true,
} as const;

type Demand = typeof office | typeof retail | typeof opposite;

/** @param demand - One exact role, storey count and local appearance pin.
 * @param pitch - The surveyed metres per cell, not a model scale factor.
 * @returns An ordinary regional frontage request around an existing public
 * road. Neither branch chooses a building address, approach or constructor. */
function sketch(demand: Demand, pitch: number = demand.pitch): SiteSketch {
  return {
    size: 37,
    cellSize: pitch,
    relief: 2.1,
    vegetation: 0.19,
    rivers: 0,
    lakes: 0,
    style: home,
    samples: [],
    items: [],
    links: [],
    courses: [
      {
        id: "commercial-spine",
        layer: "road",
        vertices: demand.turned
          ? [
              [27, 2],
              [27, 36],
            ]
          : [
              [2, 29],
              [36, 29],
            ],
      },
    ],
    frontages: [
      {
        id: "office-bank",
        type: demand.form,
        min: demand.turned ? [20, 37] : [37, 22],
        end: demand.turned ? [34, 58] : [58, 36],
        count: [1, 1],
        floors: [demand.floors, demand.floors],
        style: demand.style,
      },
    ],
  };
}

/** @returns Same independently checked known pins each time, plus one explicitly
 * selected building edition. Nothing in this fixture changes Standard's catalog. */
const optional = () =>
  installPinnedSiteProviders(
    nativeStandardPins.filter(([namespace]) => namespace !== "built"),
    [compactCommercialSiteBuildings],
  );

/** @param demand - Exact approved height, function and palette.
 * @param load - Independent fixed install, or omit for the real Standard host.
 * @param pitch - A narrower stock/chunk contract only for the refusal control.
 * @returns The real Editor→World outcome with journal and prepublication facts. */
async function authorAndIssue(demand: Demand, load?: typeof optional, pitch?: number) {
  const input = allocatePlayerDraft(parseWorldSeed(demand.seed), nonce);
  const values = new Map([["sketch", canonicalJson(sketch(demand, pitch))]]);
  const signal = new AbortController().signal;
  if (!load) {
    const { metadata } = await bundledSite();
    const { capability, genesis } = await resolvePlayerCatalog(metadata.lock, input);
    const request = await capability.author(input.seed, nonce, values);
    const journal = new WorldJournal(genesis);
    const before = journal.snapshot();
    const writer = await installedWorldGeneration();
    const result = await writer.handle(journal, request.command, signal);
    return { result, before, journal, genesis };
  }
  const [kit, workerKit] = await Promise.all([load(), load()]);
  expect(kit.metadata.lock).toBe(workerKit.metadata.lock);
  const capability = siteAuthoring(() => Promise.resolve(kit));
  const genesis = await capability.genesis(input);
  const request = await capability.author(input.seed, nonce, values);
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const telemetry = new Telemetry("test.commercial-frontage", false);
  const span = telemetry.start("test.commercial-frontage");
  const trace = telemetry.inject(span);
  const worker = transport(telemetry, workerKit);
  try {
    const writer = await siteGeneration(
      journal,
      (r, stop, prior) => planSite(worker.pool, r, telemetry, trace, stop, prior, genesis.catalog),
      { installation: kit },
    );
    const result = await writer.handle(request.command, signal);
    expect(worker.sent.length).toBeGreaterThan(0);
    expect(worker.detached()).toBe(true);
    return { result, before, journal, genesis };
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}

/** @param m - Actual indexed owner and ground contact at one resident distance.
 * @param owner - Published stock identity. @param base - Surveyed grade in metres.
 * @returns Every physical slab datum, crown and frontage feature, read from
 * indexed corner coordinates instead of using the requested height as a proxy. */
function observed(m: SiteGeometry, owner: string, base: number) {
  const slabs = new Map<number, number>(),
    doorway = new Set<string>();
  let roof = -Infinity,
    faces = 0,
    apron = 0;
  for (const { parts, positions, indices, material } of m.batches)
    for (const row of parts) {
      if (row.owner !== owner) continue;
      faces += row.faceCount;
      if (row.part === "frontage.walk" && material === "stone") apron += row.faceCount;
      if (/^t0\.f0\.e\d+\.entry\.(left|right)\.(glass|wood|panel|worn)$/.test(row.part))
        doorway.add(row.part);
      const floor = /^t0\.f(\d+)\.slab\./.exec(row.part);
      if (!floor && !row.part.startsWith("t0.roof.")) continue;
      let top = -Infinity;
      for (let t = row.firstFace * 3; t < (row.firstFace + row.faceCount) * 3; ++t)
        top = Math.max(top, Number(positions[3 * Number(indices[t]) + 1]) - base);
      if (floor) {
        const key = Number(floor[1]);
        slabs.set(key, Math.max(slabs.get(key) ?? -Infinity, top));
      } else roof = Math.max(roof, top);
    }
  return {
    roof,
    faces,
    apron,
    doorway: [...doorway].sort(),
    datums: [...slabs.entries()].sort(([u], [v]) => u - v),
  };
}

/** @param demand - Same precise directive as the real generation.
 * @param load - Exact optional source or Standard's registered historical reader.
 * @returns Real plot and geometry, freshly recovered from command events. */
async function recovered(demand: Demand, load?: typeof optional) {
  const { result, journal, genesis } = await authorAndIssue(demand, load);
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const snapshot = journal.captureRootCheckpoint();
  expect(snapshot.batches).toHaveLength(1);
  expect(snapshot.receipts).toHaveLength(1);
  const reopened = WorldJournal.recover(genesis, structuredClone(snapshot));
  const kit = load ? await load() : await siteForLock(reopened.head().catalog);
  expect(kit.metadata.lock).toBe(genesis.catalog);
  const { plan, request } = await restoreSite(reopened, undefined, kit);
  expect(reopened.captureRootCheckpoint()).toEqual(snapshot);
  expect(request.style).toEqual(home);
  expect(request.frontages).toMatchObject([
    { type: demand.form, style: demand.style, floors: [demand.floors, demand.floors] },
  ]);
  expect(plan.districts).toHaveLength(1);
  const lot = plan.districts?.[0];
  if (!lot) throw Error("Missing verified signed lot");
  expect(lot.item).toMatchObject({
    form: demand.supplied,
    width: 5,
    depth: 5,
    floors: demand.floors,
    style: demand.style,
  });
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(lot.port).toBe(demand.turned ? "road:27:36:0:1" : "road:36:29:1:0");
  expect(field.sample(...lot.front)).toMatchObject({ port: lot.port, road: true, water: false });
  const [x, z] = lot.item.at;
  const address: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
  const stock = tiers.map((detail) => {
    const { geometry } = buildFrontierBlock(field, address, detail);
    if (!geometry) throw Error("Missing independent dry frontage geometry");
    expect(verifyFrontierStock(field, address, geometry)).toBe(true);
    const result = observed(geometry, lot.item.id, lot.item.y);
    expect(result.datums).toHaveLength(demand.floors);
    result.datums.forEach(([floor, metres], i) => {
      expect(floor).toBe(i);
      expect(metres).toBeCloseTo(i * 3.8, 3);
    });
    expect(result.apron).toBe(2);
    expect(result.doorway).toHaveLength(2);
    expect(result.roof).toBeGreaterThan(demand.floors * 3.8);
    return result;
  });
  const [near, far] = stock;
  if (!near || !far) throw Error("Lost Site distance");
  expect(far.faces).toBeLessThan(near.faces / 2);
  expect(far.doorway).toEqual(near.doorway);
  return { near, far };
}

it("publishes a native 12-storey office through the unmodified Standard contract", async () => {
  const { near, far } = await recovered(office);
  expect(near.roof).toBeCloseTo(65.731, 2);
  expect(far.roof).toBeCloseTo(near.roof, 3);
}, 15000);

it.each([retail, opposite])(
  "opts into native tall Retail at $floors storeys",
  async (demand) => {
    const { near } = await recovered(demand, optional);
    expect(near.faces).toBeLessThan(6500);
  },
  15000,
);

/** @param installation - One actual independently enrolled Building version.
 * @param demand - Same physical pitch, style and authorised amount.
 * @returns Indexed local stock read with the original provider's independent
 * envelope/entrance check; this observer can see a later page-charge refusal. */
function native(installation: typeof siteBuildings, demand: Demand) {
  const row = installation.recipes.find(({ form }) => form === demand.supplied);
  const verify = row?.verify;
  if (!row || !verify) throw Error("Missing native stock authorisation");
  const output = new Map<SiteGeometry["detail"], SiteGeometry>();
  const stock = siteStockRegistry([
    {
      ...row,
      verify(item, geometry) {
        if (!verify(item, geometry)) return false;
        output.set(geometry.detail, geometry);
        return true;
      },
    },
  ]);
  let nearCharge = 0;
  const witness = stockExtents(
    {
      id: "prospect",
      form: row.form,
      width: 5,
      depth: 5,
      floors: demand.floors,
      style: demand.style,
      entrance: true,
      support: "land",
    },
    demand.pitch,
    demand.seed,
    undefined,
    stock,
    (_part, points, detail) => {
      if (detail === "near") nearCharge += 52 * points.length + 24 * (points.length - 2);
    },
  );
  const near = output.get("near"),
    far = output.get("far");
  if (!witness || !near || !far) throw Error("No certified native stock");
  return { near, far, nearCharge };
}

/** @param geometry - One exact owner stream from the stock verifier.
 * @param member - The wanted construction IDs. @returns A byte-exact digest
 * of expanded attributed triangles, independent of changed draw buffer offsets. */
function digest(geometry: SiteGeometry, member: (part: string) => boolean = () => true) {
  const h = createHash("sha256");
  for (const { material, parts, positions, normals, colors, indices } of geometry.batches) {
    for (const { part, firstFace, faceCount } of parts) {
      if (!member(part)) continue;
      h.update(canonicalJson([material, part, faceCount]));
      for (let t = 3 * firstFace; t < 3 * (firstFace + faceCount); t++) {
        const j = Number(indices[t]);
        for (const [a, width] of [
          [positions, 3],
          [normals, 3],
          [colors, 4],
        ] as const)
          h.update(new Uint8Array(a.buffer, a.byteOffset + 4 * j * width, 4 * width));
      }
    }
  }
  return h.digest("hex");
}

it("retains complete ground stock and bearing slabs, spending the same independent stock allowance", () => {
  const past = native(siteBuildings, retail);
  const current = native(compactCommercialSiteBuildings, retail);
  expect(past.nearCharge).toBe(2_938_576);
  expect(current.nearCharge).toBe(864_976);
  expect(past.nearCharge).toBeGreaterThan(1536 * 1024);
  expect(current.nearCharge).toBeLessThan(1536 * 1024);
  expect(current.near.bounds).toEqual(past.near.bounds);
  expect(digest(current.far)).toBe(digest(past.far));
  const retained = (part: string) =>
    part.startsWith("t0.f0.") ||
    part === "frontage.walk" ||
    part.includes(".slab.") ||
    part.startsWith("t0.roof.");
  expect(digest(current.near, retained)).toBe(digest(past.near, retained));
  const origOffice = native(siteBuildings, office),
    currentOffice = native(compactCommercialSiteBuildings, office);
  for (const detail of tiers)
    expect(digest(currentOffice[detail])).toBe(digest(origOffice[detail]));
});

it("does not reserve stock under the previous expensive reader or on an undersized signed page", async () => {
  const old = await authorAndIssue(retail);
  const small = await authorAndIssue(retail, optional, 4);
  expect(old.result).toMatchObject({ kind: "Unresolved" });
  expect(small.result).toMatchObject({ kind: "Unresolved" });
  for (const { journal, before } of [old, small]) {
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 2)).toEqual([]);
    expect(journal.commandReceipts(undefined, 2)).toEqual([]);
  }
}, 15000);
