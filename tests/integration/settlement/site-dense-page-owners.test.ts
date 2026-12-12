import { readFile } from "node:fs/promises";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { Cell, SiteBatch, SiteGeometry, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  indexSignedPlots,
  issuedDensePages,
  executeSiteOperation,
  planDistricts,
  planSiteFrontier,
  regionalVersion,
  verifyDistricts,
  verifyFrontierStock,
  visitPad,
  type FrontageZone,
  type RegionContext,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import {
  densePageSitePack,
  installSiteProviders,
  regionalSitePack,
  restoreSite,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  densePageBytes,
  frontierOwnerHeaderBytes,
  frontierPacketBytes,
  frontierReply,
  siteOutputBytes,
} from "../../../apps/client/compute/site/packet";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { Telemetry } from "@scenurgy/telemetry";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { densePageCatalog } from "../../../apps/client/composition/site/dense-page.edition";
import { transport } from "../assets/site-transport";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";
import { installSiteGround } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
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
