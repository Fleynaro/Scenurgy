import {
  urbanSeamCatalog,
  urbanSupportCatalog,
  urbanLateralCatalog,
} from "../../../apps/client/composition/site/urban-seam.edition";
import {
  inspectPriorLane,
  inspectSplit,
  inspectSplitContacts,
  occupiedPages,
} from "./street-seams";
import { inspectSupport, nativeDepth } from "./street-support";
import { inspectContinuity } from "./street-continuity";
import { inspectGrade } from "./street-grade";
import { inspectPromenade } from "./street-promenade";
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
  issuedDensePages,
  plotId,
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
  frontierLane,
  planSiteFrontier,
  verifyFrontierStock,
  verifyDistricts,
  visitPad,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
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
  streetRibbonSitePack,
  streetFrontSitePack,
  streetLaneSitePack,
  streetJunctionSitePack,
  urbanGradeSitePack,
  urbanSeamSitePack,
  urbanLateralSitePack,
  urbanPairSitePack,
  urbanRimSitePack,
  urbanAxisSitePack,
  urbanWalkSitePack,
  urbanContinuitySitePack,
  urbanSupportSitePack,
  regionalSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { payload, siteReply } from "../../../apps/client/compute/site/packet";
import { sketchCandidate } from "../../../apps/client/player/site-editor/from-command";
import { inspectPairs } from "./street-pairs";
import { inspectJunctions } from "./street-junctions";
import { inspectLanes } from "./street-lanes";
import { inspectBend } from "./street-bends";
import { inspectMetricFront, forcedOverrun } from "./street-fronts";
import { inspectStreetSection } from "./street-section";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  bundledSite,
  retainedSites,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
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
async function generate(input: SiteSketch, seed = 11902, lock?: string) {
  const bundled = await bundledSite();
  const kit = lock ? await siteForLock(lock) : bundled;
  const root = {
    world: parseDurableId("urban:districts", ""),
    timeline: parseDurableId("road:survey", ""),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(seed),
  };
  // The capability belongs to this trusted host, never to the wire.
  // Keep ordinary and historic dispatch intact. In particular the terrain
  // receiver alone must not install a writer for every new World.
  const extension =
    (lock === urbanSeamCatalog || lock === urbanSupportCatalog || lock === urbanLateralCatalog) &&
    kit !== bundled &&
    !(await retainedSites()).some((s) => s.metadata.lock === lock);
  const host = await installedWorldGeneration({}, extension ? [siteLayoutCapability(kit)] : []);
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
          b.parts.some((p) => p.part === "path" || p.part.startsWith("street.bend."))
            ? { ...b, material: "glass" as const }
            : b,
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
  await inspectBend(field, [-48, -9], [0, 1]);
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
 * installed apartment and office fixtures each floor is a single solid slab;
 * for the house we measure only the base stone (never infer upper plates):
 * its two skins have opposite winding, vertical risers have zero plan area.
 * The roof, apron and balcony are neither usable floor area nor a second
 * footprint. This measures plate projections, not net leasable room area. */
function slabAreas(mesh: SiteGeometry, id: string) {
  let ground = 0,
    all = 0;
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== id || (part.part !== "base.stone" && !/\.f\d+\.slab\./.test(part.part)))
        continue;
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
        if (part.part === "base.stone" || part.part.includes(".f0.")) ground += twice / 2;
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
    installSiteProviders([
      ...base,
      urbanBlocksSitePack,
      parcelInfillSitePack,
      streetRibbonSitePack,
    ]),
  ).rejects.toThrow();
  await expect(
    installSiteProviders([
      ...base,
      urbanBlocksSitePack,
      parcelInfillSitePack,
      streetSectionSitePack,
      { ...streetRibbonSitePack },
    ]),
  ).rejects.toThrow();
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

// A different axis, an authored bent spine and two non-square districts.
// Neither services nor aperture positions are inferred from a presentation.
const meander: SiteSketch = {
  ...sample,
  cellSize: 6.4,
  relief: 2.35,
  vegetation: 0.71,
  courses: [
    {
      id: "bend",
      layer: "road",
      vertices: [
        [9, 0],
        [9, 4],
        [14, 9],
        [14, 14],
        [12, 16],
        [12, 22],
      ],
    },
  ],
  frontages: [
    {
      id: "old",
      type: "built:Dwelling",
      min: [-21, -44],
      end: [30, -4],
      count: [16, 19],
      floors: [1, 2],
      style: { period: 0.17, richness: 0.76, hue: 39 },
    },
    {
      id: "shops",
      type: "built:Retail",
      min: [-21, -44],
      end: [30, -4],
      count: [4, 6],
      floors: [1, 2],
      style: { period: 0.24, richness: 0.72, hue: 33 },
    },
    {
      id: "residents",
      type: "built:MultiFamily",
      min: [-8, 27],
      end: [36, 75],
      count: [11, 15],
      floors: [3, 6],
      style: { period: 0.77, richness: 0.67, hue: 165 },
    },
    {
      id: "trade",
      type: "built:Business",
      min: [-8, 27],
      end: [36, 75],
      count: [5, 7],
      floors: [2, 4],
      style: { period: 0.81, richness: 0.58, hue: 201 },
    },
  ],
};

it("joins unequal opposing neighbourhoods to two distinct, bent street mouths", async () => {
  const { field, plan, plots, kit } = await read(await generate(meander, 133437));
  const routes = plan.blockStreets ?? [];
  expect(routes).toHaveLength(2);
  await inspectBend(field, [7, -34], [1, 0]);
  const domains = meander.frontages ?? [];
  const heights = new Map<string, number>(),
    shapes = new Set<string>(),
    actual = new Set<string>();
  const facings = new Set<number>();
  for (const group of domains) {
    const matching = plots.filter((p) => p.zone === group.id);
    expect(matching.length).toBeGreaterThanOrEqual(group.count[0]);
    expect(matching.length).toBeLessThanOrEqual(group.count[1]);
    for (const { item, front, port } of matching) {
      const service = field.sample(...front);
      expect(service).toMatchObject({ road: true, water: false, bridge: false, y: item.y, port });
      expect(kit.metadata.isSubtype(item.form, group.type)).toBe(true);
      expect(item.style).toEqual(group.style);
      expect(item.floors).toBeGreaterThanOrEqual(group.floors?.[0] ?? 1);
      expect(item.floors).toBeLessThanOrEqual(group.floors?.[1] ?? 12);
      shapes.add([item.width, item.depth].join(":"));
      facings.add(item.turn);
      heights.set(port, item.y);
      const page = pageOf(item.at),
        mesh = buildFrontierBlock(field, page).geometry;
      const box = mesh?.owners.find((o) => o.id === item.id)?.bounds;
      if (!mesh || !box || !verifyFrontierStock(field, page, mesh))
        throw Error("Missing measured native premises");
      // Quantize at one metre: neither vertex jitter nor palette differences
      // prove a different building. Sort the horizontal extents so quarter
      // turns alone cannot produce another footprint.
      const dims = [box.max[0] - box.min[0], box.max[2] - box.min[2]].sort((a, b) => a - b);
      actual.add([...dims, box.max[1] - box.min[1]].map(Math.round).join(":"));
    }
  }
  expect(shapes.size).toBeGreaterThanOrEqual(3);
  expect(actual.size).toBeGreaterThanOrEqual(8);
  expect(facings.size).toBe(4);
  expect(new Set(heights.values()).size).toBe(2);
  for (const route of routes) {
    const port = field.ports.find((p) => p.id === route.port),
      zone = domains.find((g) => g.id === route.zone);
    if (!port || !zone || port.out[0] !== 0) throw Error("Lost vertical survey outlet");
    const stations = new Set<number>();
    let low = Infinity,
      high = -Infinity;
    for (let z = zone.min[1]; z < zone.end[1]; z++)
      for (let x = zone.min[0]; x < zone.end[0]; x++) {
        const t = field.sample(x, z);
        low = Math.min(low, t.y);
        high = Math.max(high, t.y);
        // Exclude all commissioned rungs and collectors; measure only the
        // inherited arterial, not the analytic guide behind its rasterization.
        if (
          t.road &&
          t.port === route.port &&
          !route.rows.includes(z) &&
          Math.abs(x - port.at[0]) <= port.swing
        )
          stations.add(x);
      }
    expect(high - low).toBeGreaterThan(1.5);
    expect(stations.size).toBeGreaterThanOrEqual(3);
    const head = route.rows[0],
      arm = route.columns[0];
    if (head === undefined || arm === undefined) throw Error("Missing collector");
    await inspectPage(field, [arm, head]);
  }
}, 45000);

// A loose and a tight cross-section share the same mixed land commission.
// A street chord is not a promise that turning the native stock will fit.
function mixedFront(tight: boolean): SiteSketch {
  return {
    ...sample,
    cellSize: tight ? 5.6 : 7.25,
    relief: 1.7,
    courses: [
      {
        id: "frontage",
        layer: "road",
        vertices: [
          [0, 8],
          [22, 8],
        ],
      },
    ],
    frontages: [
      {
        id: "stall",
        type: "built:Retail",
        min: [-49, -15],
        end: [-2, 34],
        count: [7, 9],
        floors: [1, 2],
      },
      {
        id: "homes",
        type: tight ? "built:MultiFamily" : "built:Dwelling",
        min: [-49, -15],
        end: [-2, 34],
        count: [12, 16],
        floors: tight ? [2, 3] : [1, 2],
      },
    ],
  };
}
it("reopens two different metric fronts and joins each measured door to the actual public lip", async () => {
  const { plots, field, plan, request, kit } = await read(await generate(mixedFront(false), 9582));
  const home = plots.find((p) => p.item.form === "built:Dwelling" && p.frontNormal);
  const shop = plots.find((p) => p.item.form === "built:Shop" && p.frontNormal);
  if (!home || !shop) throw Error("Lost oblique native stock");
  expect(home).toMatchObject({ frontNormal: [-2, 12], item: { width: 3, depth: 3 } });
  expect(shop).toMatchObject({ frontNormal: [-1, 16], item: { width: 5, depth: 5 } });
  expect(pageOf(shop.front)).not.toEqual(pageOf(shop.item.at));
  await inspectMetricFront(field, shop);
  await inspectMetricFront(field, home);
  const changed = (edit: typeof shop) => ({
    ...plan,
    districts: plots.map((p) => (p === shop ? edit : p)),
  });
  const lost = { zone: shop.zone, port: shop.port, front: shop.front, item: shop.item };
  const answer = { kind: "Witness", work: 1, plan };
  expect(siteReply(answer, request, kit, kit.metadata.lock).kind).toBe("Witness");
  for (const edit of [
    lost,
    { ...shop, frontNormal: [1, 16] as const },
    { ...shop, item: { ...shop.item, facing: 2 as const } },
  ]) {
    expect(checkDistricts(request, changed(edit), kit)).toBe(false);
    expect(planSiteFrontier(request, changed(edit), kit.stock, kit).kind).toBe("Unresolved");
  }
  const impossible = changed({ ...shop, frontNormal: [0, 0] });
  expect(() =>
    siteReply({ ...answer, plan: impossible }, request, kit, kit.metadata.lock),
  ).toThrow();
  expect(() => indexSignedPlots(impossible.districts, kit)).toThrow();
  const section = [
    regionalSitePack,
    blockStreetSitePack,
    urbanBlocksSitePack,
    parcelInfillSitePack,
    streetSectionSitePack,
  ];
  const base = [...section, streetRibbonSitePack, siteBuildings];
  await expect(installSiteProviders([...section, streetFrontSitePack])).rejects.toThrow();
  await expect(installSiteProviders([...base, { ...streetFrontSitePack }])).rejects.toThrow();
  const old = await installSiteProviders(base);
  expect(() => siteReply(answer, request, old, old.metadata.lock)).toThrow();
  expect(() => indexSignedPlots(plots, old)).toThrow();
  expect(checkDistricts(request, plan, old)).toBe(false);
}, 45000);

