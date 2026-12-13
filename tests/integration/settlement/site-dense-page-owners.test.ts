import { readFile } from "node:fs/promises";
import HavokPhysics from "@babylonjs/havok";
import { Ray } from "@babylonjs/core/Culling/ray";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import {
  sitePartAtFace,
  type Cell,
  type SiteBatch,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  fitFrontierBlocks,
  frontierContactBytes,
  indexSignedPlots,
  issuedDensePages,
  executeSiteOperation,
  planDistricts,
  planSiteFrontier,
  regionalVersion,
  roadSurface,
  verifyDistricts,
  verifyFrontierStock,
  visitPad,
  type FrontageZone,
  type RegionContext,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import {
  densePageAuthorSitePack,
  densePageSitePack,
  installSiteProviders,
  regionalSitePack,
  restoreSite,
  siteGeneration,
  siteLayoutCapability,
  type SiteProviderLink,
  type SiteProviderPack,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it, vi } from "vitest";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  densePageBytes,
  frontierOwnerHeaderBytes,
  frontierPacketBytes,
  frontierReply,
  siteOutputBytes,
} from "../../../apps/client/compute/site/packet";
import { materializeSite, openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { Telemetry } from "@scenurgy/telemetry";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  densePageAuthorCatalog,
  densePageCatalog,
} from "../../../apps/client/composition/site/dense-page.edition";
import { transport } from "../assets/site-transport";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";
import { installSiteGround } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  fingerprint,
  frontierDisplayKeyBytes,
} from "../../../apps/client/rendering/site/display-hash";
import { record } from "../../../apps/client/compute/site/wire";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { siteInspector } from "../../../apps/client/rendering/site/inspection";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";

const signal = new AbortController().signal;
const id = (s: string) => parseDurableId(s, "");
const singletonStandard = "1328ad37d89ee49cbe379f25eddf13b938a0e207eb711820ec1cc2ac2166c92b";
const sample = [
  {
    seed: 832071,
    transpose: false,
    pitch: 4.25,
    baseline: [
      {
        bytes: 411478,
        contact: 126228,
        signature: "f0cc7d1748a5c884bb06882b30a66c9229f1c51f65e6be5467f94599a5531b21",
      },
      {
        bytes: 367130,
        contact: 112620,
        signature: "b98220c353e3b08064b0196819095f490d623cda4357953ba654582a04f5519b",
      },
    ],
  },
  {
    seed: 984671,
    transpose: true,
    pitch: 4.45,
    baseline: [
      {
        bytes: 411474,
        contact: 126228,
        signature: "560995919e41dae6e44b23ad4dc233f04094526f23ecde9ec2cd1d37d55c3a56",
      },
      {
        bytes: 408136,
        contact: 125220,
        signature: "fe5ad640d92e497f3b14b717cd7337cf5a7b270a5b8c6619d0ce0c9e9bbc314c",
      },
    ],
  },
] as const;

/** Preserve actual owner-attributed vertices and triangles. Only the face
 * ranges of one already checked owner are included in the comparison. */
function ownerFaces(geometry: SiteGeometry, id: string): SiteBatch[] {
  return geometry.batches.flatMap((batch) => {
    const own = batch.parts.filter((part) => part.owner === id);
    if (!own.length) return [];
    const count = own.reduce((sum, p) => sum + 3 * p.faceCount, 0);
    const indices =
      batch.indices instanceof Uint32Array ? new Uint32Array(count) : new Uint16Array(count);
    let end = 0;
    const parts = own.map((p) => {
      const firstFace = end / 3;
      const corners = batch.indices.subarray(3 * p.firstFace, 3 * (p.firstFace + p.faceCount));
      indices.set(corners, end);
      end += corners.length;
      return { ...p, firstFace };
    });
    return [{ ...batch, indices, parts }];
  });
}

/** Start with an actual legacy World and ask its verified public renderer
 * source for two independently permitted plots in disjoint reservations. */
async function detachedDwellings({ seed, transpose, pitch }: (typeof sample)[number]) {
  const turn = ([x, z]: Cell): Cell => (transpose ? [z, x] : [x, z]);
  const courses = [
    [
      [16, 1],
      [16, 17],
    ],
    [
      [16, 5],
      [18, 5],
    ],
    [
      [16, 8],
      [18, 8],
    ],
  ] as const;
  const zone: FrontageZone = {
    id: "quarters",
    type: "built:Dwelling",
    min: turn([23, 8]),
    end: turn([33, 13]),
    count: [1, 1],
  };
  const simple: SiteSketch = {
    size: 19,
    cellSize: pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.44, richness: 0.31, hue: 145 },
    items: [],
    links: [],
    samples: [],
    courses: courses.map((line, i) => ({
      id: `lane${String(i)}`,
      layer: "road",
      vertices: line.map(turn),
    })),
  };
  const kit = await siteForLock(singletonStandard);
  const root = {
    world: id("page:density"),
    timeline: id("page:root"),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(seed),
  };
  const host = await installedWorldGeneration();
  const one = new WorldJournal(root);
  const result = await host.handle(
    one,
    canonicalJson(siteDraft(root, { ...simple, frontages: [zone] })),
    signal,
  );
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const { request, plan } = await restoreSite(one, undefined, kit);
  const source = planSiteFrontier(request, plan, kit.stock, kit);
  if (source.kind !== "Planned") throw Error(source.detail);
  const authority: RegionContext = {
    field: source,
    kit,
    grant: {
      min: [-100, -100],
      end: [100, 100],
      catalog: root.catalog,
      generation: regionalVersion,
      excluded: [],
    },
  };
  const apart: StreetPlot[] = [];
  for (const [x, y] of [
    [28, 33],
    [23, 28],
  ] as const) {
    const one = planDistricts(
      {
        ...authority,
        grant: { ...authority.grant, excluded: [{ min: turn([x, 8]), end: turn([y, 13]) }] },
      },
      [zone],
    );
    if (one.kind !== "Planned" || !one.plots[0])
      throw Error("Individually infeasible: " + canonicalJson(one));
    apart.push(one.plots[0]);
  }
  return { turn, zone, simple, kit, root, host, request, plan, source, authority, apart };
}

