import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  LIMITS,
  createResolver,
  openVectorGeneration,
  type Asset,
  type Instance,
  type Lod,
  type Page,
  type PageResult,
  type ResolveRequest,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket, streetFrontFits } from "../../../apps/client/generation/packet";
import type { PacketSky } from "../../../apps/client/generation/packet";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { intersects } from "../../../apps/client/generation/window";
import { skyFor } from "@scenurgy/generation-pack/sky";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { standAt } from "../../../apps/client/games/city/walk";
// eslint-disable-next-line no-restricted-imports -- Reproduce the exact production supplier cohort, not a copied hash.
import { dice } from "../../../asset-packs/generation/core/geometry";
// eslint-disable-next-line no-restricted-imports -- Exercise the real two-slab allocator at a ceiling the public World contract cannot set.
import { streetFronts } from "../../../asset-packs/generation/core/street-fronts";
// eslint-disable-next-line no-restricted-imports -- Name the native signed parcel without duplicating its internal ID encoding.
import { address } from "../../../asset-packs/generation/urban/metric";

const site = { x: -1, z: 0 };
const apartmentId = address("~auto:0:0:region", "parcel", -3, -1, "e", 1);

function city(suffix: string) {
  const match = russiaWorldExamples.find((x) => x.name.endsWith(suffix));
  if (!match) throw Error("Missing authored city " + suffix);
  return match.map;
}

/** @param value - Complete native data, including its material, metadata and buffers.
 * @returns Stable own-attribute fingerprint; buffer layout need not match for equal values. */
function fingerprint(value: unknown) {
  const hash = createHash("sha256");
  function visit(o: unknown) {
    if (ArrayBuffer.isView(o)) {
      hash
        .update(o.constructor.name)
        .update(String(o.byteLength))
        .update(new Uint8Array(o.buffer, o.byteOffset, o.byteLength));
    } else if (o && typeof o === "object") {
      hash.update(Array.isArray(o) ? "[" : "{");
      for (const [k, v] of Object.entries(o).sort(([a], [b]) => a.localeCompare(b))) {
        hash.update(JSON.stringify(k));
        visit(v);
      }
      hash.update(Array.isArray(o) ? "]" : "}");
    } else hash.update(String(JSON.stringify(o)));
  }
  visit(value);
  return hash.digest("hex");
}
function backing(items: readonly Instance[]) {
  const buffers = new Set<ArrayBufferLike>();
  function visit(value: unknown) {
    if (ArrayBuffer.isView(value)) buffers.add(value.buffer);
    else if (value && typeof value === "object") for (const v of Object.values(value)) visit(v);
  }
  for (const item of items) visit(item.meshes);
  return [...buffers].reduce((n, b) => n + b.byteLength, 0);
}

const detail = (i: Instance) =>
  i.meshes.some((m) => m.surfaces?.some((s) => s.part.includes(".wall.street.")));

/** Local tests supply exactly the same complete wire admission as the
 * production port; map data cannot serialize or select this callback. */
function wireJob<T extends { page: Page; lod: Lod }>(job: T, sky?: PacketSky) {
  const stamp = { epoch: 1, revision: 1, page: job.page, lod: job.lod };
  return {
    ...job,
    admitStreetFront: (base: PageResult, next: PageResult) =>
      streetFrontFits(
        { stamp, result: base, elapsedMs: 0, ...(sky && { sky }) },
        { stamp, result: next, elapsedMs: 0, ...(sky && { sky }) },
      ),
  };
}

function admitted(result: PageResult, lod: Lod, sky?: PacketSky) {
  const stamp = { epoch: 1, revision: 1, page: result.page, lod };
  expect(result.issues).toEqual([]);
  const outgoing = structuredClone(
    readPacket({ stamp, result, elapsedMs: 0, ...(sky && { sky }) }, stamp),
  );
  prepareChannels(outgoing);
  return packetBytes(outgoing);
}

/** @param before - Exact switched-off page. @param after - Same request, optional facade on.
 * @returns Number of enhanced houses, while all other placements remain byte-for-byte identical. */
function compare(before: PageResult, after: PageResult) {
  expect(after.page).toEqual(before.page);
  expect(after.bounds).toEqual(before.bounds);
  expect(after.dependencies).toEqual(before.dependencies);
  expect(after.instances.map((i) => i.id)).toEqual(before.instances.map((i) => i.id));
  let changed = 0;
  for (const [k, item] of after.instances.entries()) {
    const source = before.instances[k];
    if (!source) throw Error("Lost original site");
    if (!detail(item)) {
      expect(fingerprint(item)).toBe(fingerprint(source));
      continue;
    }
    const { meshes, ...placed } = item;
    const { meshes: old, ...oldPlaced } = source;
    expect(placed).toEqual(oldPlaced);
    expect(item.providerId).toBe("russia.brezhnevka");
    expect(detail(source)).toBe(false);
    expect(
      meshes.reduce((n, m) => n + m.indices.length, 0) -
        old.reduce((n, m) => n + m.indices.length, 0),
    ).toBeLessThanOrEqual(192 * 3);
    const ordinary = [...obstacles(source, new WeakMap())].filter(Boolean);
    const refined = [...obstacles(item, new WeakMap())].filter(Boolean);
    expect(refined).toEqual(ordinary);
    changed++;
  }
  return changed;
}

