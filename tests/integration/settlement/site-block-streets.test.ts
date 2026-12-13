import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  fitFrontierBlocks,
  frontierContactBytes,
  frontierDisplayKeyBytes,
  frontierOwnerHeaderBytes,
  installedUrbanBlocks,
  regionIssue,
  regionalVersion,
  indexSignedPlots,
  densePageBytes,
  frontierPacketBytes,
  supportsDryApproaches,
  supportsFrontierArms,
  installedBlockStreets,
  type SiteFrontier,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  installSiteProviders,
  blockStreetSitePack,
  urbanBlocksSitePack,
  parcelInfillSitePack,
  streetSectionSitePack,
  regionalSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { payload, siteReply } from "../../../apps/client/compute/site/packet";
import { inspectStreetSection } from "./street-section";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
const signal = new AbortController().signal;
const sample: SiteSketch = {
  size: 23,
  cellSize: 7.5,
  relief: 1.2,
  vegetation: 0.4,
  lakes: 0,
  rivers: 0,
  style: { hue: 192, period: 0.8, richness: 0.4 },
  items: [],
  links: [],
  samples: [],
  courses: [
    {
      id: "public",
      layer: "road",
      vertices: [
        [0, 11],
        [22, 11],
      ],
    },
  ],
  frontages: [
    {
      id: "residents",
      type: "built:MultiFamily",
      min: [-50, -12],
      end: [-2, 34],
      count: [11, 13],
      floors: [3, 8],
    },
    { id: "work", type: "built:Shop", min: [-50, -12], end: [-2, 34], count: [4, 6] },
  ],
};
async function generate(input: SiteSketch, seed = 11902) {
  const kit = await bundledSite();
  const root = {
    world: parseDurableId("urban:districts", ""),
    timeline: parseDurableId("road:survey", ""),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(seed),
  };
  const host = await installedWorldGeneration();
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const result = await host.handle(journal, canonicalJson(siteDraft(root, input)), signal);
  return { result, root, journal, before, input };
}

it("reopens the exact outdoor-stock edition without giving it new block streets", async () => {
  const lock = "024a0fda8d0a8b8f0d9ee1462cb7cd684c54cac4720451199268f98f7251b4fe";
  const [active, retained] = await Promise.all([bundledSite(), siteForLock(lock)]);
  expect(active.metadata.packPin("blockstreet")?.namespace).toBe("blockstreet");
  expect(retained.metadata.lock).toBe(lock);
  expect(retained.metadata.packPin("street-fixtures")?.namespace).toBe("street-fixtures");
  expect(retained.metadata.packPin("blockstreet")).toBeUndefined();
}, 15000);

async function read(data: Awaited<ReturnType<typeof generate>>) {
  const { result, root, journal } = data;
  expect(result, JSON.stringify(result).slice(0, 400)).toMatchObject({ kind: "Committed" });
  const archive = journal.captureRootCheckpoint();
  const kit = await siteForLock(root.catalog);
  const cold = WorldJournal.recover(root, structuredClone(archive));
  const { request, plan } = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  const grid = plan.blockStreets?.[0];
  if (field.kind !== "Planned" || !plan.districts || !grid)
    throw Error("Missing cold street field");
  return { field, plan, request, kit, grid, plots: plan.districts };
}

const pageOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];

/** Observe the emitted visual triangles and the separate solid input. A station
 * flag and a renderer claiming to have an entrance are not a traversable road. */
async function inspectPage(field: SiteFrontier, at: Cell) {
  const page = pageOf(at);
  const { geometry } = buildFrontierBlock(field, page);
  if (!geometry) throw Error("Missing street mesh");
  expect(frontierPacketBytes(geometry)).toBeLessThan(densePageBytes);
  expect(verifyFrontierStock(field, page, geometry)).toBe(true);
  expect(supportsFrontierArms(field, page, geometry)).toBe(true);
  const observed = await readSiteSurfaces(
    geometry,
    {
      placed: field.growth?.plots(page).map((p) => p.item) ?? [],
      size: frontierSide,
      cellSize: field.plan.cellSize,
    },
    signal,
  );
  const ground = observed?.contacts.find((c) => c.owner === null);
  expect(supportsDryApproaches(field, geometry, ground, page)).toBe(true);
  expect(supportsDryApproaches(field, geometry, undefined, page)).toBe(false);
  expect(
    supportsDryApproaches(
      field,
      {
        ...geometry,
        batches: geometry.batches.map((b) =>
          b.parts.some((p) => p.part === "path") ? { ...b, material: "glass" as const } : b,
        ),
      },
      ground,
      page,
    ),
  ).toBe(false);
  return geometry;
}

