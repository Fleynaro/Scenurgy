import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { examples } from "../../apps/client/generation/examples";
import { visiblePages } from "../../apps/client/generation/window";

// Intercept calls, not source text. The original functions still run; keep only
// scalar totals, never mock call histories that would pin geometry across pages.
const meter = vi.hoisted(() => {
  let active;
  function add(group, start) {
    const item = (active[group] ??= { calls: 0, ms: 0 });
    item.ms += performance.now() - start;
    item.calls++;
  }
  return {
    set: (sample) => {
      active = sample;
    },
    // This probe is serial: no pending coalesced requests or cancellation.
    // Count a miss only when the resolver actually has to invoke the provider registry.
    cache: (create) => () => {
      let retained = 0,
        live = 0;
      const resident = create((event, bytes, count) => {
        retained = bytes;
        live = count;
        if (!active) return;
        const m = active.cache;
        m[event]++;
        m.residentBytes = bytes;
        m.entries = count;
        m.peakBytes = Math.max(m.peakBytes, bytes);
        m.peakEntries = Math.max(m.peakEntries, count);
      });
      return async (key, request, resolve) => {
        if (!active) return resident(key, request, resolve);
        const sample = active.cache;
        if (!sample.keys.size) {
          sample.peakBytes = sample.residentBytes = retained;
          sample.peakEntries = sample.entries = live;
        }
        sample.keys.add(key);
        let built = false;
        const start = performance.now();
        const result = await resident(key, request, (r) => {
          built = true;
          return resolve(r);
        });
        const elapsed = performance.now() - start;
        if (built) {
          sample.misses++;
          sample.missMs += elapsed;
          sample.byClass[request.classId] = (sample.byClass[request.classId] ?? 0) + 1;
        } else sample.hits++;
        return result;
      };
    },
    layout:
      (name, original) =>
      (...args) => {
        if (!active) return original(...args);
        const start = performance.now();
        const result = original(...args);
        add(name, start);
        return result;
      },
    fill:
      (original) =>
      (input, ...args) => {
        if (!active) return original(input, ...args);
        // Only lot-stock resolution. Roads and the outer plan stay in their
        // own phase; fallback attempts and template hits all incur real cost.
        const resolve = async (request) => {
          const start = performance.now();
          const result = await input.resolve(request);
          add("stock:" + request.classId, start);
          return result;
        };
        return original({ ...input, resolve }, ...args);
      },
  };
});
vi.mock("../../asset-packs/generation/resolver/cache", async (load) => {
  const actual = await load();
  return { ...actual, templateCache: meter.cache(actual.templateCache) };
});
vi.mock("../../asset-packs/generation/urban/network", async (load) => {
  const actual = await load();
  return { ...actual, streets: meter.layout("streets", actual.streets) };
});
vi.mock("../../asset-packs/generation/urban/frontage", async (load) => {
  const actual = await load();
  return { ...actual, frontages: meter.layout("frontages", actual.frontages) };
});
vi.mock("../../asset-packs/generation/urban/infill", async (load) => {
  const actual = await load();
  return { ...actual, infill: meter.fill(actual.infill) };
});

const addresses = visiblePages({ x: 4, z: -1 }, 1);
async function windowProbe(session) {
  let count = 0;
  let urban = 0;
  const digest = createHash("sha256");
  for (const page of addresses) {
    let prior = performance.now();
    const result = await session.page({ page, lod: 2 }, undefined, (stage) => {
      const now = performance.now();
      if (stage === "urban") urban += now - prior;
      prior = now;
    });
    expect(result.issues).toEqual([]);
    // Outside the timed stage. Not a material or pixel checksum.
    for (const item of result.instances) {
      count++;
      digest.update(JSON.stringify([page, item.id, item.at, item.yaw]));
      for (const part of item.meshes) {
        digest.update(JSON.stringify([part.part, part.positions.length, part.indices.length]));
        digest.update(part.positions).update(part.indices);
      }
    }
  }
  return { count, hash: digest.digest("hex"), urban };
}

test("profile the native Metropolis second window without changing its geometry", async () => {
  const { map } = examples.find(({ name }) => name === "Metropolis");
  expect(map.seed).toBe(321);
  const session = openVectorGeneration(map);
  const rows = [];
  for (const pass of ["first", "repeat-1", "repeat-2"]) {
    const sample = Object.create(null);
    sample.cache = {
      keys: new Set(),
      byClass: Object.create(null),
      hits: 0,
      misses: 0,
      missMs: 0,
      admit: 0,
      evict: 0,
      detached: 0,
      peakBytes: 0,
      peakEntries: 0,
    };
    meter.set(sample);
    const result = await windowProbe(session).finally(() => meter.set(undefined));
    expect(sample.streets.calls).toBe(9);
    expect(sample.frontages.calls).toBe(9);
    const stock = Object.entries(sample)
      .filter(([key]) => key.startsWith("stock:"))
      .sort(([, a], [, b]) => b.ms - a.ms);
    expect(stock.length).toBeGreaterThan(0);
    const stockMs = stock.reduce((total, [, item]) => total + item.ms, 0);
    const { keys, ...cache } = sample.cache;
    expect(cache.hits + cache.misses).toBeGreaterThan(0);
    expect(cache.detached).toBe(0);
    expect(cache.peakBytes).toBeLessThanOrEqual(16 * 1024 * 1024);
    expect(cache.peakEntries).toBeLessThanOrEqual(256);
    rows.push({
      cache: { ...cache, distinct: keys.size },
      pass,
      ...result,
      streets: sample.streets.ms,
      frontages: sample.frontages.ms,
      stockMs,
      stock: Object.fromEntries(stock),
    });
  }
  const reference = await windowProbe(openVectorGeneration(map));
  expect(reference.count).toBeGreaterThan(0);
  for (const row of rows) {
    expect(row.count).toBe(reference.count);
    expect(row.hash).toBe(reference.hash);
    console.log("NATIVE", JSON.stringify(row));
  }
});
