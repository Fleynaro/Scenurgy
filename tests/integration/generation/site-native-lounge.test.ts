import { assert, expect, it } from "vitest";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { loungeSite } from "@scenurgy/furniture-pack/site-lounge";
import { tabletopFurniture } from "@scenurgy/furniture-pack/site-tabletop";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import {
  buildSiteGeometry,
  nativeGroundFixture,
  sitePathLiftM,
  siteRangeBehavior,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldGenesis } from "@scenurgy/world";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (exact: string) => parseDurableId(exact, "");
const signal = new AbortController().signal;
const form = "furnish-lounge:Sofa";
const ornate = { period: 0.14, richness: 0.87, hue: 17 };
const modern = { period: 0.86, richness: 0.31, hue: 213 };
const dwelling = fitDwelling(partitions);
const installed = installSiteProviders([dwelling, tabletopFurniture, loungeSite]);
const site: SiteSketch = {
  size: 34,
  cellSize: 2.4,
  relief: 0.1,
  vegetation: 0,
  lakes: 0,
  rivers: 0,
  samples: [],
  style: { period: 0.63, richness: 0.4, hue: 67 },
  items: [],
  links: [],
};

/** @returns Only the ordinary active coordinator and the exact pre-write state. */
async function generate(name: string, seed: number, sketch: SiteSketch) {
  const kit = await installed;
  const root: WorldGenesis = {
    world: id("lounge:" + name),
    timeline: id("lounge:main"),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    seed: parseWorldSeed(seed),
  };
  const journal = new WorldJournal(root);
  const initial = journal.snapshot();
  const registry = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const result = await registry.handle(journal, canonicalJson(siteDraft(root, sketch)), signal);
  return { journal, root, initial, kit, result };
}

/** Measure the *actual indexed* body, tags, footprint and delivery budget.
 * A cushion or foot with only an advertised range cannot pass. */
function stock(mesh: SiteGeometry, owner: string, part: (label: string) => boolean) {
  const low: [number, number, number] = [Infinity, Infinity, Infinity],
    high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const names = new Set<string>();
  let faces = 0;
  let rgb: number[] | undefined;
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (range.owner !== owner || !part(range.part)) continue;
      expect(siteRangeBehavior(batch, range)).toEqual({ opaque: true, solid: true });
      names.add(range.part);
      faces += range.faceCount;
      for (let i = range.firstFace * 3; i < (range.firstFace + range.faceCount) * 3; i++) {
        const vertex = Number(batch.indices[i]);
        for (const axis of [0, 1, 2] as const) {
          const value = Number(batch.positions[vertex * 3 + axis]);
          low[axis] = Math.min(low[axis], value);
          high[axis] = Math.max(high[axis], value);
        }
        rgb ??= Array.from(batch.colors.slice(vertex * 4, vertex * 4 + 3));
      }
    }
  expect(faces, owner).toBeGreaterThan(0);
  expect(rgb).toHaveLength(3);
  return { low, high, faces, names, rgb };
}

const middle = (a: number, b: number) => (a + b) / 2;