it("funds distinct mixed premises with connected blocks, not isolated roads or fabricated owners", async () => {
  const { field, plan, request, kit, grid, plots } = await read(await generate(sample));
  expect(plan.blockStreets).toHaveLength(1);
  expect(plots.filter((p) => p.item.form === "built:Apartments")).toHaveLength(13);
  expect(plots.filter((p) => p.item.form === "built:Shop")).toHaveLength(6);
  expect(new Set(plots.map((p) => pageOf(p.item.at).join(":"))).size).toBe(plots.length);
  expect(new Set(plots.map((p) => p.item.floors)).size).toBeGreaterThan(3);
  const retained = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const support = await readSiteSurfaces(retained, plan, signal);
  expect(
    supportsDryApproaches(
      field,
      retained,
      support?.contacts.find((p) => p.owner === null),
    ),
  ).toBe(true);

  // Enumerate dry neighbours, not radius intersections or labels: every actual
  // entrance must be reachable from the unedited retained mouth via paving.
  const queue: Cell[] = [[-1, 11]];
  const seen = new Set<string>();
  for (const [x, z] of queue) {
    const id = [x, z].join(":");
    if (seen.has(id) || x < -50 || x >= 0 || z < -12 || z >= 34) continue;
    const t = field.sample(x, z);
    if (!t.road || t.water || t.port !== grid.port) continue;
    seen.add(id);
    queue.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
  }
  expect(plots.every(({ front }) => seen.has(front.join(":")))).toBe(true);
  for (const x of grid.rows)
    for (const z of grid.columns) expect(seen.has([x, z].join(":"))).toBe(true);
  const [row] = grid.rows,
    [column] = grid.columns;
  const first = plots[0];
  if (!first || row === undefined || column === undefined) throw Error("Missing signed junction");
  await inspectPage(field, [row, column]);
  await inspectPage(field, first.front);
  const owner = buildFrontierBlock(field, pageOf(first.item.at)).geometry;
  expect(owner?.owners[0]?.id).toBe(first.item.id);

  const corrupt = { ...plan, blockStreets: [{ ...grid, rows: [row, 2 ** 29] }] };
  expect(checkDistricts(request, corrupt, kit)).toBe(false);
  expect(checkDistricts(request, { ...plan, blockStreets: [grid, grid] }, kit)).toBe(false);
  expect(
    checkDistricts(request, { ...plan, blockStreets: [{ ...grid, port: "road:ghost" }] }, kit),
  ).toBe(false);
  expect(planSiteFrontier(request, corrupt, kit.stock, kit).kind).toBe("Unresolved");
  const copy = { ...kit };
  expect(installedBlockStreets(copy, kit.metadata.lock)).toBe(false);
  expect(checkDistricts(request, plan, copy)).toBe(false);
  const answer = { kind: "Witness", work: 1, plan };
  expect(siteReply(answer, request, kit, kit.metadata.lock).kind).toBe("Witness");
  expect(() => siteReply(answer, request, copy, kit.metadata.lock)).toThrow();
  expect(() =>
    payload(
      {
        op: "frontier",
        version: "site:frontier/v1",
        cell: [0, 1],
        request,
        plan,
        catalog: kit.metadata.lock,
      },
      copy,
    ),
  ).toThrow();
}, 45000);