it.each(sample)(
  "indexes two disjoint native dwellings but preserves the historical singleton admission, transpose=$transpose",
  async (fixture) => {
    const { pitch, baseline } = fixture;
    const { turn, zone, simple, kit, root, host, request, plan, source, authority, apart } =
      await detachedDwellings(fixture);
    const charged = new Set<string>();
    const page = turn([3, 1]);
    const [a, b] = apart;
    if (!a || !b) throw Error("Missing separated stock measured against one field");
    const mutable = { ...a, item: { ...a.item, style: { ...a.item.style } } };
    const plural = indexSignedPlots([b, mutable]);
    const ownerOrder = [a.item.id, b.item.id].sort();
    expect(plural.plots(page).map((p) => p.item.id)).toEqual(ownerOrder);
    expect(plural.plots(page)).toEqual(indexSignedPlots([a, b]).plots(page));
    expect(Object.isFrozen(plural.plots(page))).toBe(true);
    const original = plural.plots(page).find((p) => p.item.id === mutable.item.id);
    expect(original?.item.style.hue).toBe(145);
    expect(Object.isFrozen(original?.item.style)).toBe(true);
    mutable.item.style.hue = 180;
    expect(original?.item.style.hue).toBe(145);
    const empty = plural.plots([10, -10]);
    expect(empty).toBe(plural.plots([-10, 10]));
    expect(Object.isFrozen(empty)).toBe(true);
    expect(() => indexSignedPlots([a, a])).toThrow("Duplicate signed plot owner");
    expect(() => plural.at(page)).toThrow("requires a single owner");
    let packet = 0;
    let contact = 0;
    const buildings: SiteBatch[] = [];
    const owners: SiteGeometry["owners"][number][] = [];
    const roofs = new Map<string, Vec3>();
    const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
    const native = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
    try {
      for (const [i, plot] of apart.entries()) {
        expect(
          visitPad(plot.item, (x, z) => {
            const key = [x, z].join(":");
            if (charged.has(key)) return false;
            charged.add(key);
            return true;
          }),
        ).toBe(true);
        expect(plot.item.at.map((i) => Math.floor(i / 8))).toEqual(page);
        const projected = planSiteFrontier(request, { ...plan, districts: [plot] }, kit.stock, kit);
        if (projected.kind !== "Planned") throw Error(projected.detail);
        const group = projected.growth?.plots(page);
        expect(group).toEqual([plot]);
        expect(projected.growth?.at(page)).toBe(group?.[0]);
        const { geometry } = frontierReply(buildFrontierBlock(projected, page), projected, page);
        if (!geometry) throw Error("No native dwelling display");
        expect(verifyFrontierStock(projected, page, geometry)).toBe(true);
        const solid = await prepareFrontierSolids(scene, projected, geometry, signal, page);
        try {
          if (!solid.witness) throw Error("Missing checked roof contact");
          expect(solid.witness.id).toBe("district:" + plot.item.id);
          roofs.set(plot.item.id, solid.witness.point);
          buildings.push(...ownerFaces(geometry, plot.item.id));
          owners.push(...geometry.owners);
          expect(source.sample(...plot.front)).toMatchObject({
            road: true,
            water: false,
            port: plot.port,
          });
          packet += frontierPacketBytes(geometry);
          contact += solid.bytes;
          expect({
            bytes: frontierPacketBytes(geometry),
            contact: solid.bytes,
            signature: await fingerprint(geometry),
          }).toEqual(baseline[i]);
        } finally {
          solid.dispose();
        }
      }
      // A comparison in a detached scene, explicitly *not* a signed page
      // receipt. Draw both authentic front approaches with one continuous road
      // and accumulate their real provider stock in the existing material sink.
      const comparisonSource = {
        ...source,
        plan: { ...plan, districts: apart },
        growth: { stock: kit.stock, ...indexSignedPlots([]) },
      };
      const terrain = buildFrontierBlock(comparisonSource, page).geometry;
      if (!terrain) throw Error("Missing common ground");
      const bound = (axis: "min" | "max"): Vec3 => {
        const choose = axis === "min" ? Math.min : Math.max;
        return [
          choose(terrain.bounds[axis][0], ...owners.map((o) => o.bounds[axis][0])),
          choose(terrain.bounds[axis][1], ...owners.map((o) => o.bounds[axis][1])),
          choose(terrain.bounds[axis][2], ...owners.map((o) => o.bounds[axis][2])),
        ];
      };
      const composed: SiteGeometry = {
        ...terrain,
        owners,
        batches: [...terrain.batches, ...buildings],
        bounds: { min: bound("min"), max: bound("max") },
      };
      const local = { ...plan, size: 8, placed: apart.map((p) => p.item) };
      const visibleBytes = frontierPacketBytes(composed);
      const surfaces = await readSiteSurfaces(
        composed,
        local,
        signal,
        undefined,
        3 * 1024 * 1024 - visibleBytes - 4096,
      );
      if (!surfaces) throw Error("The two actual owners do not coexist in the common reader");
      const ground = await installSiteGround(scene, local, surfaces, signal);
      if (!ground) throw Error("Cannot mount the comparative native page");
      try {
        const physics = scene.getPhysicsEngine();
        if (!(physics instanceof PhysicsEngine)) throw Error("Missing Havok V2 comparison engine");
        expect(physics.getBodies()).toHaveLength(3);
        const ray = createSolidRayQuery(scene, () => ground.current(), 6, 0.001);
        for (const plot of apart) {
          const roof = roofs.get(plot.item.id);
          if (!roof) throw Error("Missing checked expected roof");
          const [x, y, z] = roof;
          expect(surfaces.inspect([x, y + 0.2, z], [0, -1, 0], 0.4)?.owner).toBe(plot.item.id);
          expect(
            ray({ ...ground.current(), from: [x, y + 0.05, z], to: [x, y - 0.05, z] }),
          ).toMatchObject({ kind: "Hit", owner: "site:" + plot.item.id });
          const localAt = (a: number, k: number) => (a - k * 8 + 0.5 - 4) * pitch;
          const u = localAt(plot.front[0], page[0]),
            v = localAt(plot.front[1], page[1]);
          const road = surfaces.inspect([u, 1, v], [0, -1, 0], 2);
          expect(road).toMatchObject({ owner: null, part: "path" });
          expect(ray({ ...ground.current(), from: [u, 1, v], to: [u, -1, v] })).toMatchObject({
            kind: "Hit",
            owner: "survey:land",
          });
        }
      } finally {
        ground.dispose();
      }
      expect(() => frontierReply({ cell: page, geometry: composed }, source, page)).toThrow();
      const contactBytes = surfaces.contacts.reduce(
        (amount, owner) => amount + owner.positions.byteLength + owner.indices.byteLength,
        0,
      );
      expect(visibleBytes + contactBytes + 4096).toBeLessThan(1_250_000);
      expect(packet + contact).toBeLessThan(1_100_000);
      expect(() =>
        frontierReply(
          { cell: page, geometry: composed },
          {
            ...source,
            growth: { stock: kit.stock, ...plural },
          },
          page,
        ),
      ).toThrow("Legacy signed packet requires a single owner");
    } finally {
      scene.dispose();
      engine.dispose();
    }
    const double = { ...zone, count: [2, 2] as const };
    expect(verifyDistricts(authority, [double], apart)).toBe(false);
    const two = new WorldJournal(root),
      before = two.snapshot();
    const declined = await host.handle(
      two,
      canonicalJson(siteDraft(root, { ...simple, frontages: [double] })),
      signal,
    );
    expect(declined.kind).toBe("Unresolved");
    expect(two.head()).toBe(before.head);
    expect(two.read()).toBe(before.view);
    expect(two.batches(undefined, 1)).toEqual([]);
    expect(charged.size).toBe(50);
  },
  25000,
);