it("publishes two native styles of indoor sofa against independent fitted floors and rebuilds their actual support", async () => {
  const items = [
    { id: "east-hall", form: "built:Housing", uses: ["built:use.Habitable"], pin: [8, 9] },
    { id: "west-home", form: "built:Housing", uses: ["built:use.Habitable"], pin: [25, 23] },
    { id: "red-settee", form, style: ornate },
    { id: "blue-divan", form, style: modern },
  ] as const;
  const links = [
    { kind: "servedBy", from: "east-hall", to: "red-settee" },
    { kind: "servedBy", from: "west-home", to: "blue-divan" },
  ] as const;
  const { journal, root, result } = await generate("paired", 66419, { ...site, items, links });
  assert(result.kind === "Committed", canonicalJson(result));
  const saved = journal.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  const coldKit = await installSiteProviders([loungeSite, tabletopFurniture, dwelling]);
  expect(coldKit.metadata.lock).toBe(root.catalog);
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const nearCounts = new Map<string, number>();
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback, edges } = await restoreSite(
      cold,
      undefined,
      coldKit,
      undefined,
      {
        detail,
        maxBytes: 8 * 1024 * 1024,
        signal,
      },
    );
    assert(readback);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, coldKit.stock);
    const accepted = readback.open(request, plan, root.catalog, detail, signal);
    accepted.accept(0, mesh);
    expect(accepted.finish(mesh)).toBeGreaterThan(0);
    const probes: { owner: string; parent: string; from: Vec3; to: Vec3 }[] = [];
    const colors: number[][] = [];
    for (const [item, parent, style, seats] of [
      ["red-settee", "east-hall", ornate, 2],
      ["blue-divan", "west-home", modern, 4],
    ] as const) {
      const sofa = plan.placed.find(({ id }) => id === item);
      const house = plan.placed.find(({ id }) => id === parent);
      const binding = cold.read().asset(id("site:" + item));
      assert(sofa && house && binding);
      expect(sofa).toMatchObject({ form, style, bay: { owner: parent, dependency: "site:Rest" } });
      expect(sofa.y - house.y).toBeCloseTo(sitePathLiftM, 6);
      expect(binding.recipe).toMatchObject({
        provider: "furnish-lounge:build.Sofa",
        outputType: form,
        packageDigest: coldKit.metadata.packPin("furnish-lounge")?.digest,
      });
      expect(edges).toContainEqual({
        from: id("site:" + parent),
        to: id("site:" + item),
        relation: "site:servedBy",
      });

      const floor = stock(mesh, parent, (part) => part === "cell.core.floor.deck");
      const feet = stock(mesh, item, (part) => part.startsWith("leg.body."));
      expect(feet.names.size).toBe(4);
      expect(feet.low[1]).toBeCloseTo(floor.high[1], 5);
      for (const axis of [0, 2] as const) {
        expect(feet.low[axis]).toBeGreaterThanOrEqual(floor.low[axis]);
        expect(feet.high[axis]).toBeLessThanOrEqual(floor.high[axis]);
      }
      const envelope = mesh.owners.find(({ id }) => id === item)?.bounds;
      assert(envelope);
      const width = Math.max(envelope.max[0] - envelope.min[0], envelope.max[2] - envelope.min[2]);
      if (seats === 4) expect(width).toBeGreaterThan(plan.cellSize);
      else expect(width).toBeLessThan(plan.cellSize);
      const cushions = stock(mesh, item, (part) => /^seat\.\d+$/u.test(part));
      expect(cushions.names).toEqual(
        new Set(Array.from({ length: seats }, (_, i) => "seat." + String(i))),
      );
      const { low, high, rgb } = stock(mesh, item, (part) => part === "seat.0");
      assert(rgb);
      colors.push(rgb);
      const all = mesh.batches.reduce(
        (sum, b) =>
          sum +
          b.parts
            .filter((range) => range.owner === item)
            .reduce((n, range) => n + range.faceCount, 0),
        0,
      );
      if (detail === "near") nearCounts.set(item, all);
      else expect(all).toBeLessThan(Number(nearCounts.get(item)) / 2);
      const x = middle(low[0], high[0]),
        z = middle(low[2], high[2]);
      probes.push({
        owner: item,
        parent,
        from: [x, high[1] + 0.035, z],
        to: [x, high[1] - 0.08, z],
      });
    }
    expect(colors[0]).not.toEqual(colors[1]);
    if (detail === "far") continue;
    const surfaces = await readSiteSurfaces(mesh, plan, signal);
    assert(surfaces);
    const ground = cold.read().byType("site:Surface", undefined, 2);
    assert(ground.length === 1 && ground[0]);
    const groundOwner = ground[0].id;
    const bodies = surfaces.contacts.map((contact) => ({
      owner: contact.owner === null ? groundOwner : id("site:" + contact.owner),
      contact,
    }));
    expect(bodies).toHaveLength(plan.placed.length + 1);
    // Site uses a centred local chart. Bind the whole measured near contact
    // census, including terrain, without claiming a subset covers other rooms.
    const half = (plan.cellSize * plan.size) / 2;
    await withNativeContacts(
      {
        frame: id("lounge:local-floor"),
        covered: {
          min: [-half, mesh.bounds.min[1] - 0.1, -half],
          max: [half, mesh.bounds.max[1] + 0.1, half],
        },
        profile: { radius: 0.25, height: 1.7, maxDistance: 2, endpointError: 0.0008 },
        bodies,
      },
      ({ ray }) => {
        for (const probe of probes) {
          expect(surfaces.inspect(probe.from, [0, -1, 0], 0.12)).toMatchObject({
            owner: probe.owner,
            part: "seat.0",
          });
          const physical = ray(probe.from, probe.to);
          expect(physical, canonicalJson({ probe, physical })).toMatchObject({
            kind: "Hit",
            owner: id("site:" + probe.owner),
          });
        }
      },
    );
  }
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  expect(journal.captureRootCheckpoint()).toEqual(saved);
}, 35_000);