it("rotates to a distant positive axis; the local pin and interleaved signed pages survive", async () => {
  const far: SiteSketch = {
    ...sample,
    size: 19,
    cellSize: 6.25,
    relief: 1.9,
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [
          [8, 0],
          [8, 18],
        ],
      },
    ],
    items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
    frontages: [
      {
        id: "housing",
        type: "built:Dwelling",
        min: [-10, 1_000_000],
        end: [36, 1_000_040],
        count: [15, 17],
        floors: [1, 2],
        style: { period: 0.16, richness: 0.35, hue: 40 },
      },
    ],
  };
  const { field, plan, grid, plots } = await read(await generate(far, 296361));
  expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([2, 6]);
  expect(plots.length).toBeGreaterThanOrEqual(15);
  expect(plots.every((p) => p.item.at[1] >= 1_000_000 && p.item.style.period === 0.16)).toBe(true);
  const [row] = grid.rows,
    [column] = grid.columns;
  if (row === undefined || column === undefined) throw Error("Missing collector");
  const page: Cell = [column, row];
  const first = await inspectPage(field, page);
  buildFrontierBlock(field, [2, -4]);
  const second = buildFrontierBlock(field, pageOf(page)).geometry;
  expect(second?.batches.map((b) => b.positions)).toEqual(first.batches.map((b) => b.positions));
}, 45000);
const metropolitan: SiteSketch = {
  ...sample,
  cellSize: 8,
  relief: 1.65,
  frontages: [
    {
      id: "apartments",
      type: "built:MultiFamily",
      min: [-50, -16],
      end: [-2, 40],
      count: [18, 20],
      floors: [3, 6],
    },
    {
      id: "merchants",
      type: "built:Retail",
      min: [26, -16],
      end: [74, 40],
      count: [21, 24],
      floors: [1, 2],
    },
    {
      id: "cottages",
      type: "built:Dwelling",
      min: [-98, -16],
      end: [-50, 40],
      count: [31, 33],
      floors: [1, 2],
      style: { period: 0.08, richness: 0.42, hue: 32 },
    },
    {
      id: "garden",
      type: "built:Dwelling",
      min: [74, -16],
      end: [122, 40],
      count: [31, 33],
      floors: [1, 2],
      style: { period: 0.68, richness: 0.67, hue: 153 },
    },
  ],
};
it("commits a hundred independent addresses with bounded page residency", async () => {
  const current = await bundledSite();
  const input = readSiteSketch(canonicalJson(metropolitan), sketchVocabulary(current));
  const { field, plots, plan, kit, request } = await read(await generate(input, 41208));
  expect(plots).toHaveLength(110);
  expect(plan.blockStreets).toHaveLength(4);
  expect(new Set(plots.map(({ item }) => pageOf(item.at).join(":"))).size).toBe(plots.length);
  const spans = new Map((input.frontages ?? []).map((g) => [g.id, g]));
  const quantities = new Map<string, number>();
  let peakBytes = 0;
  const sizes = new Set<number>();
  // Exercise every owner's actual stream and solid input, not a count times
  // a sample's cost. Retain just one bounded page and a few scalars at a time.
  for (const { item, zone } of plots) {
    const target = spans.get(zone);
    if (!target) throw Error("Undeclared street district");
    quantities.set(zone, (quantities.get(zone) ?? 0) + 1);
    expect(item.style).toEqual(target.style ?? input.style);
    expect(item.floors).toBeGreaterThanOrEqual(target.floors?.[0] ?? 1);
    expect(item.floors).toBeLessThanOrEqual(target.floors?.[1] ?? 12);
    const page = pageOf(item.at);
    const [one] =
      fitFrontierBlocks(field, [page], densePageBytes - frontierOwnerHeaderBytes(1), signal, {
        measuredExtents: true,
      }) ?? [];
    const mesh = one?.geometry;
    if (!mesh) throw Error("Missing measured page");
    expect(mesh.owners.map((o) => o.id)).toEqual([item.id]);
    expect(verifyFrontierStock(field, page, mesh)).toBe(true);
    const contact = frontierContactBytes(mesh, new Map([[item.id, item.y]]));
    if (contact === undefined) throw Error("Missing native bearing");
    peakBytes = Math.max(
      peakBytes,
      frontierPacketBytes(mesh) + contact + frontierDisplayKeyBytes(mesh),
    );
    sizes.add(
      mesh.batches.reduce(
        (n, b) => n + b.parts.reduce((m, p) => m + (p.owner === item.id ? p.faceCount : 0), 0),
        0,
      ),
    );
  }
  for (const [id, zone] of spans) expect(quantities.get(id)).toBe(zone.count[1]);
  expect(peakBytes).toBeLessThan(densePageBytes);
  expect(sizes.size).toBeGreaterThan(10);
  // A bounded directory is not a larger mesh permission. Historical zoning
  // grammar, older decoders and arbitrary object copies cannot mint the grant.
  const old = await installSiteProviders([regionalSitePack, blockStreetSitePack, siteBuildings]);
  expect(installedUrbanBlocks(old, old.metadata.lock)).toBe(false);
  expect(() => readSiteSketch(canonicalJson(metropolitan), sketchVocabulary(old))).toThrow();
  expect(() => indexSignedPlots(plots, old)).toThrow();
  expect(() =>
    siteReply({ kind: "Witness", work: 1, plan }, request, old, old.metadata.lock),
  ).toThrow();
  expect(checkDistricts(request, plan, old)).toBe(false);
  const context = {
    kit,
    field,
    grant: {
      catalog: kit.metadata.lock,
      generation: regionalVersion,
      min: [-200, -200],
      end: [200, 200],
      excluded: [],
    },
  } as const;
  const overflow = (input.frontages ?? []).map((f) => ({ ...f, count: [33, 33] as const }));
  expect(regionIssue(context, overflow)).toBe("BudgetExceeded");
}, 60000);