it("refuses a real metric chord when turning native shop vertices would cross the graded pad", async () => {
  const { plots, field, plan, request, kit } = await read(await generate(mixedFront(true), 671));
  const lot = plots.find((p) => p.front[0] === -44 && p.front[1] === 6);
  const port = field.ports.find((p) => p.id === lot?.port);
  if (!lot || !port || port.out[0] !== -1) throw Error("Missing constrained aperture");
  expect(lot.item.form).toBe("built:Shop");
  expect(lot.frontNormal).toBeUndefined();
  // Measure the two signed station edges at both ends of the surveyed chord.
  const mid = (x: number) => {
    const [a, b] = frontierLane(port, port.at[0] - x, plan.seed);
    for (let z = a; z <= b; z++)
      expect(field.sample(x, z)).toMatchObject({
        port: port.id,
        road: true,
        bridge: false,
        water: false,
        y: lot.item.y,
      });
    return (a + b) / 2;
  };
  const candidate: Cell = [2 * (mid(-48) - mid(-40)), 16];
  expect(candidate).toEqual([5, 16]);
  expect(await forcedOverrun(field, lot, candidate)).toBeGreaterThan(0.23);
  const forged = {
    ...plan,
    districts: plots.map((p) => (p === lot ? { ...p, frontNormal: candidate } : p)),
  };
  expect(checkDistricts(request, forged, kit)).toBe(false);
  expect(planSiteFrontier(request, forged, kit.stock, kit).kind).toBe("Unresolved");
}, 45000);

function collectors(axis: 0 | 1, lane: number): SiteSketch {
  return {
    ...sample,
    cellSize: 9,
    courses: [
      {
        id: "public",
        layer: "road",
        vertices:
          axis === 0
            ? [
                [0, 11],
                [22, 11],
              ]
            : [
                [11, 0],
                [11, 22],
              ],
      },
    ],
    frontages: (sample.frontages ?? []).map((z, i) => ({
      ...z,
      // The second service asks for collectors, not the first alphabetic group.
      ...(i === 1 && { collectorLane: lane }),
      min: axis === 0 ? z.min : [z.min[1], z.min[0]],
      end: axis === 0 ? z.end : [z.end[1], z.end[0]],
    })),
  };
}

it.each([
  [0, 3.25, 11902],
  [1, 3.05, 9582],
] as const)(
  "proves opposed collector lanes across signed axis %i and cold cook boundaries",
  async (axis, lane, seed) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const input = readSiteSketch(canonicalJson(collectors(axis, lane)), vocabulary);
    const data = await generate(input, seed);
    const { field, plan, request, kit, grid } = await read(data);
    expect(grid.collectorLane).toBe(lane);
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    expect(await inspectLanes(field, grid, axis, lane)).toBeGreaterThan(10);
    const { zone, port, rows, columns } = grid;
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      cell: [-1, -2],
      request,
      plan,
      catalog: kit.metadata.lock,
    };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(payload({ op: "plan", request, catalog: kit.metadata.lock }, kit).op).toBe("plan");
    const witness = { kind: "Witness", work: 1, plan };
    expect(siteReply(witness, request, kit, kit.metadata.lock).kind).toBe("Witness");
    for (const corrupt of [
      { zone, port, rows, columns },
      { ...grid, collectorLane: lane - 0.1 },
    ]) {
      const candidate = { ...plan, blockStreets: [corrupt] };
      expect(() => payload({ ...bind, plan: candidate }, kit)).toThrow();
      expect(checkDistricts(request, candidate, kit)).toBe(false);
      expect(planSiteFrontier(request, candidate, kit.stock, kit).kind).toBe("Unresolved");
      expect(() =>
        siteReply({ ...witness, plan: candidate }, request, kit, kit.metadata.lock),
      ).toThrow();
    }
    const ordinary = {
      ...request,
      frontages: (request.frontages ?? []).map((z) => {
        const original = { ...z };
        delete original.collectorLane;
        return original;
      }),
    };
    expect(checkDistricts(ordinary, plan, kit)).toBe(false);
    const base = [
      regionalSitePack,
      blockStreetSitePack,
      urbanBlocksSitePack,
      parcelInfillSitePack,
      streetSectionSitePack,
      streetRibbonSitePack,
    ];
    await expect(installSiteProviders([...base, streetLaneSitePack])).rejects.toThrow();
    await expect(
      installSiteProviders([...base, streetFrontSitePack, { ...streetLaneSitePack }]),
    ).rejects.toThrow();
    const old = await installSiteProviders([...base, streetFrontSitePack, siteBuildings]);
    expect(() => readSiteSketch(canonicalJson(input), sketchVocabulary(old))).toThrow();
    expect(() => payload({ ...bind, catalog: old.metadata.lock }, old)).toThrow();
    expect(() => siteReply(witness, request, old, old.metadata.lock)).toThrow();
    expect(checkDistricts(request, plan, old)).toBe(false);
  },
  45000,
);

it("refuses collector lane encroachment and conflicting mixed-use widths without publishing a district", async () => {
  const requested = collectors(0, 3.25);
  const vocabulary = sketchVocabulary(await bundledSite());
  for (const input of [
    { ...requested, cellSize: 8.7 },
    {
      ...requested,
      frontages: (requested.frontages ?? []).map((z, i) =>
        i === 0 ? { ...z, collectorLane: 3.05 } : z,
      ),
    },
  ]) {
    expect(() => readSiteSketch(canonicalJson(input), vocabulary)).toThrow();
    const { result, journal, before } = await generate(input);
    expect(result.kind).not.toBe("Committed");
    expect(journal.snapshot()).toEqual(before);
  }
}, 45000);

function junctions(axis: 0 | 1, through: number, cross: number) {
  const base = collectors(axis, through);
  return {
    ...base,
    frontages: (base.frontages ?? []).map((z, i) =>
      i === 0 ? { ...z, transverseLane: cross } : z,
    ),
  };
}

it.each([
  [0, 3.25, 2.95, 11902],
  [1, 3.05, 3.35, 9582],
] as const)(
  "clips independent two-way profiles at T and four-way motor junctions on axis %i",
  async (axis, through, cross, seed) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const input = readSiteSketch(canonicalJson(junctions(axis, through, cross)), vocabulary);
    const data = await generate(input, seed);
    const { field, plan, request, kit, grid } = await read(data);
    const original = await read(await generate(collectors(axis, through), seed));
    expect(grid).toEqual({ ...original.grid, transverseLane: cross });
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    const measures = await inspectJunctions(field, grid, axis, [through, cross], original.field);
    // A legal low-relief grid must not be replayed over mountains. Keep
    // the measured public mouth and compare raw, non-graded surroundings:
    // this control is not contingent on the search budget or stock count.
    const terrain = { ...plan };
    delete terrain.districts;
    delete terrain.blockStreets;
    const steep = { ...request, relief: 40 };
    const plain = { ...steep };
    delete plain.frontages;
    const boundary = planSiteFrontier(plain, terrain, kit.stock);
    if (boundary.kind !== "Planned") throw Error("Missing raw surveyed field");
    const port = boundary.ports.find((p) => p.id === grid.port);
    if (!port) throw Error("Lost the original road outlet");
    const offsets = grid.rows
      .slice(1, -1)
      .flatMap((r) =>
        grid.columns.map((c) =>
          Math.abs((axis === 0 ? boundary.sample(r, c) : boundary.sample(c, r)).y - port.y),
        ),
      );
    expect(Math.max(...offsets)).toBeGreaterThan(3);
    expect(checkDistricts(steep, plan, kit)).toBe(false);
    expect(planSiteFrontier(steep, plan, kit.stock, kit).kind).toBe("Unresolved");
    expect(measures.tees + measures.pluses).toBe((grid.rows.length - 2) * grid.columns.length);
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      cell: [-2, 2],
      request,
      plan,
      catalog: kit.metadata.lock,
    };
    const witness = { kind: "Witness", work: 1, plan };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(siteReply(witness, request, kit, kit.metadata.lock).kind).toBe("Witness");
    for (const corrupt of [original.grid, { ...grid, transverseLane: through }]) {
      const candidate = { ...plan, blockStreets: [corrupt] };
      expect(checkDistricts(request, candidate, kit)).toBe(false);
      expect(planSiteFrontier(request, candidate, kit.stock, kit).kind).toBe("Unresolved");
      expect(() => payload({ ...bind, plan: candidate }, kit)).toThrow();
      expect(() =>
        siteReply({ ...witness, plan: candidate }, request, kit, kit.metadata.lock),
      ).toThrow();
    }
    expect(checkDistricts(original.request, plan, kit)).toBe(false);
    const prior = [
      regionalSitePack,
      blockStreetSitePack,
      urbanBlocksSitePack,
      parcelInfillSitePack,
      streetSectionSitePack,
      streetRibbonSitePack,
      streetFrontSitePack,
    ];
    await expect(installSiteProviders([...prior, streetJunctionSitePack])).rejects.toThrow();
    await expect(
      installSiteProviders([...prior, streetLaneSitePack, { ...streetJunctionSitePack }]),
    ).rejects.toThrow();
    const old = await installSiteProviders([...prior, streetLaneSitePack, siteBuildings]);
    expect(() => readSiteSketch(canonicalJson(input), sketchVocabulary(old))).toThrow();
    expect(() => payload({ ...bind, catalog: old.metadata.lock }, old)).toThrow();
    expect(() => siteReply(witness, request, old, old.metadata.lock)).toThrow();
    expect(checkDistricts(request, plan, old)).toBe(false);
  },
  45000,
);