describe("local street-front detail is a bounded presentation lease", () => {
  it("uses compact front cuts for Near/Mid only; preserves Far and cropped owner output", async () => {
    const map = city("Seeded market town");
    const stock = openVectorGeneration(map, { brezhnevkaStreetRelief: false });
    const publicPage = openVectorGeneration(map);
    for (const lod of [0, 1, 2] as const) {
      const job = { page: site, lod };
      const before = await stock.page(job),
        after = await publicPage.page(wireJob(job));
      const n = compare(before, after);
      expect(admitted(before, lod)).toBeLessThanOrEqual(LIMITS.pageBytes);
      expect(admitted(after, lod)).toBeLessThanOrEqual(LIMITS.pageBytes);
      expect(n).toBe(lod < 2 ? 1 : 0);
      if (lod === 1) {
        const point = {
          x: -115.9826964764287,
          z: 62.55406772819929,
          y: 5.83,
          yaw: 2.1922282747606308,
        };
        const oldGround = new ResidentGround({
          center: site,
          radius: 0,
          instances: before.instances,
        });
        const improved = new ResidentGround({
          center: site,
          radius: 0,
          instances: after.instances,
        });
        const oldFit = standAt(oldGround, point),
          newFit = standAt(improved, point);
        expect(oldFit?.y).toBeCloseTo(5.83, 5);
        expect(newFit).toEqual(oldFit);
        expect(improved.stats.blocks).toBe(oldGround.stats.blocks);
        expect(after.instances.find((i) => i.id === apartmentId)).toBeDefined();
      }
    }
    const clip = {
      page: site,
      lod: 1 as const,
      crop: { min: { x: -125, z: 35 }, max: { x: -90, z: 110 } },
    };
    expect(compare(await stock.page(clip), await publicPage.page(wireJob(clip)))).toBe(0);
  }, 45_000);

  it("retains complete seam-crossing stock in either arrival order", async () => {
    const map = city("Seeded market town"),
      west = { x: -2, z: 0 };
    const request = wireJob({ page: site, lod: 0 as const });
    const leftFirst = openVectorGeneration(map),
      rightFirst = openVectorGeneration(map);
    const a = await leftFirst.page(request);
    await leftFirst.page(wireJob({ page: west, lod: 1 as const }));
    await rightFirst.page(wireJob({ page: west, lod: 1 as const }));
    const b = await rightFirst.page(request);
    expect(fingerprint(a)).toBe(fingerprint(b));
    const item = a.instances.find((i) => i.id === apartmentId);
    if (!item || !detail(item)) throw Error("Missing the complete closed signed apartment");
    let low = Infinity,
      high = -Infinity;
    for (const m of item.meshes)
      for (let k = 0; k < m.positions.length; k += 3) {
        const x =
          item.at.x +
          Number(m.positions[k]) * Math.cos(item.yaw) +
          Number(m.positions[k + 2]) * Math.sin(item.yaw);
        low = Math.min(low, x);
        high = Math.max(high, x);
      }
    expect(low).toBeLessThan(-128.2);
    expect(high).toBeGreaterThan(-127.8);
    const crop = { min: { x: -138, z: 51 }, max: { x: -128, z: 82 } };
    const cropped = await leftFirst.page(wireJob({ page: site, lod: 1 as const, crop }));
    const mirrored = await rightFirst.page(wireJob({ page: site, lod: 1 as const, crop }));
    const bodies = cropped.instances.filter((i) => i.id === item.id && intersects(i, crop));
    expect(fingerprint(cropped)).toBe(fingerprint(mirrored));
    expect(bodies).toHaveLength(1);
    const body = bodies[0];
    if (!body) throw Error("Missing complete west-side apartment instance");
    const uncropped = await leftFirst.page({ page: site, lod: 1 });
    const canonical = uncropped.instances.find((i) => i.id === item.id);
    expect(detail(body)).toBe(false);
    expect(fingerprint(body)).toBe(fingerprint(canonical));
    const omitted = await rightFirst.page({ page: site, lod: 0 });
    expect(detail(omitted.instances.find((i) => i.id === item.id) ?? item)).toBe(false);
  }, 45_000);

  it("leaves manually authored houses and cancellation on the original route", async () => {
    const base = city("Seeded market town");
    const map = {
      ...base,
      context: { ...base.context, density: 0 },
      features: [
        {
          kind: "point",
          role: "object",
          id: "Exact-builder",
          at: { x: -90, z: 100 },
          yaw: Math.PI / 2,
          context: { region: "russia", era: "modern" },
          need: {
            classId: "apartment",
            providerId: "russia.brezhnevka",
            params: { sections: 1, bays: 2, floors: 7, plinth: 0.6, stagger: 0 },
          },
        },
      ],
    } as const;
    const before = openVectorGeneration(map, { brezhnevkaStreetRelief: false });
    const after = openVectorGeneration(map);
    const req = { page: site, lod: 0 as const };
    const saved = await before.page(req),
      live = await after.page(wireJob(req));
    expect(live.instances.find((i) => i.source === "Exact-builder")?.providerId).toBe(
      "russia.brezhnevka",
    );
    expect(compare(saved, live)).toBe(0);
    const abort = new AbortController();
    abort.abort();
    const cancelled = await after.page(req, abort.signal);
    expect(cancelled.instances).toEqual([]);
    expect(cancelled.issues[0]?.code).toBe("cancelled");
  }, 30_000);

  it("falls back atomically when the real two-slab result exceeds a tight transfer ceiling", async () => {
    const map = city("Seeded panel estates");
    const world = openVectorGeneration(map, { brezhnevkaStreetRelief: false });
    const page = await world.page({ page: site, lod: 0 });
    const overlay = streetFronts();
    const resolver = createResolver([], { domain: "exterior" });
    const verified: { item: Instance; request: ResolveRequest; native: Asset }[] = [];
    for (const item of page.instances.filter(
      (x) => x.providerId === "russia.brezhnevka" && x.source,
    )) {
      const cohort = Math.floor(dice(map.seed, item.id + ":supplier") * 9);
      const seed = Math.floor(
        dice(map.seed, String(item.source) + ":apartment:" + String(cohort)) * 0x7fffffff,
      );
      if (!item.params) throw Error("Missing selected recipe");
      const request: ResolveRequest = {
        id: item.id,
        classId: item.classId,
        providerId: item.providerId,
        seed,
        lod: 0,
        params: item.params,
        context: { region: "russia", era: "modern" },
        frontage: "private",
      };
      const { asset } = await resolver(request);
      if (!asset) throw Error("Real stock resolution failed");
      expect(fingerprint(asset.meshes)).toBe(fingerprint(item.meshes));
      verified.push({ item, request, native: asset });
      overlay.nominate(item, request, asset);
    }
    expect(verified).toHaveLength(2);
    const base = backing(page.instances),
      enabled = await overlay.apply(page, backing, LIMITS.pageBytes);
    expect(compare(page, enabled)).toBe(2);
    const growth = backing(enabled.instances) - base;
    expect(growth).toBeGreaterThan(1024);
    expect(await overlay.apply(page, backing, base + growth - 1)).toBe(page);
    expect(await overlay.apply(page, backing, base + growth)).toEqual(enabled);
    const cancelled = new AbortController();
    cancelled.abort();
    expect(await overlay.apply(page, backing, LIMITS.pageBytes, cancelled.signal)).toBe(page);
  }, 30_000);

  it("keeps all packet/placement invariants on the current worst signed city pages", async () => {
    const a = { x: 0, z: 0 },
      b = { x: 0, z: -1 },
      c = { x: 1, z: 0 },
      d = { x: 0, z: 1 };
    const sweep: readonly { label: string; pages: readonly Page[] }[] = [
      { label: "Seeded market town", pages: [a, site] },
      { label: "Seeded panel estates", pages: [site, { x: -1, z: -1 }, a] },
      { label: "Russian city · River town", pages: [site, a] },
      { label: "Capital avenue", pages: [a, site, c, d] },
      { label: "Metropolitan sports esplanade", pages: [a, b] },
    ];
    let max = { bytes: 0, a: 0, label: "", page: a },
      delta = 0,
      changed = 0,
      count = 0;
    for (const sample of sweep) {
      const map = city(sample.label),
        off = openVectorGeneration(map, { brezhnevkaStreetRelief: false }),
        on = openVectorGeneration(map);
      const sky = await skyFor(map.seed, 13, 0);
      let totalOff = 0,
        totalOn = 0;
      for (const page of sample.pages) {
        const req = { page, lod: 0 as const };
        const before = await off.page(req),
          after = await on.page(wireJob(req, sky));
        changed += compare(before, after);
        count++;
        const x = admitted(before, 0, sky),
          y = admitted(after, 0, sky);
        totalOff += x;
        totalOn += y;
        if (y > max.bytes) max = { bytes: y, a: x, label: sample.label, page };
        delta = Math.max(delta, y - x);
        console.log(
          "STREET_FRONT_COST",
          JSON.stringify({ name: sample.label, page, before: x, after: y, delta: y - x }),
        );
      }
      expect(totalOff).toBeLessThan(LIMITS.residentBytes);
      expect(totalOn).toBeLessThan(LIMITS.residentBytes);
    }
    expect(count).toBe(13);
    expect(changed).toBeGreaterThanOrEqual(2);
    console.log("STREET_FRONT_WORLD", JSON.stringify({ max, delta, changed, count }));
    expect(delta).toBeLessThanOrEqual(48 * 1024);
  }, 120_000);
});