it("requires the authentic block reader and its urban extension together", async () => {
  await expect(installSiteProviders([regionalSitePack, urbanBlocksSitePack])).rejects.toThrow();
  await expect(
    installSiteProviders([regionalSitePack, blockStreetSitePack, { ...urbanBlocksSitePack }]),
  ).rejects.toThrow();
});

/** Count a single winding of each horizontal indexed floor plate. In the
 * installed apartment and office fixtures each floor is a single solid slab:
 * its two skins have opposite winding, vertical risers have zero plan area.
 * The roof, apron and balcony are neither usable floor area nor a second
 * footprint. This measures plate projections, not net leasable room area. */
function slabAreas(mesh: SiteGeometry, id: string) {
  let ground = 0,
    all = 0;
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== id || !/\.f\d+\.slab\./.test(part.part)) continue;
      const v = batch.positions;
      const at = (i: number) => Number(batch.indices[i]) * 3;
      for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i += 3) {
        const a = at(i),
          b = at(i + 1),
          c = at(i + 2);
        const twice =
          (Number(v[b]) - Number(v[a])) * (Number(v[c + 2]) - Number(v[a + 2])) -
          (Number(v[b + 2]) - Number(v[a + 2])) * (Number(v[c]) - Number(v[a]));
        if (twice <= 0) continue;
        if (part.part.includes(".f0.")) ground += twice / 2;
        all += twice / 2;
      }
    }
  return { ground, all };
}

// A hard minimum of 22 plots with 7 x 7 graded pads in a 48 x 48
// district consumes at least 46.8% of its stations. Metre-spaced lanes
// at this pitch previously cut across enough pages to fail before solving.
const pressures: SiteSketch = {
  ...sample,
  cellSize: 5.6,
  relief: 1.3,
  frontages: [
    {
      id: "north",
      type: "built:MultiFamily",
      min: [-49, -9],
      end: [-1, 39],
      count: [22, 30],
      floors: [4, 5],
    },
    {
      id: "south",
      type: "built:Office",
      min: [31, -9],
      end: [79, 39],
      count: [22, 30],
      floors: [3, 4],
    },
    {
      id: "new",
      type: "built:Office",
      min: [-97, -9],
      end: [-49, 39],
      count: [22, 30],
      floors: [3, 4],
    },
    {
      id: "old",
      type: "built:MultiFamily",
      min: [79, -9],
      end: [127, 39],
      count: [22, 30],
      floors: [4, 5],
    },
  ],
};