it("refuses infeasible motor junction widths without a partial road or building commit", async () => {
  const vocabulary = sketchVocabulary(await bundledSite());
  const pair = junctions(1, 2.85, 3.55);
  for (const input of [
    // The longitudinal profile by itself fits 8.6 m. The wider transverse
    // lacks the remaining sidewalk clearance, so removing it is not a fix.
    { ...pair, cellSize: 8.6 },
    { ...pair, frontages: pair.frontages.slice(0, 1) },
    {
      ...pair,
      frontages: pair.frontages.map((z, i) => (i === 1 ? { ...z, transverseLane: 3.25 } : z)),
    },
  ]) {
    expect(() => readSiteSketch(canonicalJson(input), vocabulary)).toThrow();
    const { journal, before, result } = await generate(input, 12747);
    expect(result.kind).not.toBe("Committed");
    expect(journal.snapshot()).toEqual(before);
  }
}, 45000);

// With a separate grading collar and a foundation contained by one owner,
// only pages X -3..-1 and Z 0..2 can hold any eligible pivot. The original
// one-owner limit therefore admits at most nine premises regardless of roads.
function subdivisions(cellSize: number, houses: number, blocks: number): SiteSketch {
  const box = { min: [-26, -2], end: [-2, 26] } as const;
  return {
    ...sample,
    cellSize,
    frontages: [
      ...(houses
        ? [
            {
              ...box,
              id: "homes",
              type: "built:Dwelling",
              floors: [1, 2] as const,
              count: [houses, houses] as const,
              ...(cellSize >= 9 && { collectorLane: 3.1, transverseLane: 3 }),
            },
          ]
        : []),
      {
        ...box,
        id: "residents",
        type: "built:MultiFamily",
        floors: [2, 3],
        count: [blocks, blocks],
        subdivide: true,
      },
    ],
  };
}

it.each([
  [6, 3, 9],
  [9, 7, 5],
] as const)(
  "subdivision keeps real grading, doors and cold native page limits at %i m",
  async (pitch, houses, blocks) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const input = readSiteSketch(canonicalJson(subdivisions(pitch, houses, blocks)), vocabulary);
    const data = await generate(input);
    const { field, grid, request, kit, plan, plots } = await read(data);
    expect(issuedDensePages(field)).toBe(true);
    expect(issuedDensePages({ ...field })).toBe(false);
    expect(grid.subdivide).toBe(true);
    expect(grid.zone).toBe("homes");
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    expect(plots.filter((p) => p.item.form === "built:Dwelling")).toHaveLength(houses);
    expect(plots.filter((p) => p.item.form === "built:Apartments")).toHaveLength(blocks);
    const stats = await inspectPairs(field, slabAreas);
    expect(stats.pages).toBeGreaterThan(12);
    expect(stats.shared).toBeGreaterThanOrEqual(3);
    expect(stats.owners).toBe(12);
    const sites = 24 * 28;
    if (pitch === 6) {
      expect(stats.foundations / sites).toBeGreaterThan(0.24);
      expect(stats.collar / sites).toBeGreaterThan(0.58);
      expect(stats.plates / (pitch * pitch * sites)).toBeGreaterThan(0.085);
      expect(stats.spans).toEqual(["3:3", "5:3"]);
      return;
    }
    expect(stats.mixed).toBeGreaterThan(0);
    expect(stats.motorFronts).toBeGreaterThan(0);
    expect(Number.isFinite(stats.setback)).toBe(true);
    expect(stats.setback).toBeGreaterThan(1.5);
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      cell: [-2, 2],
      request,
      plan,
      catalog: kit.metadata.lock,
    };
    const witness = { kind: "Witness", work: 1, plan };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(siteReply(witness, request, kit, kit.metadata.lock).kind).toBe("Witness");
    const single = { ...grid };
    delete single.subdivide;
    const missing = { ...plan, blockStreets: [single] };
    expect(() => payload({ ...bind, plan: missing }, kit)).toThrow();
    expect(() =>
      siteReply({ ...witness, plan: missing }, request, kit, kit.metadata.lock),
    ).toThrow();
    expect(checkDistricts(request, missing, kit)).toBe(false);
    // Shift the second address one station along a real straight street. It
    // still owns a valid frontage and disjoint foundation, but now also tries
    // to own its neighbour's dry shoulder. No alias or malformation is needed.
    const move = plots.find(
      ({ item, front }) =>
        item.turn % 2 === 1 &&
        plots.some(
          (q) =>
            q.item.turn === item.turn &&
            q.front[0] === front[0] &&
            q.front[1] === front[1] - 5 &&
            pageOf(q.item.at).join(":") === pageOf(item.at).join(":"),
        ),
    );
    if (!move) throw Error("Missing same-page parallel doors");
    const front: Cell = [move.front[0], move.front[1] - 1];
    const at: Cell = [move.item.at[0], move.item.at[1] - 1];
    expect(field.sample(...front)).toMatchObject({ road: true, port: move.port, y: move.item.y });
    const moved = {
      ...move,
      front,
      item: { ...move.item, at, id: plotId(move.zone, front, move.item.turn) },
    };
    const overlap = { ...plan, districts: plots.map((p) => (p === move ? moved : p)) };
    expect(planSiteFrontier(request, overlap, kit.stock, kit).kind).toBe("Unresolved");
    expect(checkDistricts(request, overlap, kit)).toBe(false);
    const base = [
      regionalSitePack,
      blockStreetSitePack,
      urbanBlocksSitePack,
      parcelInfillSitePack,
      streetSectionSitePack,
      streetRibbonSitePack,
      streetFrontSitePack,
      streetLaneSitePack,
    ];
    await expect(installSiteProviders([...base, urbanPairSitePack])).rejects.toThrow();
    await expect(
      installSiteProviders([...base, streetJunctionSitePack, { ...urbanPairSitePack }]),
    ).rejects.toThrow();
    const prior = await installSiteProviders([...base, streetJunctionSitePack, siteBuildings]);
    expect(() => readSiteSketch(canonicalJson(input), sketchVocabulary(prior))).toThrow();
    expect(() => payload({ ...bind, catalog: prior.metadata.lock }, prior)).toThrow();
    expect(checkDistricts(request, plan, prior)).toBe(false);
    // Neither the new catalog alone nor the road graph conveys land rights.
    const ordinary = {
      ...request,
      frontages:
        request.frontages?.map((z) => {
          const copy = { ...z };
          delete copy.subdivide;
          return copy;
        }) ?? [],
    };
    expect(checkDistricts(ordinary, plan, kit)).toBe(false);
    expect(checkDistricts(ordinary, missing, kit)).toBe(false);
  },
  45000,
);

it("subdivision keeps 5×5 foundations exclusive and cannot halve them to satisfy a count", async () => {
  const { plots } = await read(await generate(subdivisions(5.5, 0, 5)));
  expect(plots).toHaveLength(5);
  expect(plots.every(({ item }) => item.width === 5 && item.depth === 5)).toBe(true);
  expect(new Set(plots.map((p) => pageOf(p.item.at).join(":"))).size).toBe(5);
  const { result, before, journal } = await generate(subdivisions(5.5, 0, 10));
  expect(result.kind).not.toBe("Committed");
  expect(journal.snapshot()).toEqual(before);
}, 45000);

// One concern, not a new service: the second use supplies a land boundary,
// both must obey it. Its two sloping sides and a deep exclusion notch cut
// through potential lots; reversing axes reverses the polygon's winding.
const rimPoints: readonly Cell[] = [
  [-70, -4],
  [-52, -28],
  [-33, -28],
  [-33, -9],
  [-19, -9],
  [-19, -24],
  [-2, -24],
  [-2, 40],
  [-35, 40],
  [-70, 25],
];
const rimChart =
  (rotate: boolean) =>
  ([x, z]: Cell): Cell =>
    rotate ? [z, x] : [x, z];

function outlined(rotate: boolean, shape: readonly Cell[] = rimPoints): SiteSketch {
  const chart = rimChart(rotate);
  const box = { min: chart([-70, -28]), end: chart([-2, 40]) };
  return {
    ...sample,
    rivers: 1,
    items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
    courses: [
      { id: "public", layer: "road", vertices: [chart([0, 11]), chart([22, 11])] },
      { id: "water", layer: "water", vertices: [chart([0, 19]), chart([22, 19])] },
    ],
    frontages: [
      { ...box, id: "residents", type: "built:MultiFamily", floors: [3, 8], count: [14, 17] },
      { ...box, id: "work", type: "built:Shop", count: [7, 9], outline: shape.map(chart) },
    ],
  };
}

// Independent half-plane oracle for this test's original drawing. A centre
// inside the triangle is NOT permission to build across its sloping boundary.
const wholeRimCell = ([i, c]: Cell): boolean =>
  i >= -70 &&
  i < -2 &&
  c >= (i < -33 ? -28 : i < -19 ? -9 : -24) &&
  3 * (c + 4) >= -4 * (i + 70) &&
  c < 40 &&
  7 * (c + 1 - 25) <= 3 * (i + 70);