it("preserves an exact sofa type instead of silently substituting the compact eligible seat", async () => {
  const parent = {
    id: "loft",
    form: "built:Housing",
    uses: ["built:use.Habitable"],
    pin: [8, 9],
  } as const;
  const link = { kind: "servedBy", from: parent.id, to: "rest-seat" } as const;
  const open = { id: "rest-seat", form: "rest", style: modern } as const;
  const compact = await generate("compact", 66271, {
    ...site,
    items: [parent, open],
    links: [link],
  });
  assert(compact.result.kind === "Committed", canonicalJson(compact.result));
  const recovered = await restoreSite(compact.journal, undefined, compact.kit);
  const seat = recovered.plan.placed.find(({ id }) => id === open.id);
  assert(seat?.bay?.owner === parent.id);
  expect(seat.form).not.toBe(form);
  const [x, z] = seat.at;
  const exactArea = { ...open, pin: seat.at, region: [x, z, x, z] as const };
  const allowed = await generate("compact-fit", 66271, {
    ...site,
    items: [parent, exactArea],
    links: [link],
  });
  expect(allowed.result, canonicalJson(allowed.result)).toMatchObject({ kind: "Committed" });
  const bounded = await restoreSite(allowed.journal, undefined, allowed.kit);
  const actual = bounded.plan.placed.find(({ id }) => id === open.id);
  expect(actual).toMatchObject({ at: [x, z], region: [x, z, x, z], bay: { owner: parent.id } });
  expect(actual?.form).not.toBe(form);
  const denied = await generate("exact-sofa", 66271, {
    ...site,
    items: [parent, { ...exactArea, form }],
    links: [link],
  });
  expect(denied.result).toMatchObject({ kind: "Unresolved" });
  expect(denied.journal.head()).toBe(denied.initial.head);
  expect(denied.journal.read()).toBe(denied.initial.view);
  expect(denied.journal.batches(undefined, 1)).toEqual([]);
  expect(denied.journal.commandReceipts(undefined, 1)).toEqual([]);
  const retained = await installSiteProviders([tabletopFurniture, dwelling]);
  expect(retained.metadata.lock).not.toBe(denied.kit.metadata.lock);
  expect(retained.stock.form(form)).toBeUndefined();
  expect(retained.metadata.packPin("furnish")).toEqual(denied.kit.metadata.packPin("furnish"));
}, 38_000);

it("retains real four-foot support at both detail tiers across crossed style axes", async () => {
  const kit = await installed;
  const row = kit.stock.form(form);
  assert(row?.parcel);
  const read = nativeGroundFixture(row);
  assert(read);
  for (const period of [0, 0.53, 1]) {
    for (const richness of [0, 0.37, 1]) {
      const style = { period, richness, hue: 19 + Math.round(310 * richness) };
      // This enrolled reader measures the indexed sole triangles for all
      // required ports before returning the native construction.
      const near = read(style, 19587, 1);
      const far = read(style, 19587, 2);
      expect(near.construction.supports).toHaveLength(4);
      expect(near.construction.supports.map((p) => p.pose.position[1])).toEqual([0, 0, 0, 0]);
      expect(far.construction.supports).toEqual(near.construction.supports);
      expect(far.construction.colliders).toEqual(near.construction.colliders);
      for (const output of [near, far]) {
        let x = 0,
          z = 0;
        for (const { positions } of output.geometry)
          for (let i = 0; i < positions.length; i += 3) {
            x = Math.max(x, Math.abs(Number(positions[i])));
            z = Math.max(z, Math.abs(Number(positions[i + 2])));
          }
        expect(x).toBeLessThan(row.parcel.widthM / 2);
        expect(z).toBeLessThan(row.parcel.depthM / 2);
      }
      const faces = (stock: typeof near) =>
        stock.geometry.reduce((sum, batch) => sum + batch.indices.length / 3, 0);
      expect(faces(far)).toBeLessThan(faces(near) / 2);
    }
  }
});
