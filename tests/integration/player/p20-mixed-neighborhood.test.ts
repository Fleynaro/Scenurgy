import { expect, it } from "vitest";
import { compactCommercialSiteBuildings } from "@scenurgy/buildings-pack/site";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteGeometry, SiteSketch } from "@scenurgy/settlement-pack";
import {
  checkDistricts,
  densePageBytes,
  frontierPacketBytes,
  planSiteFrontier,
  supportsFrontierArms,
  verifyFrontierStock,
  visitPad,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteGeneration,
  streetFrontSitePack,
  streetJunctionSitePack,
  streetLaneSitePack,
  urbanContinuitySitePack,
  urbanSeamSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import { openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { transport } from "../assets/site-transport";
import { inspectMetricFront } from "../settlement/street-fronts";
import { inspectSplit, occupiedPages } from "../settlement/street-seams";

const envelope = {
  min: [-70, -28],
  end: [-4, 31],
  subdivide: true,
  sharedGrade: true,
  pageSeam: true,
} as const;
const style = { period: 0.8, richness: 0.53, hue: 159 };
const uses = [
  {
    id: "cottages",
    type: "built:Dwelling",
    selected: "built:Dwelling",
    floors: 1,
    count: 3,
    pad: [3, 3],
    style,
  },
  {
    id: "terraces",
    type: "built:MultiFamily",
    selected: "built:Apartments",
    floors: 6,
    count: 2,
    pad: [5, 3],
    style,
  },
  {
    id: "market",
    type: "built:Retail",
    selected: "built:Shop",
    floors: 10,
    count: 2,
    pad: [5, 5],
    style: { period: 0.21, richness: 0.74, hue: 28 },
  },
  {
    id: "exchange",
    type: "built:Office",
    selected: "built:Office",
    floors: 12,
    count: 1,
    pad: [5, 5],
    style: { period: 0.94, richness: 0.87, hue: 212 },
  },
] as const;

const sketch: SiteSketch = {
  size: 23,
  cellSize: 7.5,
  relief: 1.2,
  vegetation: 0.26,
  rivers: 0,
  lakes: 0,
  style,
  items: [],
  links: [],
  samples: [],
  courses: [
    {
      id: "trunk",
      layer: "road",
      vertices: [
        [0, 11],
        [22, 11],
      ],
    },
  ],
  frontages: uses.map((u) => ({
    ...envelope,
    id: u.id,
    type: u.type,
    count: [u.count, u.count],
    floors: [u.floors, u.floors],
    ...(u.style !== style && { style: u.style }),
    ...(u.id === "terraces" && {
      walkWidth: 1.18,
      promenade: [
        [-65, -18],
        [-13, -12],
      ] as const,
      continuity: true as const,
    }),
  })),
};

/** @returns A fresh link of the usual Standard authoring vocabulary with
 * the exact optional building, signed street and foundation readers. */
const install = () =>
  installPinnedSiteProviders(
    nativeStandardPins.filter(([namespace]) => namespace !== "built"),
    [
      compactCommercialSiteBuildings,
      streetFrontSitePack,
      streetLaneSitePack,
      streetJunctionSitePack,
      urbanSeamSitePack,
      urbanContinuitySitePack,
    ],
  );

/** @param field - Exact reopened terrain. @param at - Observed dry main port.
 * @returns Every reachable dry station within the small signed rectangle and
 * its edge join. Cardinal moves are required: identical port IDs or corner
 * contacts do not establish that the separate entrances share a street. */
function roadReach(field: SiteFrontier, at: Cell) {
  const frontier = [at],
    seen = new Set<string>();
  for (let i = 0; i < frontier.length; i++) {
    const p = frontier[i];
    if (!p) throw Error("Invalid test station");
    const [x, z] = p,
      name = p.join(":");
    if (
      seen.has(name) ||
      x < envelope.min[0] ||
      x > 0 ||
      z < envelope.min[1] ||
      z >= envelope.end[1]
    )
      continue;
    const s = field.sample(x, z);
    if (!s.road || s.water || s.bridge || s.excluded) continue;
    seen.add(name);
    frontier.push([x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]);
  }
  return seen;
}

/** @param mesh - Independently emitted page. @param owner - One split shop.
 * @returns Actual indexed ground slab area, excluding the other winding and apron. */
function groundPlate(mesh: SiteGeometry, owner: string) {
  let ground = 0;
  for (const { positions, indices, parts } of mesh.batches)
    for (const run of parts) {
      if (run.owner !== owner || !run.part.startsWith("t0.f0.slab.")) continue;
      for (let t = run.firstFace * 3; t < 3 * (run.firstFace + run.faceCount); t += 3) {
        const a = 3 * Number(indices[t]),
          b = 3 * Number(indices[t + 1]),
          c = 3 * Number(indices[t + 2]);
        const x = (i: number) => Number(positions[i]),
          z = (i: number) => Number(positions[i + 2]);
        ground += Math.max(0, (x(b) - x(a)) * (z(c) - z(a)) - (z(b) - z(a)) * (x(c) - x(a))) / 2;
      }
    }
  return { ground };
}

it("publishes and cold reopens a single mixed signed neighbourhood with the tall native shop split", async () => {
  const host = await install(),
    compute = await install();
  expect(host.metadata.lock).toBe(compute.metadata.lock);
  expect(host.metadata.lock).toBe(
    "258d2b9435c4d7affaff490477932738bd4834f7f9bab8c792860ebdb575c054",
  );
  expect(host.metadata.packPin("built")?.version.split("-")[0]).toBe("1.2.0");
  expect(host.metadata.packPin("urbanpairs")?.version.split("-")[0]).toBe("1.2.0");
  const context = allocatePlayerDraft(
    parseWorldSeed(52029),
    "5e967cf0-fc6b-4ce1-b359-322453b02e7a",
  );
  const author = siteAuthoring(() => Promise.resolve(host));
  const genesis = await author.genesis(context);
  const draft = await author.author(
    context.seed,
    "5e967cf0-fc6b-4ce1-b359-322453b02e7a",
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const journal = new WorldJournal(genesis);
  const telemetry = new Telemetry("test.mixed-neighbourhood", false);
  const span = telemetry.start("test.mixed-neighbourhood.author");
  const trace = telemetry.inject(span);
  const stop = new AbortController().signal;
  const worker = transport(telemetry, compute);
  try {
    const writer = await siteGeneration(
      journal,
      (r, s, prior) => planSite(worker.pool, r, telemetry, trace, s, prior, genesis.catalog, host),
      { installation: host },
    );
    const outcome = await writer.handle(draft.command, stop);
    expect(outcome, canonicalJson(outcome)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    expect(worker.detached()).toBe(true);
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, "ok");
  }
  const checkpoint = journal.captureRootCheckpoint();
  expect(checkpoint.batches).toHaveLength(1);
  expect(checkpoint.receipts).toHaveLength(1);
  const cold = WorldJournal.recover(genesis, structuredClone(checkpoint)),
    reader = await install();
  const { plan, request } = await restoreSite(cold, undefined, reader);
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
  const byId = <T extends { readonly id: string }>(rows: readonly T[] = []) =>
    [...rows].sort((a, b) => a.id.localeCompare(b.id));
  expect(byId(request.frontages)).toEqual(byId(sketch.frontages));
  expect(plan.blockStreets).toHaveLength(1);
  expect(plan.districts).toHaveLength(8);
  const field = planSiteFrontier(request, plan, reader.stock, reader);
  if (field.kind !== "Planned" || !field.growth || !plan.districts)
    throw Error("Missing checked shared district");
  const plots = plan.districts;
  const port = field.ports.find((p) => p.id === plots[0]?.port);
  if (!port) throw Error("No shared trunk");
  expect(port.at).toEqual([0, 11]);
  const reach = roadReach(field, port.at);
  const used = new Set<string>(),
    addresses = new Map<string, Cell>();
  let splitShop: (typeof plots)[number] | undefined;
  for (const group of uses) {
    const selected = plots.filter((p) => p.zone === group.id);
    expect(selected).toHaveLength(group.count);
    for (const lot of selected) {
      const { item, front } = lot;
      expect(item).toMatchObject({
        form: group.selected,
        floors: group.floors,
        style: group.style,
        entrance: true,
      });
      expect([item.width, item.depth]).toEqual(group.pad);
      expect(lot.port).toBe(port.id);
      expect(reach.has(front.join(":"))).toBe(true);
      expect(field.sample(...front)).toMatchObject({ road: true, water: false, y: item.y });
      expect(
        visitPad(item, (x, z, foundation) => {
          const t = field.sample(x, z),
            key = [x, z].join(":");
          if (t.water || t.excluded || t.y !== item.y) return false;
          if (foundation && (t.road || used.has(key))) return false;
          if (foundation) used.add(key);
          return true;
        }),
      ).toBe(true);
      const pages = occupiedPages(item);
      expect(pages.length).toBeLessThanOrEqual(2);
      if (pages.length === 2 && group.id === "market") splitShop = lot;
      for (const address of pages) addresses.set(address.join(":"), address);
    }
  }
  expect(used.size).toBe(132);
  expect(new Set(plots.map(({ item }) => item.id)).size).toBe(8);
  expect(addresses.size).toBeLessThanOrEqual(10);

  // A fresh transfer realm independently materialises only occupied blocks,
  // then the host rechecks each supplier's actual body and shared road.
  const deliverySpan = telemetry.start("test.mixed-neighbourhood.cold");
  const delivery = transport(telemetry, await install());
  let peak = 0;
  const apron = new Map<string, number>(),
    storeys = new Map<string, Map<number, number>>();
  try {
    const read = await openFrontierReader(
      delivery.pool,
      request,
      field,
      telemetry,
      telemetry.inject(deliverySpan),
      reader.metadata.lock,
    );
    for (const address of [...addresses.values()].reverse()) {
      const { geometry } = await read(address, stop);
      if (!geometry) throw Error("Missing cold block");
      expect(verifyFrontierStock(field, address, geometry)).toBe(true);
      expect(supportsFrontierArms(field, address, geometry)).toBe(true);
      peak = Math.max(peak, frontierPacketBytes(geometry));
      for (const { parts, positions, indices } of geometry.batches)
        for (const { part, owner, faceCount, firstFace } of parts) {
          if (!owner) continue;
          if (part === "frontage.walk") apron.set(owner, (apron.get(owner) ?? 0) + faceCount);
          const f = /^t0\.f(\d+)\.slab\./.exec(part);
          if (!f) continue;
          let levels = storeys.get(owner);
          if (!levels) storeys.set(owner, (levels = new Map<number, number>()));
          const level = Number(f[1]);
          let top = levels.get(level) ?? -Infinity;
          for (let t = 3 * firstFace; t < 3 * (firstFace + faceCount); ++t)
            top = Math.max(top, Number(positions[3 * Number(indices[t]) + 1]));
          levels.set(level, top);
        }
    }
    expect(delivery.detached()).toBe(true);
  } finally {
    delivery.pool.dispose();
    telemetry.finish(deliverySpan, "ok");
    await telemetry.shutdown();
  }
  expect(peak).toBeLessThanOrEqual(densePageBytes);
  expect(apron.size).toBe(8);
  expect([...apron.values()]).toEqual(Array.from({ length: 8 }, () => 4));
  for (const lot of plots) {
    const { item } = lot;
    if (item.form !== "built:Office" && item.form !== "built:Shop") continue;
    const measured = [...(storeys.get(item.id) ?? [])].sort(([a], [b]) => a - b);
    expect(measured).toHaveLength(item.floors);
    measured.forEach(([floor, actualY], index) => {
      expect(floor).toBe(index);
      expect(actualY - item.y).toBeCloseTo(index * 3.8, 3);
    });
  }
  if (!splitShop) throw Error("A seam grant is not a two-page native building");
  const proof = await inspectSplit(field, splitShop, groundPlate);
  expect(proof.total).toBeGreaterThan(410);
  expect(proof.axis).toBe(1);
  const office = plots.find(({ zone }) => zone === "exchange");
  if (!office || occupiedPages(office.item).length !== 1) throw Error("Missing independent office");
  expect((await inspectMetricFront(field, office)).door).toBeGreaterThan(0);
  const noGrant = {
    ...request,
    frontages:
      request.frontages?.map((z) => {
        if (z.id !== splitShop.zone) return z;
        const edited = { ...z };
        delete edited.pageSeam;
        return edited;
      }) ?? [],
  };
  expect(checkDistricts(noGrant, plan, reader)).toBe(false);
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
}, 18000);