it.each([
  [false, 11902],
  [true, 296361],
] as const)(
  "outlined district follows the dry bank and retains real cross-page landings, rotated: %s",
  async (rotate, seed) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const input = readSiteSketch(canonicalJson(outlined(rotate)), vocabulary);
    const data = await generate(input, seed);
    const { field, grid, request, kit, plan, plots } = await read(data);
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([2, 6]);
    expect(plots.filter((p) => p.zone === "work").length).toBeGreaterThanOrEqual(7);
    expect(plots.filter((p) => p.zone === "residents").length).toBeGreaterThanOrEqual(14);
    expect(grid.zone).toBe("residents");
    expect(grid.spans).toHaveLength(grid.columns.length);
    expect(new Set(grid.spans?.map(([a, b]) => b - a)).size).toBeGreaterThan(1);
    const local = { ...request },
      prior = { ...plan };
    delete local.frontages;
    delete prior.districts;
    delete prior.blockStreets;
    const before = planSiteFrontier(local, prior, kit.stock);
    if (before.kind !== "Planned") throw Error("Missing source before recorded urban paving");
    const chart = rimChart(rotate);
    const path = new Set<string>();
    let river = 0,
      added = 0;
    for (let i = -70; i < 0; i++)
      for (let c = -28; c < 40; c++) {
        const pos = chart([i, c]);
        const raw = before.sample(...pos),
          t = field.sample(...pos);
        if (raw.water || !wholeRimCell([i, c])) {
          if (raw.water) river++;
          if (canonicalJson(t) !== canonicalJson(raw))
            throw Error("Unlawful grading at " + pos.join(":"));
        }
        if (!t.road || t.water || t.port !== grid.port) continue;
        path.add([i, c].join(":"));
        if (raw.road) continue;
        added++;
        for (let a = i - 1; a <= i + 1; a++)
          for (let b = c - 1; b <= c + 1; b++) {
            if (!wholeRimCell([a, b]) || before.sample(...chart([a, b])).water)
              throw Error("Paved past bank at " + [a, b].join(":"));
          }
      }
    expect(added).toBeGreaterThan(100);
    if (rotate) {
      expect(river).toBeGreaterThanOrEqual(68);
      expect(grid.columns.every((c) => c > 11)).toBe(true);
    }
    const reached = new Set<string>(),
      queue: Cell[] = [[-1, 11]];
    for (const [i, c] of queue) {
      const id = [i, c].join(":");
      if (reached.has(id) || !path.has(id)) continue;
      reached.add(id);
      queue.push([i - 1, c], [i + 1, c], [i, c - 1], [i, c + 1]);
    }
    expect(reached.size).toBe(path.size);
    for (const { item, front } of plots) {
      expect(reached.has(chart(front).join(":"))).toBe(true);
      expect(visitPad(item, (x, z) => wholeRimCell(chart([x, z])))).toBe(true);
    }
    const stats = await inspectPairs(field, slabAreas);
    const gross = 68 * 68 - ((18 * 24) / 2 + 14 * 19 + 17 * 4 + (35 * 15) / 2);
    expect(stats.foundations / gross).toBeGreaterThan(0.11);
    expect(stats.owners).toBe(plots.length);
    expect(stats.spans.length).toBeGreaterThan(1);
    expect(stats.plates / (gross * plan.cellSize ** 2)).toBeGreaterThan(0.035);
    expect(stats.collar / gross).toBeGreaterThan(0.25);
    const head = grid.rows[0],
      tail = grid.rows.at(-1);
    if (head === undefined || tail === undefined) throw Error("Missing real rungs");
    const widened = {
      ...plan,
      blockStreets: [{ ...grid, spans: grid.columns.map((): Cell => [head, tail]) }],
    };
    expect(checkDistricts(request, widened, kit)).toBe(false);
    expect(planSiteFrontier(request, widened, kit.stock, kit).kind).toBe("Unresolved");
    const unsealed = { ...grid };
    delete unsealed.spans;
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      request,
      plan,
      cell: [-2, 2],
      catalog: kit.metadata.lock,
    };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(() => payload({ ...bind, plan: { ...plan, blockStreets: [unsealed] } }, kit)).toThrow();
    expect(() => payload(bind, { ...kit })).toThrow();
  },
  45000,
);

it("outlined districts require a single simple, connected and authorized boundary", async () => {
  const base = [
    regionalSitePack,
    blockStreetSitePack,
    urbanBlocksSitePack,
    parcelInfillSitePack,
    streetSectionSitePack,
    streetRibbonSitePack,
    streetFrontSitePack,
    streetLaneSitePack,
    streetJunctionSitePack,
  ];
  await expect(installSiteProviders([...base, urbanRimSitePack])).rejects.toThrow();
  await expect(
    installSiteProviders([...base, urbanPairSitePack, { ...urbanRimSitePack }]),
  ).rejects.toThrow();
  const previous = await installSiteProviders([...base, urbanPairSitePack, siteBuildings]);
  expect(() =>
    readSiteSketch(canonicalJson(outlined(false)), sketchVocabulary(previous)),
  ).toThrow();
  const vocabulary = sketchVocabulary(await bundledSite());
  expect(() =>
    readSiteSketch(
      canonicalJson(
        outlined(false, [
          [-65, -7],
          [-2, 18],
          [-34, -6],
          [-43, 20],
        ]),
      ),
      vocabulary,
    ),
  ).toThrow();
  const sketch = outlined(false);
  const attach = (outline: readonly Cell[]) => ({
    ...sketch,
    frontages: sketch.frontages?.map((z) => (z.id === "residents" ? { ...z, outline } : z)),
  });
  const reverse = [...rimPoints].reverse();
  const rotated = [...reverse.slice(2), ...reverse.slice(0, 2)];
  expect(readSiteSketch(canonicalJson(attach(rotated)), vocabulary).frontages).toHaveLength(2);
  const conflict = attach([
    [-70, -28],
    [-2, -28],
    [-2, 40],
    [-70, 40],
  ]);
  expect(() => readSiteSketch(canonicalJson(conflict), vocabulary)).toThrow();
  const disagreement = await generate({ ...sketch, frontages: conflict.frontages ?? [] });
  expect(disagreement.result.kind).not.toBe("Committed");
  expect(disagreement.journal.snapshot()).toEqual(disagreement.before);
  const isolated = outlined(false, [
    [-66, -25],
    [-3, -25],
    [-3, -10],
    [-66, -10],
  ]);
  const { result, before, journal } = await generate(isolated);
  expect(result.kind).not.toBe("Committed");
  expect(journal.snapshot()).toEqual(before);
}, 45000);

function promenadeSketch(rotate: boolean, path?: readonly [Cell, Cell]): SiteSketch {
  const xy = rimChart(rotate);
  const box = { min: xy([-74, -34]), end: xy([-3, 47]) };
  const promenade =
    path ??
    (rotate
      ? [
          [32, -65],
          [24, -13],
        ]
      : [
          [-65, -18],
          [-13, -12],
        ]);
  return {
    ...sample,
    cellSize: 7.5,
    courses: [{ id: "road", layer: "road", vertices: [xy([0, 11]), xy([22, 11])] }],
    items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
    frontages: [
      { ...box, id: "homes", type: "built:Dwelling", floors: [1, 2], count: [2, 6], promenade },
      { ...box, id: "residents", type: "built:MultiFamily", floors: [3, 7], count: [1, 4] },
    ],
  };
}

it.each([
  [false, 11902],
  [true, 238],
] as const)(
  "sweeps a non-cardinal promenade and its native building fronts across signed pages, rotated: %s",
  async (rotate, seed) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const input = readSiteSketch(canonicalJson(promenadeSketch(rotate)), vocabulary);
    const data = await generate(input, seed);
    const { field, plan, request, grid, plots, kit } = await read(data);
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([2, 6]);
    expect(grid.promenade).toEqual(input.frontages?.[0]?.promenade);
    expect(plots.length).toBeGreaterThanOrEqual(7);
    expect(new Set(plots.map((p) => p.item.form))).toEqual(
      new Set(["built:Apartments", "built:Dwelling"]),
    );
    const axis = rotate ? 1 : 0,
      cross = rotate ? 0 : 1;
    const { slope, pages } = await inspectPromenade(field, grid, axis);
    expect(pages).toBeGreaterThan(6);
    expect(slope).toBe(rotate ? -1 / 6 : 1 / 8);
    const signs = new Set<number>();
    for (const lot of plots) {
      const n = lot.frontNormal;
      if (!n) throw Error("Cardinal fallback is not a promenade frontage");
      expect(n[axis] + slope * n[cross]).toBeCloseTo(0, 10);
      expect(Math.sign(lot.front[cross] - lot.item.at[cross])).toBe(Math.sign(n[cross]));
      signs.add(Math.sign(n[cross]));
      await inspectMetricFront(field, lot);
    }
    expect(signs.size).toBe(2);
    const crossed = plots.map((p, i) =>
      i === 0 ? { ...p, frontNormal: rimChart(rotate)([-1, 16]) } : p,
    );
    expect(checkDistricts(request, { ...plan, districts: crossed }, kit)).toBe(false);
    const removed = { ...grid };
    delete removed.promenade;
    const torn = { ...plan, blockStreets: [removed] };
    expect(checkDistricts(request, torn, kit)).toBe(false);
    expect(planSiteFrontier(request, torn, kit.stock, kit).kind).toBe("Unresolved");
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      request,
      plan,
      cell: pageOf(plots[0]?.front ?? [0, 0]),
      catalog: kit.metadata.lock,
    };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(() => payload({ ...bind, plan: torn }, kit)).toThrow();
    expect(() => payload(bind, { ...kit })).toThrow();
  },
  45000,
);

it("a promenade cannot exceed its scope, borrow old grants, or drop a contradictory service", async () => {
  const base = [
    regionalSitePack,
    blockStreetSitePack,
    urbanBlocksSitePack,
    parcelInfillSitePack,
    streetSectionSitePack,
    streetRibbonSitePack,
    streetFrontSitePack,
    streetLaneSitePack,
    streetJunctionSitePack,
    urbanPairSitePack,
    siteBuildings,
  ];
  const prior = await installSiteProviders([...base, urbanRimSitePack]);
  await expect(
    installSiteProviders([...base, urbanRimSitePack, urbanAxisSitePack]),
  ).rejects.toThrow();
  await expect(installSiteProviders([...base, { ...urbanAxisSitePack }])).rejects.toThrow();
  const spec = promenadeSketch(false),
    vocabulary = sketchVocabulary(await bundledSite());
  expect(() => readSiteSketch(canonicalJson(spec), sketchVocabulary(prior))).toThrow();
  const attach = (extra: Partial<NonNullable<SiteSketch["frontages"]>[number]>): SiteSketch => ({
    ...spec,
    frontages: (spec.frontages ?? []).map((z) => (z.id === "residents" ? { ...z, ...extra } : z)),
  });
  const reversed = attach({
    promenade: [
      [-13, -12],
      [-65, -18],
    ],
  });
  expect(readSiteSketch(canonicalJson(reversed), vocabulary).frontages).toHaveLength(2);
  for (const invalid of [
    attach({ subdivide: true }),
    attach({ collectorLane: 2.5 }),
    attach({
      promenade: [
        [-65, -16],
        [-13, -10],
      ],
    }),
    promenadeSketch(false, [
      [-65, -18],
      [-10, -11],
    ]),
    promenadeSketch(false, [
      [-66, -23],
      [-17, 24],
    ]),
    promenadeSketch(false, [
      [-73, -33],
      [-21, -39],
    ]),
  ])
    expect(() => readSiteSketch(canonicalJson(invalid), vocabulary)).toThrow();
  for (const request of [
    attach({ subdivide: true }),
    attach({
      promenade: [
        [-65, -16],
        [-13, -10],
      ],
    }),
    // The old public artery must not be cut by an unlicensed diagonal.
    promenadeSketch(false, [
      [-69, -1],
      [-5, 14],
    ]),
    // A valid line cropped out by another member's land grant.
    attach({
      outline: [
        [-70, -9],
        [-4, -9],
        [-4, 41],
        [-70, 41],
      ],
    }),
  ]) {
    const { result, journal, before } = await generate(request);
    expect(result.kind).not.toBe("Committed");
    expect(journal.snapshot()).toEqual(before);
  }
}, 45000);