it("transfers both real signed owners through the exact reader-only edition and the existing worker", async () => {
  const legacy = await detachedDwellings(sample[0]);
  const kit = await installSiteProviders([siteBuildings, regionalSitePack, densePageSitePack]);
  expect(kit.metadata.lock).toBe(densePageCatalog);
  expect(kit.densePages).toBe(true);
  // The transfer lane independently looks up the shipped edition, not this host installation.
  expect(await siteForLock(densePageCatalog)).not.toBe(kit);
  const requested = { ...legacy.request, frontages: [{ ...legacy.zone, count: [2, 2] as const }] };
  const proposed = { ...legacy.plan, districts: [...legacy.apart].reverse() };
  const address = legacy.turn([3, 1]);
  const expected = legacy.apart.map((p) => p.item.id).sort();
  const field = planSiteFrontier(requested, proposed, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(issuedDensePages(field)).toBe(true);
  expect(issuedDensePages({ ...field })).toBe(false);
  expect(field.growth?.plots(address).map((p) => p.item.id)).toEqual(expected);
  expect(planSiteFrontier(requested, proposed, kit.stock, { ...kit }).kind).toBe("Unresolved");
  expect(planSiteFrontier(requested, proposed, legacy.kit.stock, legacy.kit).kind).toBe(
    "Unresolved",
  );
  await expect(
    installSiteProviders([siteBuildings, regionalSitePack, { ...densePageSitePack }]),
  ).rejects.toThrow("exact installed reader");
  expect(await executeSiteOperation(kit, requested, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  const readOnlyRoot = { ...legacy.root, catalog: kit.metadata.lock };
  const journal = new WorldJournal(readOnlyRoot),
    before = journal.snapshot();
  await expect(
    legacy.host.handle(journal, canonicalJson(siteDraft(readOnlyRoot, legacy.simple)), signal),
  ).resolves.toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(journal.head()).toBe(before.head);
  expect(journal.batches(undefined, 1)).toEqual([]);
  // An injected layout operation that claims success is not the writer.
  // Keep the read-only edition closed even on this lower headless boundary.
  const bypass = await siteGeneration(
    journal,
    () =>
      Promise.resolve({
        kind: "Witness",
        plan: proposed,
        work: 0,
      }),
    { installation: kit },
  );
  await expect(
    bypass.handle(
      canonicalJson(
        siteDraft(readOnlyRoot, {
          ...legacy.simple,
          frontages: requested.frontages,
        }),
      ),
      signal,
    ),
  ).resolves.toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);

  const t = new Telemetry("dense.page", false),
    span = t.start("dense.verified.reader");
  const stream = transport(t);
  let ok = false;
  try {
    const reader = await openFrontierReader(
      stream.pool,
      requested,
      field,
      t,
      t.inject(span),
      kit.metadata.lock,
      {
        maxPageBytes: densePageBytes,
        onDispatch() {},
      },
    );
    await reader(legacy.turn([3, 0]), signal); // admit one source, then issue one grouped transfer
    const oldJobs = stream.sent.length;
    const [block, neighbor] = await Promise.all([
      reader(address, signal),
      reader(legacy.turn([3, 2]), signal),
    ]);
    expect(stream.sent.length - oldJobs).toBe(1);
    expect(neighbor.cell).toEqual(legacy.turn([3, 2]));
    expect(stream.detached()).toBe(true);
    expect(stream.packets.every((bytes) => bytes <= siteOutputBytes)).toBe(true);
    const geometry = block.geometry;
    if (!geometry) throw Error("Missing actual multi-owner worker geometry");
    expect(geometry.owners.map((p) => p.id)).toEqual(expected);
    expect(verifyFrontierStock(field, address, geometry)).toBe(true);
    const ordered = planSiteFrontier(
      requested,
      { ...proposed, districts: legacy.apart },
      kit.stock,
      kit,
    );
    if (ordered.kind !== "Planned") throw Error(ordered.detail);
    const reference = buildFrontierBlock(ordered, address).geometry;
    if (!reference) throw Error("Missing independent ordered geometry");
    expect(await fingerprint(geometry)).toBe(await fingerprint(reference));
    expect(frontierOwnerHeaderBytes(2) - frontierOwnerHeaderBytes(1)).toBe(1152);
    const used = frontierPacketBytes(geometry);
    expect(used).toBeLessThan(densePageBytes);
    expect(frontierReply(block, field, address, used).geometry?.owners).toEqual(geometry.owners);
    expect(() => frontierReply(block, field, address, used - 1)).toThrow("exceeds its allowance");
    expect(() => frontierReply(block, { ...field }, address)).toThrow(
      "Legacy signed packet requires a single owner",
    );
    expect(() =>
      frontierReply(
        { ...block, geometry: { ...geometry, owners: [...geometry.owners].reverse() } },
        field,
        address,
      ),
    ).toThrow("Incomplete continuation block");
    expect(() =>
      frontierReply(
        {
          ...block,
          geometry: {
            ...geometry,
            batches: geometry.batches.map((b) => ({
              ...b,
              parts: b.parts.map((p) =>
                p.owner === null
                  ? p
                  : { ...p, owner: p.owner === expected[0] ? expected[1] : expected[0] },
              ),
            })),
          },
        },
        field,
        address,
      ),
    ).toThrow("Unverified plural signed stock geometry");
    ok = true;
  } finally {
    stream.pool.dispose();
    t.finish(span, ok ? "ok" : "error");
  }
}, 30_000);

it("refuses a third distinct native footprint on one page even when all three aprons fit", async () => {
  const legacy = await detachedDwellings(sample[0]);
  const kit = await siteForLock(densePageCatalog);
  const zone: FrontageZone = { ...legacy.zone, type: "site:Tent" };
  const address: Cell = [3, 1];
  const tents: StreetPlot[] = [];
  const pads = new Set<string>();
  for (const [from, to] of [
    [23, 26],
    [26, 29],
    [29, 32],
  ] as const) {
    const draft = planDistricts(
      {
        ...legacy.authority,
        grant: {
          ...legacy.authority.grant,
          excluded: [
            ...(from === 23 ? [] : [{ min: [23, 8] as const, end: [from, 13] as const }]),
            { min: [to, 8], end: [33, 13] },
          ],
        },
      },
      [zone],
    );
    const tent = draft.kind === "Planned" && draft.plots[0];
    if (!tent) throw Error("One cover is not independently valid");
    expect(tent.item.at.map((i) => Math.floor(i / 8))).toEqual(address);
    expect(
      visitPad(tent.item, (x, z) => {
        const key = [x, z].join(":");
        if (pads.has(key)) return false;
        pads.add(key);
        return true;
      }),
    ).toBe(true);
    tents.push(tent);
  }
  expect(pads.size).toBe(27);
  const forCount = (count: number) => ({
    ...legacy.request,
    frontages: [{ ...zone, count: [count, count] as const }],
  });
  expect(
    planSiteFrontier(forCount(2), { ...legacy.plan, districts: tents.slice(0, 2) }, kit.stock, kit)
      .kind,
  ).toBe("Planned");
  expect(
    planSiteFrontier(forCount(3), { ...legacy.plan, districts: tents }, kit.stock, kit),
  ).toMatchObject({ kind: "Unresolved", reason: "InvalidSource" });
}, 25_000);

it("publishes both unpinned homes through the normal actor and keeps them grounded across cold signed window replacement", async () => {
  const legacy = await detachedDwellings(sample[0]);
  const kit = await installSiteProviders([
    siteBuildings,
    regionalSitePack,
    densePageAuthorSitePack,
  ]);
  expect(kit.metadata.lock).toBe(densePageAuthorCatalog);
  expect(await siteForLock(densePageAuthorCatalog)).not.toBe(kit);
  await expect(
    installSiteProviders([siteBuildings, regionalSitePack, { ...densePageAuthorSitePack }]),
  ).rejects.toThrow("exact installed writer");
  const root = { ...legacy.root, catalog: densePageAuthorCatalog };
  const journal = new WorldJournal(root);
  const authored = { ...legacy.simple, frontages: [{ ...legacy.zone, count: [2, 2] as const }] };
  const result = await legacy.host.handle(
    journal,
    canonicalJson(siteDraft(root, authored)),
    signal,
  );
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  expect(journal.head().revision).toBe(1);
  expect(journal.batches(undefined, 2)).toHaveLength(1);
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  expect(cold.head()).toEqual(journal.head());
  const { request, plan } = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  const standard = await bundledSite();
  expect(standard.densePages).toBeUndefined();
  expect(checkDistricts(request, plan, standard)).toBe(false);
  expect((await siteForLock(singletonStandard)).metadata.lock).toBe(singletonStandard);
  const address: Cell = [3, 1];
  const plots = field.growth?.plots(address);
  if (!plots || plots.length !== 2) throw Error("Missing exact dense source");
  const expected = plots.map(({ item }) => item.id);
  expect(plots.map(({ item }) => item.at).sort((a, b) => a[0] - b[0])).toEqual([
    [25, 10],
    [30, 10],
  ]);
  const source = buildFrontierBlock(field, address).geometry;
  if (!source) throw Error("Missing independent signed geometry");

  const telemetry = new Telemetry("dense.native", false),
    span = telemetry.start("dense.window"),
    trace = telemetry.inject(span);
  let damage = false,
    struck = 0;
  const stream = transport(telemetry, undefined, (received) => {
    if (!damage || !record(received)) return;
    const pages: readonly unknown[] = Array.isArray(received.value)
      ? received.value
      : [received.value];
    for (const page of pages) {
      if (!record(page) || !record(page.geometry) || canonicalJson(page.cell) !== "[3,1]") continue;
      const geometry = page.geometry as unknown as SiteGeometry;
      const own = expected[1];
      for (const b of geometry.batches) {
        const part = b.parts.find((p) => p.owner === own);
        if (!part) continue;
        const v = 3 * Number(b.indices[part.firstFace * 3]);
        b.positions[v] = Number(b.positions[v]) + 0.003;
        struck++;
        return;
      }
    }
  });
  const engine = new NullEngine(),
    scene = new Scene(engine),
    material = new PBRMaterial("checked site", scene),
    batches = new Map<AbstractMesh, SiteBatch>();
  scene.useRightHandedSystem = true;
  const status = { dataset: {} } as HTMLElement;
  const observed = vi.spyOn(Scene.prototype, "enablePhysics");
  let flight: ReturnType<Awaited<ReturnType<typeof openFrontier>>["expand"]> | undefined;
  let ok = false;
  try {
    // Only loading the real packaged Wasm from the browser URL needs a Node
    // shim. Geometry, native scene, window leases and picking are production.
    const file = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
    vi.stubGlobal("fetch", (url: unknown) => {
      if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
      return Promise.resolve(
        new Response(new Uint8Array(file), {
          headers: { "Content-Type": "application/wasm" },
        }),
      );
    });
    vi.stubGlobal("window", { setTimeout });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => {
        cb(performance.now());
      });
    });
    const proposed = await planSite(
      stream.pool,
      request,
      telemetry,
      trace,
      signal,
      undefined,
      densePageAuthorCatalog,
    );
    expect(proposed).toMatchObject({ kind: "Witness", plan });
    const original = await materializeSite(
      stream.pool,
      request,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      densePageAuthorCatalog,
    );
    const retained = new Map<Mesh, SiteBatch>();
    for (const b of original.batches) {
      const mesh = new Mesh("retained:" + b.material, scene);
      retained.set(mesh, b);
      batches.set(mesh, b);
      upload(mesh, b, material);
    }
    const display = await openFrontier({
      kit,
      catalog: densePageAuthorCatalog,
      seed: legacy.root.seed,
      request,
      pool: stream.pool,
      telemetry,
      trace,
      status,
      scene,
      plan,
      stock: kit.stock,
      original,
      batches,
      current: () => !scene.isDisposed,
      borrowFrontier: () => ({ port: stream.pool, release() {} }),
      material: () => material,
      upload,
      present(origin = [0, 0]) {
        for (const mesh of retained.keys()) {
          mesh.unfreezeWorldMatrix();
          mesh.position.set(-origin[0], 0, -origin[1]);
          mesh.freezeWorldMatrix();
        }
      },
    });
    const side = 8,
      pitch = plan.cellSize,
      width = side * pitch,
      half = (plan.size * pitch) / 2;
    const eye = ([x, z]: Cell, sign: 1 | -1): Vec3 => [
      (x + 0.5 - sign) * width - half,
      25,
      (z + 0.5) * width - half,
    ];
    const ready = async ([x, z]: Cell) => {
      await expect
        .poll(
          () => {
            if (flight?.status() === "blocked") throw Error(flight.reason?.() ?? "Window blocked");
            return (
              status.dataset.frontierSignature && [
                status.dataset.frontierX,
                status.dataset.frontierZ,
              ]
            );
          },
          { timeout: 27000, interval: 20 },
        )
        .toEqual([String(x), String(z)]);
      expect(status.dataset.collisionReady).toBe("true");
      expect(status.dataset.frontierBlocks).toBe("25");
      expect(Number(status.dataset.frontierPeakRunning)).toBe(3);
      expect(Number(status.dataset.frontierTrips)).toBeLessThan(
        Number(status.dataset.frontierLoads),
      );
      expect(Number(status.dataset.frontierBytes)).toBeLessThanOrEqual(25 * densePageBytes);
    };
    const activeNative = () => {
      const active = observed.mock.contexts.at(-1);
      const physics = active instanceof Scene && active.getPhysicsEngine();
      if (!(physics instanceof PhysicsEngine)) throw Error("No production Havok scene");
      return physics;
    };
    const pageDraws = () => [...batches].filter(([mesh]) => mesh.name.startsWith("region:3:1:"));
    const expectedParts = (draws: readonly SiteBatch[]) =>
      [
        ...new Set(
          draws.flatMap((b) => b.parts.flatMap((p) => (p.owner ? [p.owner + "/" + p.part] : []))),
        ),
      ].sort();
    const inspect = siteInspector(batches, original, plan, kit.stock, () => display.origin);
    const station = (x: number, z: number): Cell => [
      (x + 0.5) * pitch - half,
      (z + 0.5) * pitch - half,
    ];
    const measure = async (challengeBudget = false) => {
      const native = activeNative();
      const local = ([x, z]: Cell, y: number): Vector3 =>
        new Vector3(x - display.origin[0], y, z - display.origin[1]);
      const support = (at: Cell, y: number) => {
        const hit = native.raycast(local(at, y + 0.03), local(at, y - 0.03));
        expect(hit.hasHit).toBe(true);
        expect(hit.hitPointWorld.y).toBeCloseTo(y, 2);
        if (!hit.body) throw Error("Unattributed native support");
        return hit.body;
      };
      expect(status.dataset.frontierPremises).toBe("2");
      expect(status.dataset.frontierDistricts).toBe(
        JSON.stringify(expected.map((id) => ({ id, measured: true }))),
      );
      expect(Number(status.dataset.frontierJoined)).toBeGreaterThan(0);
      const drawn = pageDraws();
      const parts = expectedParts(drawn.map(([, b]) => b));
      expect(parts).toEqual(expectedParts(source.batches));
      expect(parts.length).toBeGreaterThan(4);
      // Independently cook the attested local indexed vectors, not a bounding
      // box or a synthetic roof. These temporary shapes acquire no body.
      const nativeScene = observed.mock.contexts.at(-1);
      if (!(nativeScene instanceof Scene)) throw Error("Missing render host scene");
      const cap = densePageBytes - frontierPacketBytes(source) - frontierDisplayKeyBytes(source);
      const checked = await prepareFrontierSolids(
        nativeScene,
        field,
        source,
        signal,
        address,
        undefined,
        cap,
      );
      try {
        expect(checked.witness).toBeUndefined();
        expect(Object.isFrozen(checked.witnesses)).toBe(true);
        expect(checked.witnesses.map((w) => w.id)).toEqual(expected.map((id) => "district:" + id));
        expect(checked.solids).toHaveLength(3);
        expect(checked.bytes).toBeLessThan(cap);
        expect(
          frontierContactBytes(source, new Map(plots.map(({ item }) => [item.id, item.y]))),
        ).toBe(checked.bytes);
        if (challengeBudget) {
          expect([
            frontierPacketBytes(source),
            checked.bytes,
            frontierDisplayKeyBytes(source),
          ]).toEqual([746508, 229056, 128]);
          const prior = [...native.getBodies()];
          await expect(
            prepareFrontierSolids(
              nativeScene,
              field,
              source,
              signal,
              address,
              undefined,
              checked.bytes - 1,
            ),
          ).rejects.toThrow("Unverified continuation contacts");
          expect(native.getBodies()).toHaveLength(prior.length);
          expect(native.getBodies().every((body) => prior.includes(body))).toBe(true);
        }
        const roofs = checked.witnesses.map((w, i) => {
          const [u, y, v] = w.point;
          const position: Cell = [
            (address[0] + 0.5) * width - half + u,
            (address[1] + 0.5) * width - half + v,
          ];
          const picked = scene.pickWithRay(
            new Ray(local(position, y + 0.15), new Vector3(0, -1, 0), 0.3),
            (m) => batches.has(m),
          );
          if (!picked?.pickedMesh) throw Error("The committed indexed roof was not pickable");
          const batch = batches.get(picked.pickedMesh);
          expect(batch && sitePartAtFace(batch, picked.faceId)?.owner).toBe(expected[i]);
          expect(inspect(picked)?.value.fields).toContainEqual({
            label: "Owner",
            value: expected[i],
          });
          return support(position, y);
        });
        expect(new Set(roofs).size).toBe(2);
        const approaches = plots.map((p) => {
          const t = field.sample(...p.front);
          expect(t).toMatchObject({ port: p.port, road: true });
          let apron: Cell | undefined;
          visitPad(p.item, (x, z, foundation) => {
            if (
              !foundation &&
              Math.floor(x / side) === address[0] &&
              Math.floor(z / side) === address[1] &&
              !field.sample(x, z).road
            ) {
              apron = [x, z];
              return false;
            }
            return true;
          });
          if (!apron) throw Error("No independently measured graded approach");
          expect(field.sample(...apron).y).toBe(p.item.y);
          expect(support(station(...apron), p.item.y).shape).toBeDefined();
          return support(station(...p.front), roadSurface(t.y, false));
        });
        expect(approaches.every((b) => !roofs.includes(b))).toBe(true);
        const port = field.ports.find((p) => p.id === plots[0]?.port);
        if (!port) throw Error("Lost the original signed road outlet");
        const [x, z] = station(...port.at);
        const [dx, dz] = port.out;
        const height = roadSurface(port.y, false);
        const seam = [0, 0.49, 0.51, 1].map((d) =>
          support([x + dx * pitch * d, z + dz * pitch * d], height),
        );
        expect(seam[0] === seam.at(-1)).toBe(false);
        return {
          roofs,
          roofShapes: roofs.map((b) => b.shape),
          retained: seam[0],
          retainedShape: seam[0]?.shape,
          drawn,
          parts,
          hash: await fingerprint({ batches: drawn.map(([, b]) => b) }),
        };
      } finally {
        checked.dispose();
      }
    };
    flight = display.expand({ position: eye([2, 1], 1), yaw: Math.PI / 2, pitch: 0 });
    await ready([2, 1]);
    const before = await measure(true);
    const stable = status.dataset.frontierSignature;
    // Hold a real disjoint window's carrier receipt, then return to the
    // displayed district before it settles. Its roof shapes and original
    // road bearing must stay present instead of the late sibling winning.
    const delayed = stream.holdNext();
    flight.project(eye([8, 1], 1), [1, 0]);
    const deliver = await delayed;
    try {
      flight.project(eye([2, 1], -1), [-1, 0]);
      expect(flight.status()).toBe("streaming");
      expect(status.dataset.frontierSignature).toBe(stable);
    } finally {
      deliver();
    }
    expect(activeNative().getBodies()).toEqual(expect.arrayContaining(before.roofs));
    flight.project(eye([8, 1], 1), [1, 0]);
    await ready([8, 1]);
    expect(status.dataset.frontierDistricts).toBe("[]");
    expect(pageDraws()).toHaveLength(0);
    expect(before.roofs.every((b) => b.isDisposed)).toBe(true);
    expect(before.drawn.every(([mesh]) => mesh.isDisposed())).toBe(true);
    flight.project(eye([4, 1], -1), [-1, 0]);
    await ready([4, 1]);
    const again = await measure();
    expect(again.hash).toBe(before.hash);
    expect(again.parts).toEqual(before.parts);
    expect(again.roofs.every((b) => !before.roofs.includes(b))).toBe(true);
    expect(again.roofShapes.every((s) => !before.roofShapes.includes(s))).toBe(true);
    expect(again.retainedShape === before.retainedShape).toBe(true);
    expect(again.retained?.isDisposed).toBe(false);

    // Request a disjoint window; the next return gets a freshly transferred
    // damaged second owner. The prior complete native/draw scene stays exact.
    flight.project(eye([8, 1], 1), [1, 0]);
    await ready([8, 1]);
    const stableDraws = new Set(batches.keys());
    const native = activeNative(),
      stableBodies = [...native.getBodies()];
    const signature = status.dataset.frontierSignature;
    damage = true;
    flight.project(eye([4, 1], -1), [-1, 0]);
    await expect.poll(() => flight?.status(), { timeout: 20000 }).toBe("blocked");
    expect(struck).toBe(1);
    expect(status.dataset.frontierSignature).toBe(signature);
    expect(status.dataset.collisionReady).toBe("true");
    expect(status.dataset.frontierDistricts).toBe("[]");
    expect(batches.size).toBe(stableDraws.size);
    expect([...batches.keys()].every((mesh) => stableDraws.has(mesh))).toBe(true);
    expect(native.getBodies()).toHaveLength(stableBodies.length);
    expect(native.getBodies().every((body) => stableBodies.includes(body))).toBe(true);
    expect(stableBodies.every((b) => !b.isDisposed)).toBe(true);
    expect(stream.detached()).toBe(true);
    flight.close();
    expect(stableBodies.every((b) => b.isDisposed)).toBe(true);
    expect(native.getBodies()).toHaveLength(0);
    expect(batches.size).toBe(retained.size);
    expect([...retained.keys()].every((mesh) => batches.has(mesh))).toBe(true);
    ok = true;
  } finally {
    flight?.close();
    stream.pool.dispose();
    await new Promise((resolve) => setTimeout(resolve, 1));
    observed.mockRestore();
    vi.unstubAllGlobals();
    scene.dispose();
    engine.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 90_000);

/** Independent canopy provider for exact resource boundary tests. Three
 * indexed roof triangles share each long, distinct construction-part ID:
 * below the Worker allowance, both native vertex copies tip the joint page
 * reservation. A cheaper installed substitute serves the same abstract roof. */
function canopyStock(): SiteProviderPack {
  const large = 1071;
  const roof = "canopytest:Roof",
    detailed = "canopytest:Detailed",
    simple = "canopytest:Simple";
  function recipe(heavy: boolean): SiteProviderLink {
    const noun = heavy ? "detailed" : "simple";
    return {
      form: "canopytest:" + noun,
      provider: "canopytest:build" + noun,
      type: heavy ? detailed : simple,
      version: "1.0.0",
      width: 3,
      depth: 3,
      floors: 1,
      maxFloors: 1,
      water: false,
      entrance: true,
      useApproach: false,
      services: [],
      parcel: {
        widthM: 3,
        depthM: 3,
        // With the fixture palette, even the heaviest seeded ranking penalty
        // still puts a physically legal detailed alternative ahead of simple.
        affinity: heavy ? { period: 0.44, richness: 0.31 } : { period: 1, richness: 1 },
      },
      build(frame, _item, width, depth) {
        const count = heavy && frame.fine ? large : 1;
        const n = Math.ceil(Math.sqrt(count));
        const u = (width * 0.8) / n,
          v = (depth * 0.8) / n;
        // Tie the roof plane to a vertical solid rather than claiming floating
        // decorative triangles as a qualified foundation.
        frame.face(
          "bearing",
          "metal",
          0x555555,
          [-0.15, 0, 0],
          [0.15, 0, 0],
          [0.15, 2, 0],
          [-0.15, 2, 0],
        );
        for (let i = 0; i < count; i++) {
          const x = ((i % n) - n / 2) * u,
            z = (Math.floor(i / n) - n / 2) * v;
          const part = ("panel:" + String(i) + ":").padEnd(480, "a");
          // A rectangular skin plus a separate local cap. They share one
          // stable attribution and cannot be charged as one native vertex.
          frame.face(
            part,
            "roof",
            0x557799,
            [x, 2, z],
            [x, 2, z + v],
            [x + u, 2, z + v],
            [x + u, 2, z],
          );
          frame.face(
            part,
            "roof",
            0x6688aa,
            [x, 2.02, z],
            [x, 2.02, z + v / 2],
            [x + u / 2, 2.02, z],
          );
        }
      },
      verify(item, geometry) {
        const batch = geometry.batches.find((b) => b.material === "roof");
        const count = heavy && geometry.detail === "near" ? large : 1;
        return (
          geometry.owners[0]?.id === item.id &&
          batch?.parts.length === count &&
          batch.indices.length === count * 9
        );
      },
    };
  }
  const recipes = [recipe(true), recipe(false)];
  return {
    namespace: "canopytest",
    version: "1.0.0",
    recipes,
    symbols: [
      { kind: "type", id: roof, label: "Canopy" },
      { kind: "type", id: detailed, label: "Detailed canopy", parents: [roof] },
      { kind: "type", id: simple, label: "Simple canopy", parents: [roof] },
      ...recipes.map(({ provider, type }) => ({
        kind: "provider" as const,
        id: provider,
        label: provider,
        outputs: [type],
      })),
    ],
  };
}

it("refuses the actual combined resident bytes at F11 and retries a cheaper compatible stock tuple", async () => {
  const legacy = await detachedDwellings(sample[0]);
  const pack = canopyStock();
  const kit = await installSiteProviders([regionalSitePack, densePageAuthorSitePack, pack]);
  const root = { ...legacy.root, catalog: kit.metadata.lock };
  const zone: FrontageZone = { ...legacy.zone, type: "canopytest:Detailed", count: [2, 2] };
  const request = { ...legacy.request, frontages: [zone] };
  const plan = {
    ...legacy.plan,
    districts: legacy.apart.map((l) => ({
      ...l,
      item: { ...l.item, form: "canopytest:detailed", floors: 1 },
    })),
  };
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  const page: Cell = [3, 1];
  const [fit] =
    fitFrontierBlocks(field, [page], densePageBytes - frontierOwnerHeaderBytes(2), signal) ?? [];
  if (!fit?.geometry) throw Error("Control must fit shared Worker transfer before native charging");
  const { geometry } = fit;
  const wireBytes = frontierPacketBytes(geometry);
  const contacts = frontierContactBytes(
    geometry,
    new Map(plan.districts.map(({ item }) => [item.id, item.y])),
  );
  if (contacts === undefined) throw Error("Control needs both actual solid bearings");
  expect(geometry.owners).toHaveLength(2);
  expect(wireBytes).toBeLessThan(densePageBytes);
  expect(wireBytes + contacts + frontierDisplayKeyBytes(geometry)).toBeGreaterThan(densePageBytes);
  expect(checkDistricts(request, plan, kit)).toBe(false);
  for (const only of plan.districts) {
    const wanted = { ...request, frontages: [{ ...zone, count: [1, 1] as const }] };
    expect(checkDistricts(wanted, { ...plan, districts: [only] }, kit)).toBe(true);
  }

  // Even a matching installed operation which hands the host a proposal for
  // this exact request cannot turn an over-budget render/native page durable.
  const injected = await installedWorldGeneration({}, [
    siteLayoutCapability(kit, () => Promise.resolve({ kind: "Witness", plan, work: 0 })),
  ]);
  const hard = canonicalJson(siteDraft(root, { ...legacy.simple, frontages: [zone] }));
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  expect(await injected.handle(journal, hard, signal)).toMatchObject({ kind: "Unresolved" });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);

  const honest = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  expect(await honest.handle(journal, hard, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(journal.batches(undefined, 1)).toEqual([]);
  const flexible = new WorldJournal(root);
  const result = await honest.handle(
    flexible,
    canonicalJson(
      siteDraft(root, {
        ...legacy.simple,
        frontages: [{ ...zone, type: "canopytest:Roof" }],
      }),
    ),
    signal,
  );
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, flexible.captureRootCheckpoint());
  const recovered = await restoreSite(cold, undefined, kit);
  expect(recovered.plan.districts?.map(({ item }) => item.form).sort()).toEqual([
    "canopytest:detailed",
    "canopytest:simple",
  ]);
  expect(
    recovered.plan.districts?.map(({ item }) => item.at.map((x) => Math.floor(x / 8))),
  ).toEqual([page, page]);
  expect(checkDistricts(recovered.request, recovered.plan, kit)).toBe(true);
}, 30_000);
