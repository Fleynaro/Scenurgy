import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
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
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { payload, siteReply } from "../../../apps/client/compute/site/packet";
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