function measuredLine(rotate: boolean, width = 1.18, compact = false): SiteSketch {
  const input = promenadeSketch(
    rotate,
    compact
      ? [
          [-50, -19],
          [-10, -13],
        ]
      : undefined,
  );
  const [house, resident] = input.frontages ?? [];
  if (!house || !resident) throw Error("Lost signed services");
  const a = compact ? 4 : rotate ? 5 : 6,
    b = 4;
  const xy = rimChart(rotate);
  const bounds = { min: xy([-70, -31]), end: xy([-4, 45]) };
  return {
    ...input,
    cellSize: 7.5,
    frontages: [
      { ...house, ...bounds, count: [a, a] },
      { ...resident, ...bounds, count: [b, b], walkWidth: width, subdivide: true },
    ],
  };
}

it.each([
  [false, 11902, 1.18, false],
  [true, 238, 1.12, false],
  [false, 1627, 1.18, true],
] as const)(
  "measured sidewalk has real inset wings and independently cooked doors rotated %s, seed %i",
  async (rotate, seed, width, compact) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const spec = measuredLine(rotate, width, compact);
    const input = readSiteSketch(canonicalJson(spec), vocabulary);
    const data = await generate(input, seed);
    const { field, plan, request, grid, plots, kit } = await read(data);
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    expect(grid.walkWidth).toBe(width);
    expect(grid.subdivide).toBe(true);
    expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([2, 6]);
    const axis = rotate ? 1 : 0,
      cross = rotate ? 0 : 1;
    const { slope, pages, paved } = await inspectPromenade(field, grid, axis);
    expect(pages).toBeGreaterThan(4);
    const [first, last] = grid.promenade ?? [];
    if (!first || !last) throw Error("Missing measured alignment");
    const pitch = field.plan.cellSize,
      span = (last[axis] - first[axis] - 4) * pitch * Math.hypot(1, slope);
    const actual = await inspectPairs(field, slabAreas);
    expect(actual.owners).toBe(plots.length);
    expect(new Set(plots.map((p) => p.item.form)).size).toBe(2);
    const offsets: number[] = [];
    for (const lot of plots) {
      const { door } = await inspectMetricFront(field, lot);
      const { at } = lot.item;
      const station = first[cross] + (at[axis] - first[axis] - 2) * slope;
      const distance = (Math.abs(station - at[cross]) * pitch) / Math.hypot(1, slope) - door;
      offsets.push(distance);
      expect(distance).toBeGreaterThan(0.247 * pitch + 0.12 + width);
    }
    expect(actual.shared).toBeGreaterThanOrEqual(compact ? 2 : 1);
    expect(actual.plates).toBeGreaterThan(1300);
    expect(paved).toBeGreaterThan(span * (pitch * 0.494 + 0.24 + 2 * width));
    // The signed shift is along the landing, not the road normal. Compare
    // like for like against the old centres projected into the measured line.
    const advances = plots.map((p) => (p.advanceMm ?? 0) / 1000 / Math.hypot(1, slope));
    const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    expect(mean(advances)).toBeGreaterThan(1.2);
    expect(mean(offsets)).toBeLessThan(12.5);
    expect(Math.max(...advances)).toBeLessThanOrEqual(6);
    const moved = {
      ...plan,
      districts: plots.map((p, i) => (i === 0 ? { ...p, advanceMm: (p.advanceMm ?? 0) + 1 } : p)),
    };
    expect(checkDistricts(request, moved, kit)).toBe(false);
    expect(planSiteFrontier(request, moved, kit.stock, kit).kind).toBe("Unresolved");
    const narrower = { ...plan, blockStreets: [{ ...grid, walkWidth: width - 0.1 }] };
    expect(checkDistricts(request, narrower, kit)).toBe(false);
    expect(planSiteFrontier(request, narrower, kit.stock, kit).kind).toBe("Unresolved");
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      request,
      plan,
      cell: pageOf(plots[0]?.front ?? [0, 0]),
      catalog: kit.metadata.lock,
    };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(() => payload({ ...bind, plan: narrower }, kit)).toThrow();
  },
  45000,
);

it("measured sidewalk must fit, have a grant and stay pinned to the exact current reader", async () => {
  const base = [
    regionalSitePack,
    blockStreetSitePack,
    urbanBlocksSitePack,
    parcelInfillSitePack,
    streetSectionSitePack,
    streetRibbonSitePack,
    streetFrontSitePack,
    streetLaneSitePack,
    streetJunctionSitePack,
    urbanPairSitePack,
    siteBuildings,
  ];
  const prior = await installSiteProviders([...base, urbanAxisSitePack]);
  await expect(
    installSiteProviders([...base, urbanAxisSitePack, urbanWalkSitePack]),
  ).rejects.toThrow();
  await expect(installSiteProviders([...base, { ...urbanWalkSitePack }])).rejects.toThrow();
  const spec = measuredLine(false),
    vocabulary = sketchVocabulary(await bundledSite());
  expect(() => readSiteSketch(canonicalJson(spec), sketchVocabulary(prior))).toThrow();
  const amend = (edit: Partial<NonNullable<SiteSketch["frontages"]>[number]>): SiteSketch => ({
    ...spec,
    frontages: (spec.frontages ?? []).map((z) => (z.id === "homes" ? { ...z, ...edit } : z)),
  });
  const outside = {
    ...sample,
    frontages: (sample.frontages ?? []).map((z) => ({ ...z, walkWidth: 1.16 })),
  };
  for (const bad of [
    outside,
    amend({ walkWidth: 1.19 }),
    measuredLine(false, 0.88),
    measuredLine(false, 1.95),
  ]) {
    expect(() => readSiteSketch(canonicalJson(bad), vocabulary)).toThrow();
    const { result, journal, before } = await generate(bad);
    expect(result.kind).not.toBe("Committed");
    expect(journal.snapshot()).toEqual(before);
  }
}, 45000);

// Neither steering direction nor a combined-use service is a builder id.
function gradeDistrict(rotated: boolean): SiteSketch {
  const xy = rimChart(rotated),
    base = subdivisions(rotated ? 6.7 : 6, 6, rotated ? 6 : 7);
  return {
    ...base,
    style: { ...sample.style, period: rotated ? 0.66 : 0.8 },
    courses: [{ id: "road", layer: "road", vertices: [xy([0, 11]), xy([22, 11])] }],
    frontages: (base.frontages ?? []).map((z) => ({
      ...z,
      min: xy(z.min),
      end: xy(z.end),
      subdivide: true,
      sharedGrade: true,
    })),
  };
}

function gradeAxis(): SiteSketch {
  const base = measuredLine(true);
  const [homes, residents] = base.frontages ?? [];
  if (!homes || !residents) throw Error("Missing two civic roles");
  const third = { ...homes };
  delete third.promenade;
  return {
    ...base,
    style: { ...sample.style, period: 0.61 },
    frontages: [
      { ...homes, subdivide: true, sharedGrade: true, floors: [1, 1], count: [4, 4] },
      { ...residents, sharedGrade: true, walkWidth: 1.18 },
      {
        ...third,
        id: "liveWork",
        subdivide: true,
        sharedGrade: true,
        floors: [2, 2],
        count: [2, 2],
        style: { period: 0.86, hue: 52, richness: 0.68 },
      },
    ],
  };
}

it.each([
  [123, gradeDistrict(false)],
  [157, gradeDistrict(true)],
  [447, gradeAxis()],
] as const)(
  "shared side grade remains dry and measurable after cold restore, seed %i",
  async (seed, spec) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const input = readSiteSketch(canonicalJson(spec), vocabulary);
    const data = await generate(input, seed);
    const { field, plan, plots, request, grid, kit } = await read(data);
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    expect(grid.subdivide).toBe(true);
    const evidence = inspectGrade(field);
    const actual = await inspectPairs(field, slabAreas, evidence.rights);
    const mixed = evidence.links.find(({ a, b }) => a.zone !== b.zone);
    const across = mixed ?? evidence.links[0];
    if (!across || (seed !== 123 && !mixed)) throw Error("No independently consenting services");
    expect(actual.owners).toBe(plots.length);
    expect(actual.shared).toBeGreaterThan(1);
    expect(evidence.links.length).toBeGreaterThanOrEqual(2);
    expect(evidence.minCentres).toBeCloseTo(4 * plan.cellSize);
    const claimed = plots.reduce((sum, p) => sum + (p.item.width + 2) * (p.item.depth + 2), 0);
    expect(claimed - actual.collar).toBe(evidence.rights.size);
    if (grid.promenade) {
      await inspectPromenade(field, grid, 1);
      for (const p of plots) await inspectMetricFront(field, p);
      expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([2, 6]);
    } else {
      if (mixed) expect(mixed.a.item.form).not.toBe(mixed.b.item.form);
      // Keep the same street and a valid landing. Sliding one full step
      // toward the adjacent owner invades a second reserved column; the
      // new grant must not admit that even with both permissions intact.
      const { a, b, axis } = across;
      const delta = Math.sign(b.item.at[axis] - a.item.at[axis]);
      const slide = ([x, z]: Cell): Cell => (axis === 0 ? [x + delta, z] : [x, z + delta]);
      const front = slide(a.front);
      expect(field.sample(...front)).toMatchObject({ road: true, port: a.port, y: a.item.y });
      const moved = {
        ...a,
        front,
        item: { ...a.item, at: slide(a.item.at), id: plotId(a.zone, front, a.item.turn) },
      };
      const torn = { ...plan, districts: plots.map((p) => (p.item.id === a.item.id ? moved : p)) };
      expect(planSiteFrontier(request, torn, kit.stock, kit).kind).toBe("Unresolved");
    }
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      request,
      plan,
      cell: pageOf(across.a.item.at),
      catalog: kit.metadata.lock,
    };
    expect(payload(bind, kit).op).toBe("frontier");
    // A second consenting group does not confer rights on its neighbour,
    // even when both use identical volume bounds and the same public street.
    for (const zone of new Set([across.a.zone, across.b.zone])) {
      const withdrawn = {
        ...request,
        frontages: (request.frontages ?? []).map((f) => {
          const copy = { ...f };
          if (f.id === zone) delete copy.sharedGrade;
          return copy;
        }),
      };
      expect(checkDistricts(withdrawn, plan, kit)).toBe(false);
      expect(planSiteFrontier(withdrawn, plan, kit.stock, kit).kind).toBe("Unresolved");
    }
    const a = across.a;
    for (const item of [
      { ...a.item, y: a.item.y + 0.001 },
      { ...a.item, turn: ((a.item.turn + 2) % 4) as 0 | 1 | 2 | 3 },
    ]) {
      const torn = {
        ...plan,
        districts: plots.map((p) => (p.item.id === a.item.id ? { ...p, item } : p)),
      };
      expect(planSiteFrontier(request, torn, kit.stock, kit).kind).toBe("Unresolved");
    }
  },
  45000,
);