it("fits pressured mixed districts and measures actual slab occupation on every signed page", async () => {
  const { field, plots, plan } = await read(await generate(pressures, 11902));
  expect(plots.length).toBeGreaterThan(100);
  expect(plan.blockStreets).toHaveLength(4);
  const building =
    plots.find((p) => pageOf(p.item.at).join(":") !== pageOf(p.front).join(":")) ?? plots[0];
  if (!building) throw Error("Missing commissioned plot");
  await inspectStreetSection(field, building.item, building.front);
  const uncommissioned = buildFrontierBlock(field, [-20, 1]).geometry;
  expect(
    uncommissioned?.batches.some((b) => b.parts.some((p) => p.part.startsWith("street."))),
  ).toBe(false);
  const zones = pressures.frontages ?? [];
  const sites = zones.reduce((n, z) => n + (z.end[0] - z.min[0]) * (z.end[1] - z.min[1]), 0);
  for (const z of zones) {
    const count = plots.filter((p) => p.zone === z.id).length;
    expect(count).toBeGreaterThanOrEqual(z.count[0]);
    expect(count).toBeLessThanOrEqual(z.count[1]);
  }
  const aprons = new Set<string>();
  let graded = 0,
    slab = 0,
    floors = 0;
  for (const { item } of plots) {
    const page = pageOf(item.at);
    const mesh = buildFrontierBlock(field, page).geometry;
    if (!mesh) throw Error("Missing infill page");
    expect(verifyFrontierStock(field, page, mesh)).toBe(true);
    const contact = frontierContactBytes(mesh, new Map([[item.id, item.y]]));
    if (contact === undefined) throw Error("Missing measured contact");
    expect(frontierPacketBytes(mesh) + contact + frontierDisplayKeyBytes(mesh)).toBeLessThan(
      densePageBytes,
    );
    const { ground, all } = slabAreas(mesh, item.id);
    expect(ground).toBeGreaterThan(200);
    expect(ground).toBeLessThan(item.width * item.depth * pressures.cellSize ** 2);
    expect(all).toBeGreaterThanOrEqual(ground * item.floors * 0.85);
    expect(all).toBeLessThanOrEqual(ground * item.floors * 1.2);
    slab += ground;
    floors += all;
    graded += item.width * item.depth;
    const hx = ((item.turn % 2 ? item.depth : item.width) + 1) / 2;
    const hz = ((item.turn % 2 ? item.width : item.depth) + 1) / 2;
    for (let x = item.at[0] - hx; x <= item.at[0] + hx; ++x)
      for (let z = item.at[1] - hz; z <= item.at[1] + hz; ++z) {
        const key = [x, z].join(":");
        if (aprons.has(key)) throw Error("Overlapping grading aprons");
        aprons.add(key);
      }
  }
  const gross = sites * pressures.cellSize ** 2;
  // Include every unbuilt station and road in the denominator, not just
  // the subset of owner pages a camera happened to request.
  expect(graded / sites).toBeGreaterThan(0.28);
  expect(aprons.size / sites).toBeGreaterThan(0.55);
  expect(slab / gross).toBeGreaterThan(0.12);
  expect(floors / gross).toBeGreaterThan(0.48);
}, 60000);

it("does not infer infill policy from a matching spelling or an absent base edition", async () => {
  const base = [regionalSitePack, blockStreetSitePack];
  await expect(
    installSiteProviders([...base, urbanBlocksSitePack, streetSectionSitePack]),
  ).rejects.toThrow();
  await expect(
    installSiteProviders([
      ...base,
      urbanBlocksSitePack,
      parcelInfillSitePack,
      { ...streetSectionSitePack },
    ]),
  ).rejects.toThrow();
  await expect(installSiteProviders([...base, parcelInfillSitePack])).rejects.toThrow();
  await expect(
    installSiteProviders([...base, urbanBlocksSitePack, { ...parcelInfillSitePack }]),
  ).rejects.toThrow();
});