it("shared side grade requires both linked implementation and explicit role consent", async () => {
  const base = [
    regionalSitePack,
    blockStreetSitePack,
    urbanBlocksSitePack,
    parcelInfillSitePack,
    streetSectionSitePack,
    streetRibbonSitePack,
    streetFrontSitePack,
    streetLaneSitePack,
    streetJunctionSitePack,
    siteBuildings,
  ];
  const prior = await installSiteProviders([...base, urbanPairSitePack]);
  for (const providers of [
    [...base, urbanPairSitePack, urbanGradeSitePack],
    [...base, { ...urbanGradeSitePack }],
  ])
    await expect(installSiteProviders(providers)).rejects.toThrow();
  const sample = gradeDistrict(false);
  expect(() => readSiteSketch(canonicalJson(sample), sketchVocabulary(prior))).toThrow();
  const grant = await bundledSite();
  const without = {
    ...sample,
    frontages: (sample.frontages ?? []).map((z) => {
      const p = { ...z };
      delete p.subdivide;
      return p;
    }),
  };
  expect(() => readSiteSketch(canonicalJson(without), sketchVocabulary(grant))).toThrow();
  // With the same exact count and the same finite search, exclusive margins
  // could not supply this street. Refuse rather than quietly relax any consent.
  const exclusive = {
    ...sample,
    frontages: (sample.frontages ?? []).map((z) => {
      const p = { ...z };
      delete p.sharedGrade;
      return p;
    }),
  };
  const { result, journal, before } = await generate(exclusive, 123);
  expect(result.kind).not.toBe("Committed");
  expect(journal.snapshot()).toEqual(before);
}, 45000);

// This recess leaves the public street and its protected halo intact,
// but withholds a seven-station strip from the buildable negative side.
const gapPark: readonly Cell[] = [
  [-70, -31],
  [-51, -31],
  [-51, -18],
  [-44, -18],
  [-44, -31],
  [-4, -31],
  [-4, 45],
  [-70, 45],
];
function recessedLine(): SiteSketch {
  const base = measuredLine(false);
  return {
    ...base,
    frontages: (base.frontages ?? []).map((z, i) =>
      i === 0
        ? { ...z, outline: gapPark, count: [4, 4] as const }
        : { ...z, count: [3, 3] as const },
    ),
  };
}
function continuityVariant(input: SiteSketch, group: number): SiteSketch {
  return {
    ...input,
    frontages: (input.frontages ?? []).map((z, i) =>
      i === group ? { ...z, continuity: true as const } : z,
    ),
  };
}
it.each([
  [447, gradeAxis(), 1, undefined],
  [215, recessedLine(), 0, [-51, -44]],
] as const)(
  "frontage continuity measures both sides of the same cold street, seed %i",
  async (seed, source, axis, notch) => {
    const vocabulary = sketchVocabulary(await bundledSite());
    const input = readSiteSketch(canonicalJson(continuityVariant(source, 0)), vocabulary);
    const cold = await read(await generate(source, seed));
    const data = await generate(input, seed);
    const { field, grid, plots, request, plan, kit } = await read(data);
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    expect(grid).toEqual(cold.grid);
    expect(plan.placed).toEqual(cold.plan.placed);
    expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([2, 6]);
    expect(plots.length).toBe(cold.plots.length);
    for (const z of source.frontages ?? [])
      expect(plots.filter((p) => p.zone === z.id)).toHaveLength(z.count[0]);
    const before = inspectContinuity(cold.field, axis, slabAreas, notch);
    const after = inspectContinuity(field, axis, slabAreas, notch);
    expect(after.worst).toBeLessThan(before.worst);
    for (const side of ["minus", "plus"] as const) {
      expect(after[side].eligible.longest).toBeLessThan(before[side].eligible.longest);
      expect(after[side].eligible.available).toBe(before[side].eligible.available);
      expect(after[side].owners).toBeGreaterThan(0);
    }
    expect(Math.abs(after.plus.owners - after.minus.owners)).toBeLessThan(
      Math.abs(before.plus.owners - before.minus.owners),
    );
    expect(after.total).toBeGreaterThan(0);
    expect(after.plates).toBeGreaterThan(0);
    await inspectPromenade(field, grid, axis);
    const evidence = inspectGrade(field);
    const payloadProof = await inspectPairs(field, slabAreas, evidence.rights);
    expect(payloadProof.plates).toBeCloseTo(after.plates);
    expect(payloadProof.owners).toBe(plots.length);
    if (notch) {
      expect(after.minus.eligible.available).toBeLessThan(after.length);
      const outside = (x: number, z: number) => x < notch[0] || x >= notch[1] || z >= -18;
      for (const { item } of plots) expect(visitPad(item, outside)).toBe(true);
      for (let x: number = notch[0]; x < notch[1]; x++)
        for (let z = -31; z < -18; z++) expect(field.sample(x, z).road).toBe(false);
    }
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      request,
      plan,
      cell: pageOf(plots[0]?.front ?? [0, 0]),
      catalog: kit.metadata.lock,
    };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(() => payload(bind, { ...kit })).toThrow();
    const duplicate = {
      ...request,
      frontages: request.frontages?.map((z) => ({ ...z, continuity: true as const })) ?? [],
    };
    expect(() => payload({ ...bind, request: duplicate }, kit)).toThrow();
    expect(planSiteFrontier(duplicate, plan, kit.stock, kit).kind).toBe("Unresolved");
  },
  60000,
);

it("frontage continuity is independent of which service declared it and request order", async () => {
  const spec = gradeAxis();
  const first = await read(await generate(continuityVariant(spec, 0), 447));
  const alternate = continuityVariant(spec, 1);
  const next = await read(
    await generate({ ...alternate, frontages: [...(alternate.frontages ?? [])].reverse() }, 447),
  );
  expect(next.grid).toEqual(first.grid);
  expect(next.plots).toEqual(first.plots);
}, 45000);

it("frontage continuity preserves the capacity-first witness when every available page slot is required", async () => {
  const spec = measuredLine(false);
  const cold = await read(await generate(spec, 11902));
  const same = await read(await generate(continuityVariant(spec, 0), 11902));
  expect(same.plots).toHaveLength(10);
  expect(new Set(same.plots.map((q) => pageOf(q.item.at).join(":"))).size).toBe(9);
  expect(same.plots).toEqual(cold.plots);
}, 45000);

it("frontage continuity is a once-per-volume preference on a measured promenade only", async () => {
  const base = [
    regionalSitePack,
    blockStreetSitePack,
    urbanBlocksSitePack,
    parcelInfillSitePack,
    streetSectionSitePack,
    streetRibbonSitePack,
    streetFrontSitePack,
    streetLaneSitePack,
    streetJunctionSitePack,
    urbanGradeSitePack,
    siteBuildings,
  ];
  const prior = await installSiteProviders([...base, urbanWalkSitePack]);
  await expect(
    installSiteProviders([...base, urbanWalkSitePack, urbanContinuitySitePack]),
  ).rejects.toThrow();
  await expect(installSiteProviders([...base, { ...urbanContinuitySitePack }])).rejects.toThrow();
  const spec = continuityVariant(gradeAxis(), 0);
  expect(() => readSiteSketch(canonicalJson(spec), sketchVocabulary(prior))).toThrow();
  const vocabulary = sketchVocabulary(await bundledSite());
  for (const invalid of [
    continuityVariant(spec, 1),
    continuityVariant(promenadeSketch(false), 0),
    continuityVariant(gradeDistrict(false), 0),
  ]) {
    expect(() => readSiteSketch(canonicalJson(invalid), vocabulary)).toThrow();
    const { result, before, journal } = await generate(invalid, 11902);
    expect(result.kind).not.toBe("Committed");
    expect(journal.snapshot()).toEqual(before);
  }
}, 45000);

it("frontage continuity keeps the hard prefix before optional infill, even without paired owner rights", async () => {
  const open = promenadeSketch(false);
  const input = continuityVariant(
    {
      ...open,
      frontages: open.frontages?.map((z, i) => (i === 0 ? { ...z, walkWidth: 1.16 } : z)) ?? [],
    },
    1,
  );
  const { plots, grid, plan } = await read(await generate(input, 346));
  expect(grid.subdivide).toBeUndefined();
  expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([2, 6]);
  expect(plots.length).toBeGreaterThan(3);
  expect(new Set(plots.map((p) => pageOf(p.item.at).join(":"))).size).toBe(plots.length);
  for (const z of input.frontages ?? []) {
    const n = plots.filter((q) => q.zone === z.id).length;
    expect(n).toBeGreaterThanOrEqual(z.count[0]);
    expect(n).toBeLessThanOrEqual(z.count[1]);
  }
}, 45000);

const priorStreetCatalog = "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110";
function alongSeam(spec: SiteSketch): SiteSketch {
  return {
    ...spec,
    frontages:
      spec.frontages?.map((z, i) => ({
        ...z,
        subdivide: true as const,
        pageSeam: true as const,
        ...(!i && { continuity: true as const }),
      })) ?? [],
  };
}

it.each([
  [11902, measuredLine(false), 0],
  [447, gradeAxis(), 1],
] as const)(
  "joint native foundation on a signed page seam, seed %i",
  async (seed, spec, axis) => {
    const vocabulary = sketchVocabulary(await siteForLock(urbanSeamCatalog));
    const input = readSiteSketch(canonicalJson(alongSeam(spec)), vocabulary);
    const data = await generate(input, seed, urbanSeamCatalog);
    const exact = await read(await generate(input, seed, urbanSupportCatalog));
    const { field, plan, kit, request, grid, plots } = await read(data);
    expect(
      sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
    ).toEqual(input.frontages);
    // Neither a new facade policy nor a tighter scale was requested.
    expect(exact.plots).toEqual(plots);
    const all = plots.filter((p) => occupiedPages(p.item).length > 1);
    expect(all.length).toBeGreaterThan(0);
    const proofs = [];
    const houses = new Set<string>();
    for (const lot of plots) {
      expect(
        visitPad(lot.item, (x, z, foundation) => {
          const t = field.sample(x, z),
            key = [x, z].join(":");
          if (t.y !== lot.item.y || t.excluded || t.water || t.bridge) return false;
          if (foundation) {
            if (houses.has(key) || t.road) return false;
            houses.add(key);
          }
          return true;
        }),
      ).toBe(true);
    }
    for (const lot of all) {
      const proof = await inspectSplit(field, lot, slabAreas);
      proofs.push(proof);
      expect(proof.axis).not.toBe(axis);
      expect(plots.filter((p) => p.item.id === lot.item.id)).toHaveLength(1);
      const withdrawn = {
        ...request,
        frontages:
          request.frontages?.map((row) => {
            if (row.id !== lot.zone) return row;
            const plain = { ...row };
            delete plain.pageSeam;
            return plain;
          }) ?? [],
      };
      expect(checkDistricts(withdrawn, plan, kit)).toBe(false);
      expect(planSiteFrontier(withdrawn, plan, kit.stock, kit).kind).toBe("Unresolved");
      expect(checkDistricts(request, { ...plan, districts: [...plots, lot] }, kit)).toBe(false);
    }
    const first = proofs[0];
    if (!first) throw Error("Missing joint lot");
    const peak = await inspectSplitContacts(field, first);
    expect(peak).toBeLessThanOrEqual(densePageBytes);
    const after = inspectContinuity(field, axis, slabAreas);
    // Both services had subdivision rights in BOTH runs. Only the
    // optional seam grant changes. Otherwise a better gap might be
    // explained by two owners on one page, not a native cross-page slab.
    const control = {
      ...input,
      frontages: (input.frontages ?? []).map((z) => {
        const row = { ...z };
        delete row.pageSeam;
        return row;
      }),
    };
    const prior = await read(await generate(control, seed, priorStreetCatalog));
    const before = inspectContinuity(prior.field, axis, slabAreas);
    if (seed === 11902) {
      const unchanged = await read(await generate(control, seed, urbanSeamCatalog));
      expect(unchanged.plots).toEqual(prior.plots);
      await inspectPriorLane(prior.field, unchanged.field, first.home);
    }
    expect(prior.plots.every((p) => occupiedPages(p.item).length === 1)).toBe(true);
    expect(prior.plan.placed).toEqual(plan.placed);
    expect(prior.grid).toEqual(grid);
    expect(plots.length).toBe(prior.plots.length);
    expect(after.length).toBe(before.length);
    expect(after.worst).toBeLessThan(before.worst);
    expect(after.total).toBeGreaterThan(before.total);
    expect(after.plates).toBeGreaterThan(0);
    for (const z of spec.frontages ?? [])
      expect(plots.filter((p) => p.zone === z.id)).toHaveLength(z.count[0]);
    const bind = {
      op: "frontier",
      version: "site:frontier/v1",
      request,
      plan,
      cell: first.peer,
      catalog: kit.metadata.lock,
    };
    expect(payload(bind, kit).op).toBe("frontier");
    expect(() => payload(bind, { ...kit })).toThrow();
  },
  60000,
);

it("a signed page seam needs the exact local reader, explicit subdivision and an exact shared phase", async () => {
  const base = [
    regionalSitePack,
    blockStreetSitePack,
    urbanBlocksSitePack,
    parcelInfillSitePack,
    streetSectionSitePack,
    streetRibbonSitePack,
    streetFrontSitePack,
    streetLaneSitePack,
    streetJunctionSitePack,
    siteBuildings,
  ];
  const prior = await installSiteProviders([...base, urbanGradeSitePack, urbanContinuitySitePack]);
  for (const providers of [
    [...base, urbanGradeSitePack, urbanSeamSitePack],
    [...base, { ...urbanSeamSitePack }],
    [...base, urbanGradeSitePack, urbanSupportSitePack],
    [...base, urbanSeamSitePack, { ...urbanSupportSitePack }],
    [...base, urbanLateralSitePack, urbanContinuitySitePack],
    [...base, { ...urbanLateralSitePack }, urbanSupportSitePack],
    [...base, urbanLateralSitePack, urbanSeamSitePack, urbanSupportSitePack],
    [...base, urbanSeamSitePack, urbanSupportSitePack, urbanContinuitySitePack],
  ])
    await expect(installSiteProviders(providers)).rejects.toThrow();
  const requested = alongSeam(measuredLine(false));
  const vocabulary = sketchVocabulary(await siteForLock(urbanSeamCatalog));
  expect(() => readSiteSketch(canonicalJson(requested), sketchVocabulary(prior))).toThrow();
  const exclusive = {
    ...requested,
    frontages:
      requested.frontages?.map((z) => {
        const row = { ...z };
        delete row.subdivide;
        return row;
      }) ?? [],
  };
  expect(() => readSiteSketch(canonicalJson(exclusive), vocabulary)).toThrow();
  await expect(generate(exclusive, 11902, urbanSeamCatalog)).rejects.toThrow("Unsupported");
  const bad = { ...requested, cellSize: 7.49 };
  expect(() => readSiteSketch(canonicalJson(bad), vocabulary)).toThrow();
  const { result, journal, before } = await generate(bad, 11902, urbanSeamCatalog);
  expect(result.kind).not.toBe("Committed");
  expect(journal.snapshot()).toEqual(before);
  await expect(generate(requested, 11902, priorStreetCatalog)).rejects.toMatchObject({
    code: "UnknownVocabulary",
  });
}, 45000);

/** Same demand and materials at two metric survey scales. All building
 * choices still flow through independently registered stock services. */
function mixedWalk(pitch: number): SiteSketch {
  const input = alongSeam(measuredLine(false));
  const [home, apartments] = input.frontages ?? [];
  if (!home || !apartments) throw Error("Missing commercial street");
  return {
    ...input,
    cellSize: pitch,
    frontages: [
      {
        ...home,
        sharedGrade: true,
        count: [1, 1],
        style: { period: 0.24, richness: 0.68, hue: 28 },
      },
      {
        ...apartments,
        sharedGrade: true,
        count: [6, 6],
        style: { period: 0.89, richness: 0.9, hue: 198 },
      },
      {
        id: "retail",
        type: "built:Shop",
        min: home.min,
        end: home.end,
        count: [4, 4],
        style: { hue: 67, richness: 0.75, period: 0.75 },
        subdivide: true,
        sharedGrade: true,
        pageSeam: true,
      },
    ],
  };
}

it("native support: keep both clear sidewalks and real 5:6 storefronts at a tighter pitch", async () => {
  const old = await read(await generate(mixedWalk(7.5), 11902, urbanSeamCatalog));
  const input = mixedWalk(6);
  const failed = await generate(input, 11902, urbanSeamCatalog);
  expect(failed.result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(failed.journal.snapshot()).toEqual(failed.before);
  const { field, plots, plan, request, kit } = await read(
    await generate(input, 11902, urbanSupportCatalog),
  );
  expect(checkDistricts(request, plan, kit)).toBe(true);
  expect(checkDistricts(request, plan, old.kit)).toBe(false);
  expect(plan.placed.find((s) => s.id === "beacon")?.at).toEqual([2, 6]);
  expect(plots).toHaveLength(11);
  expect(plots.filter((p) => p.item.form === "built:Shop")).toHaveLength(4);
  expect(plots.filter((p) => p.item.form === "built:Dwelling")).toHaveLength(1);
  const homes = plots.filter((p) => p.item.form === "built:Apartments");
  expect(homes).toHaveLength(6);
  expect(new Set(homes.map((p) => p.item.floors)).size).toBeGreaterThan(2);
  for (const p of homes) {
    await inspectSupport(field, p);
    if (occupiedPages(p.item).length === 1) await inspectMetricFront(field, p);
  }
  const split = homes.find((p) => occupiedPages(p.item).length === 2);
  if (!split) throw Error("Missing cross-page apartment");
  const survey = await inspectSplit(field, split, slabAreas);
  const peak = await inspectSplitContacts(field, survey);
  expect(peak).toBeLessThanOrEqual(densePageBytes);
  const before = inspectContinuity(old.field, 0, slabAreas);
  const after = inspectContinuity(field, 0, slabAreas);
  expect(after.length / before.length).toBeCloseTo(6 / 7.5, 8);
  const cells = (lots: typeof plots) =>
    lots.reduce((sum, p) => sum + p.item.width * p.item.depth, 0);
  expect(cells(plots)).toBe(cells(old.plots));
  expect(after.plates / (cells(plots) * plan.cellSize ** 2)).toBeGreaterThan(
    before.plates / (cells(old.plots) * old.plan.cellSize ** 2),
  );
  expect([after.minus.owners, after.plus.owners]).toEqual([5, 6]);
  // Absolute facades and slabs may be a little smaller. Measure the new
  // physical occupancy per metre separately on BOTH sides, not lot count.
  for (const side of ["minus", "plus"] as const) {
    expect(after[side].owners).toBe(before[side].owners);
    expect(after[side].eligible.occupied / after.length).toBeGreaterThan(
      before[side].eligible.occupied / before.length,
    );
    expect(after[side].eligible.longest).toBeLessThan(before[side].eligible.longest);
  }
  expect(after.plates / after.length).toBeGreaterThan(before.plates / before.length);
  expect(after.minClear).toBeGreaterThan(0);
}, 60000);

it("native support: a real five-storey overhang still fails the same pad, not the entire alternative set", async () => {
  const base = alongSeam(measuredLine(false));
  const input = {
    ...base,
    cellSize: 6,
    frontages: base.frontages?.map((z) => ({ ...z, sharedGrade: true as const })) ?? [],
  };
  const boxed = await generate(input, 11902, urbanSeamCatalog);
  expect(boxed.result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(boxed.journal.snapshot()).toEqual(boxed.before);
  const { request, field, plots, kit } = await read(
    await generate(input, 11902, urbanSupportCatalog),
  );
  const house = plots.find((p) => p.zone === "homes");
  const neighbor = plots.find((p) => p.zone === "residents" && p.front[0] === -52);
  if (!house || !neighbor || !request.frontages)
    throw Error("Missing disjoint house and apartment");
  const context = {
    kit,
    field,
    grant: {
      generation: regionalVersion,
      catalog: kit.metadata.lock,
      min: [-200, -200],
      end: [200, 200],
      excluded: [],
    },
  } as const;
  expect(verifyDistricts(context, request.frontages, plots)).toBe(true);
  const front: Cell = [-51, -17],
    at: Cell = [-51, -19];
  // Changing only the role key chooses another ordinary stock variant
  // on precisely the same station, floor count, clearance, slope and pad.
  for (const id of ["lofts", "residents"]) {
    const approved = id === "lofts";
    const proposal = {
      ...neighbor,
      zone: id,
      front,
      item: { ...neighbor.item, id: plotId(id, front, neighbor.item.turn), at, floors: 5 },
    };
    const zones = request.frontages.map((z) => ({
      ...z,
      id: z.id === "residents" ? id : z.id,
      count: [1, 1] as const,
    }));
    expect(regionIssue(context, zones)).toBeUndefined();
    const actual = nativeDepth(field, proposal);
    expect(actual.box).toBeGreaterThan(9);
    expect(actual.nose).toBeCloseTo(approved ? 8.925207 : 9.039134, 5);
    expect(verifyDistricts(context, zones, [house, proposal])).toBe(approved);
  }
}, 45000);

it("native support: reversed steeper frontage maintains genuine rejection and exact metre controls", async () => {
  const common = alongSeam(gradeAxis());
  const refused = await generate({ ...common, cellSize: 6 }, 447, urbanSupportCatalog);
  expect(refused.result.kind).toBe("Unresolved");
  expect(refused.journal.snapshot()).toEqual(refused.before);
  const wider = await read(await generate({ ...common, cellSize: 6.25 }, 447, urbanSupportCatalog));
  expect(wider.plots).toHaveLength(10);
  expect(inspectContinuity(wider.field, 1, slabAreas).minClear).toBeGreaterThan(0);
}, 45000);

/** Use the same volume, provider mix, registered road and optional apartment
 * for both editions. No hard count is reduced when a page is unavailable. */
function sideDistrict(sideSeam: boolean): SiteSketch {
  const source = mixedWalk(6.25);
  const [homes, residents, shops] = source.frontages ?? [];
  if (!homes || !residents || !shops) throw Error("Missing claims");
  const extend = sideSeam ? { sideSeam: true as const } : {};
  return {
    ...source,
    frontages: [
      {
        ...homes,
        count: [3, 3],
        promenade: [
          [-53, -19],
          [-13, -13],
        ],
      },
      { ...residents, ...extend, count: [3, 4], floors: [2, 2] },
      { ...shops, ...extend, count: [2, 2] },
    ],
  };
}

it("lateral seam: an extra independently measured apartment while all thresholds remain whole", async () => {
  const vocabulary = sketchVocabulary(await siteForLock(urbanLateralCatalog));
  const input = readSiteSketch(canonicalJson(sideDistrict(true)), vocabulary);
  const prior = await read(await generate(sideDistrict(false), 11902, urbanSupportCatalog));
  const data = await generate(input, 11902, urbanLateralCatalog);
  const { request, plan, field, plots, kit, grid } = await read(data);
  expect(
    sketchCandidate(canonicalJson(siteDraft(data.root, input)), vocabulary)?.frontages,
  ).toEqual(input.frontages);
  expect(checkDistricts(request, plan, kit)).toBe(true);
  expect(checkDistricts(request, plan, prior.kit)).toBe(false);
  expect(grid).toEqual(prior.grid);
  expect(plan.placed).toEqual(prior.plan.placed);
  const before = inspectContinuity(prior.field, 0, slabAreas),
    after = inspectContinuity(field, 0, slabAreas);
  expect([before.minus.owners, before.plus.owners]).toEqual([4, 4]);
  expect([after.minus.owners, after.plus.owners]).toEqual([5, 4]);
  // No claim that every side is improved: the larger side absences are
  // measured separately rather than averaged out under the extra address.
  expect(after.minus.eligible.occupied).toBeGreaterThan(before.minus.eligible.occupied);
  expect(after.plus.eligible.occupied).toBeLessThan(before.plus.eligible.occupied);
  expect(prior.plots).toHaveLength(8);
  expect(plots).toHaveLength(9);
  expect(new Set(plots.map((p) => p.item.id)).size).toBe(plots.length);
  expect(plots.filter((p) => p.zone === "residents")).toHaveLength(4);
  expect(after.length).toBe(before.length);
  expect(after.plates).toBeGreaterThan(before.plates);
  expect(after.total).toBeGreaterThan(before.total);
  expect(after.worst).toBeLessThanOrEqual(before.worst + 0.001);
  expect(after.minClear).toBeGreaterThan(0);
  const spanning = plots.filter((p) => new Set(occupiedPages(p.item).map((c) => c[0])).size === 2);
  expect(spanning.map((p) => p.zone).sort()).toEqual(["residents", "residents", "retail"]);
  const cuts = [];
  for (const lot of spanning) {
    const proof = await inspectSplit(field, lot, slabAreas);
    expect(proof.axis).toBe(0);
    expect(pageOf(lot.front)).toEqual(proof.home);
    expect(pageOf(lot.item.at)).toEqual(proof.home);
    expect(() => indexSignedPlots([lot], prior.kit)).toThrow();
    const stripped = {
      ...request,
      frontages:
        request.frontages?.map((z) => {
          const row = { ...z };
          if (row.id === lot.zone) delete row.sideSeam;
          return row;
        }) ?? [],
    };
    expect(checkDistricts(stripped, plan, kit)).toBe(false);
    const corner = {
      ...lot,
      item: { ...lot.item, at: [lot.item.at[0], proof.home[1] * frontierSide] as const },
    };
    expect(occupiedPages(corner.item)).toHaveLength(4);
    expect(() => indexSignedPlots([corner], kit)).toThrow();
    // The pad alone touches exactly two pages, but a complete front approach
    // at this depth would end in a *third* page. A page count is not enough.
    const zEdge = (proof.home[1] + (lot.item.turn === 0 ? 1 : 0)) * frontierSide;
    const z =
      lot.item.turn === 0 ? zEdge - (lot.item.depth + 1) / 2 : zEdge + (lot.item.depth - 1) / 2;
    const landing = {
      ...lot,
      item: { ...lot.item, at: [lot.item.at[0], z] as const },
      front: [lot.front[0], lot.item.turn === 0 ? zEdge : zEdge - 1] as const,
    };
    expect(occupiedPages(landing.item)).toHaveLength(2);
    expect(occupiedPages(landing.item)).not.toContainEqual(pageOf(landing.front));
    expect(() => indexSignedPlots([landing], kit)).toThrow();
    cuts.push(proof);
  }
  const cut = cuts[0];
  if (!cut) throw Error("Missing side cut");
  const peak = await inspectSplitContacts(field, cut);

  expect(peak).toBeLessThanOrEqual(densePageBytes);
  const packet = {
    op: "frontier",
    version: "site:frontier/v1",
    request,
    plan,
    cell: cut.peer,
    catalog: kit.metadata.lock,
  };
  expect(payload(packet, kit).op).toBe("frontier");
  expect(() => payload(packet, { ...kit })).toThrow();
}, 60000);

it("lateral seam: no inherited permission, old layout without opt-in and no growth by relabelling", async () => {
  const earlier = await siteForLock(urbanSupportCatalog);
  const current = await siteForLock(urbanLateralCatalog);
  expect(current.metadata.lock).not.toEqual((await bundledSite()).metadata.lock);
  expect(() =>
    readSiteSketch(canonicalJson(sideDistrict(true)), sketchVocabulary(earlier)),
  ).toThrow();
  const input = sideDistrict(true);
  const invalid = {
    ...input,
    frontages:
      input.frontages?.map((z) => {
        const row = { ...z };
        if (row.sideSeam) delete row.pageSeam;
        return row;
      }) ?? [],
  };
  expect(() => readSiteSketch(canonicalJson(invalid), sketchVocabulary(current))).toThrow();
  await expect(generate(invalid, 11902, urbanLateralCatalog)).rejects.toThrow("Unsupported");
  const spec = sideDistrict(false);
  const first = await read(await generate(spec, 11902, urbanSupportCatalog));
  const still = await read(await generate(spec, 11902, urbanLateralCatalog));
  expect(still.plots).toEqual(first.plots);
  expect(still.grid).toEqual(first.grid);
  // Pin all nine as required: this particular region could already serve
  // them by searching a different branch. Do not claim a new hard ceiling.
  const pinned = {
    ...spec,
    frontages:
      spec.frontages?.map((z) => (z.id === "residents" ? { ...z, count: [4, 4] as const } : z)) ??
      [],
  };
  expect((await read(await generate(pinned, 11902, urbanSupportCatalog))).plots).toHaveLength(9);
}, 60000);

it("lateral seam: a transposed district preserves two-storey and single-storey roles", async () => {
  const source = alongSeam(gradeAxis());
  const input: SiteSketch = {
    ...source,
    frontages:
      source.frontages?.map((z) => ({
        ...z,
        sideSeam: true,
        ...(z.promenade && {
          promenade: [
            [34, -66],
            [26, -14],
          ] as const,
        }),
        ...(z.id === "residents" && { count: [6, 6] as const }),
      })) ?? [],
  };
  const { field, plots, kit, request, plan } = await read(
    await generate(input, 447, urbanLateralCatalog),
  );
  expect(checkDistricts(request, plan, kit)).toBe(true);
  expect(plots).toHaveLength(12);
  const lot = plots.find((p) => new Set(occupiedPages(p.item).map((c) => c[1])).size === 2);
  if (!lot) throw Error("Missing transposed side seam");
  const cut = await inspectSplit(field, lot, slabAreas);
  expect(cut.axis).toBe(1);
  expect(cut.home).toEqual(pageOf(lot.front));
  expect(cut.peer[1]).toBeGreaterThan(cut.home[1]);
  for (const role of ["homes", "liveWork"]) {
    const members = plots.filter((p) => p.zone === role);
    expect(members).toHaveLength(role === "homes" ? 4 : 2);
    expect(members.every((m) => m.item.floors === (role === "homes" ? 1 : 2))).toBe(true);
  }
}, 60000);

it("lateral seam: the street phase alone can rule out every full-width address", async () => {
  const base = mixedWalk(6);
  const [h, a, o] = base.frontages ?? [];
  if (!h || !a || !o) throw Error("Missing original street");
  const request: SiteSketch = {
    ...base,
    frontages: [
      {
        ...h,
        count: [6, 6],
        promenade: [
          [-63, -18],
          [-11, -12],
        ],
      },
      { ...a, count: [2, 2] },
      { ...o, count: [2, 2] },
    ],
  };
  const denied = await generate(request, 11902, urbanSupportCatalog);
  expect(denied.result).toMatchObject({ kind: "Unresolved" });
  expect(denied.journal.snapshot()).toEqual(denied.before);
  const granted: SiteSketch = {
    ...request,
    frontages: request.frontages?.map((z) => ({ ...z, sideSeam: true as const })) ?? [],
  };
  const { plots, field } = await read(await generate(granted, 11902, urbanLateralCatalog));
  expect(plots).toHaveLength(10);
  const broad = plots.filter((p) => p.item.width === 5);
  expect(broad).toHaveLength(4);
  for (const p of broad) {
    expect(new Set(occupiedPages(p.item).map((c) => c[0])).size).toBe(2);
    expect(pageOf(p.front)).toEqual(pageOf(p.item.at));
    expect(field.growth?.plots(pageOf(p.front)).some((q) => q.item.id === p.item.id)).toBe(true);
  }
}, 60000);
