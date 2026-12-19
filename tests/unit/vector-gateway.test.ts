import { afterEach, describe, expect, it } from "vitest";
import { LIMITS, pageBounds, sectorBounds, apronBounds } from "@scenurgy/generation-pack/authoring";
import type { Instance, Page } from "@scenurgy/generation-pack";
import type { ComputeWorkerPort } from "../../apps/client/compute/compute-pool";
import type { PageWork } from "../../apps/client/generation/generation.worker";
import { VectorGateway, WindowCapacityIssue, type WindowRequest } from "../../apps/client/generation/gateway";
import { readPacket, PAGE_BYTE_BUDGET_MESSAGE, type Packet, type Stamp } from "../../apps/client/generation/packet";
import { survey } from "../../apps/client/generation/horizon";
import { horizonEntryPreview } from "../../apps/client/generation/entry-preview";
import {
  intersects,
  pageKey,
  visiblePages,
  windowBounds,
} from "../../apps/client/generation/window";

const request: WindowRequest = {
  map: { version: 1, mode: "exterior", seed: 1247, features: [] },
  center: { x: -2, z: 1 },
  radius: 1,
  lod: 2,
  hour: 9,
};
const quiet = () => undefined;

function tile(page: Page, positions = new Float32Array([1, 0, 1, 1, 0, 2, 2, 0, 1])): Instance {
  return {
    id: pageKey(page),
    providerId: "fixture.paving",
    classId: "paving",
    at: { ...pageBounds(page).min, y: 0 },
    yaw: 0,
    meshes: [
      {
        part: "surface",
        material: "concrete",
        color: [0.6, 0.7, 0.8],
        positions,
        indices: new Uint16Array([0, 1, 2]),
      },
    ],
  };
}

function reply({ stamp, sky }: PageWork, dependencies: readonly Page[] = []): Packet {
  const { page } = stamp;
  if (stamp.apron) {
    const bounds = apronBounds(page, stamp.apron);
    const item = tile(page);
    const surface = {
      ...item,
      providerId: "generation:apron",
      classId: "survey",
      at: { ...bounds.min, y: 0 },
      meshes: item.meshes.map((m) => ({ ...m, part: "terrain" })),
    };
    return {
      stamp,
      elapsedMs: 2,
      result: { version: 1, page, bounds, instances: [surface], dependencies: [], issues: [] },
    };
  }
  if (stamp.horizon) {
    const instances = [0, 1, 2, 3].map((i) => {
      const item = tile({ x: page.x + Math.floor(i / 2), z: page.z + (i % 2) });
      return {
        ...item,
        providerId: "generation:horizon",
        classId: "survey",
        meshes: item.meshes.map((m) => ({ ...m, part: "terrain" })),
      };
    });
    return {
      stamp,
      elapsedMs: 2,
      result: {
        version: 1,
        page,
        bounds: sectorBounds(page),
        instances,
        dependencies: [],
        issues: [],
      },
    };
  }
  return {
    stamp,
    elapsedMs: 2,
    result: {
      version: 1,
      page,
      bounds: pageBounds(page),
      instances: sky?.only ? [] : [tile(page)],
      dependencies,
      issues: [],
    },
    ...(sky && {
      sky: { sun: { x: 0, y: 1, z: 0 }, intensity: sky.hour, color: [1, 1, 1], stars: [] },
    }),
  };
}

const gateways: VectorGateway[] = [];
afterEach(() => {
  for (const g of gateways.splice(0)) g.dispose();
});

/** Keep the real ComputePool, decoder, clock, request stamps and cache. Only
 * replace the Worker endpoint so test ordering never depends on sleeps. */
function transport(
  workers: 1 | 2,
  produce: (work: PageWork) => Packet = reply,
  invert = false,
  horizonEntries = false,
) {
  const sent: PageWork[] = [],
    delivered: number[] = [],
    cancelled: number[] = [];
  let retired = 0;
  let first: (() => void) | undefined;
  const launch = (): ComputeWorkerPort => {
    let receive: (value: unknown) => void;
    return {
      listen(listener) {
        receive = listener;
      },
      dispose() {
        retired++;
      },
      send(command) {
        const { id } = command;
        if (command.kind === "compute.cancel") {
          cancelled.push(id);
          return;
        }
        const work = structuredClone(command.input) as PageWork;
        sent.push(work);
        const deliver = () => {
          delivered.push(id);
          receive({ kind: "compute.completed", version: 1, id, output: produce(work) });
        };
        if (invert && sent.length === 1) first = deliver;
        else {
          queueMicrotask(deliver);
          if (first) {
            queueMicrotask(first);
            first = undefined;
          }
        }
      },
    };
  };
  const gateway = new VectorGateway(
    workers,
    launch,
    horizonEntries ? { horizonEntries: true } : {},
  );
  gateways.push(gateway);
  return { gateway, sent, delivered, cancelled, retired: () => retired };
}

/** @param work - The exact signed job that the real Worker would refuse.
 * @param message - One diagnostic, reserved for the explicit negative cases.
 * @returns A validated empty response with no sky, partial draws or dependencies. */
function observerRefusal(work: PageWork, message = PAGE_BYTE_BUDGET_MESSAGE): Packet {
  const { stamp } = work;
  const { page } = stamp;
  const bounds = pageBounds(page);
  return {
    stamp,
    elapsedMs: 2,
    result: { version: 1, page, bounds, instances: [], dependencies: [],
      issues: [{ code: "budget", message, bounds }] },
  };
}

describe("Signed single-page flight Near → Mid", () => {
  const detail: WindowRequest = { ...request, radius: 0, lod: 0, horizon: 0 };
  const flight = { allowObserverMidFallback: true } as const;

  it("tries one real Mid response in the same epoch and uses Mid dependencies, then regains Near", async () => {
    const owner = { x: -1, z: 1 };
    const { gateway, sent } = transport(1, (work) => {
      if (pageKey(work.stamp.page) !== pageKey(detail.center)) return reply(work);
      if (work.stamp.lod === 0) return observerRefusal(work);
      const packet = reply(work, [owner]);
      return {
        ...packet,
        result: { ...packet.result, instances: packet.result.instances.map(i => ({
          ...i, meshes: i.meshes.map(m=>({ ...m, part: "genuine-mid" })),
        })) },
      };
    });
    const got = await gateway.generate(detail, quiet, flight);
    expect(got).toMatchObject({ lod: 1, requestedLod: 0, center: detail.center, horizon: 0 });
    expect(got.instances[0]?.meshes[0]?.part).toBe("genuine-mid");
    expect(got.stats.owners).toBe(1);
    expect(sent.map(w=>[w.stamp.page,w.stamp.lod,!!w.crop])).toEqual([
      [detail.center,0,false],[detail.center,1,false],[owner,1,true],
    ]);
    expect(sent.every(w=>w.stamp.epoch===got.stats.epoch&&w.stamp.revision===got.stats.revision)).toBe(true);
    expect(sent[1]?.sky).toEqual({seed:detail.map.seed,hour:detail.hour,only:false});
    const next = await gateway.generate({ ...detail, center: { x: 4, z: -3 } }, quiet, flight);
    expect(next.lod).toBe(0);
    expect(next.requestedLod).toBeUndefined();
    expect(next.stats.revision).toBe(got.stats.revision);
    expect(next.stats.epoch).toBe(got.stats.epoch + 1);
  });

  it("does not apply the fallback to manual Generate, wider/horizon windows or other diagnostics", async () => {
    for (const [q, policy, message] of [
      [detail, {}, PAGE_BYTE_BUDGET_MESSAGE],
      [{ ...detail, horizon: 3 } as const, flight, PAGE_BYTE_BUDGET_MESSAGE],
      [{ ...detail, radius: 1 } as const, flight, PAGE_BYTE_BUDGET_MESSAGE],
      [detail, flight, "The visible set exceeds the resident byte limit."],
    ] as const) {
      const t = transport(1, w => observerRefusal(w,message));
      await expect(t.gateway.generate(q,quiet,policy)).rejects.toThrow(message);
      expect(t.sent.map(w=>w.stamp.lod)).toEqual([0]);
    }

    const wrong = transport(1, w => {
      const packet=observerRefusal(w);
      return { ...packet, stamp: { ...packet.stamp, epoch: packet.stamp.epoch + 1 } };
    });
    await expect(wrong.gateway.generate(detail,quiet,flight)).rejects.toThrow(/invalid compute result/iu);
    expect(wrong.sent.map(w=>w.stamp.lod)).toEqual([0]);
  });

  it("keeps a second failure as a refusal rather than retrying or leaking its partial data", async () => {
    const t = transport(1, w => observerRefusal(w));
    await expect(t.gateway.generate(detail,quiet,flight)).rejects.toThrow(PAGE_BYTE_BUDGET_MESSAGE);
    expect(t.sent.map(w=>w.stamp.lod)).toEqual([0,1]);
  });

  it("does not issue a fallback after the observer withdraws at the progress boundary", async () => {
    const t=transport(1, w=>observerRefusal(w));
    const stop=(message: string) => {
      if(message.startsWith("Near exceeded")) t.gateway.cancel();
    };
    await expect(t.gateway.generate(detail,stop,flight)).rejects.toMatchObject({name:"AbortError"});
    expect(t.sent.map(w=>w.stamp.lod)).toEqual([0]);
  });

  it("discards a late Mid when the current request is cancelled while that worker is in flight", async () => {
    const t=transport(1, w=>{
      if (pageKey(w.stamp.page)!==pageKey(detail.center)) return reply(w);
      if (w.stamp.lod===0) return observerRefusal(w);
      t.gateway.cancel();
      return reply(w);
    });
    await expect(t.gateway.generate(detail,quiet,flight)).rejects.toMatchObject({name:"AbortError"});
    expect(t.sent.map(w=>w.stamp.lod)).toEqual([0,1]);
    expect(t.cancelled.length).toBe(1);
    const valid=await t.gateway.generate({...detail,center:{x:1,z:0}},quiet,flight);
    expect(valid.lod).toBe(0);
    expect(valid.instances.map(i=>i.id)).toEqual(["1:0"]);
  });
});

describe("Immutable Horizon entry preview preference", () => {
  it("only accepts a single explicit value of 1", () => {
    expect(horizonEntryPreview("?horizonEntries=1&view=survey")).toBe(true);
    for (const query of [
      "",
      "?horizonEntries",
      "?horizonEntries=0",
      "?horizonEntries=true",
      "?horizonEntries=2",
      "?horizonEntries=%201",
      "?horizonEntries=1&horizonEntries=1",
      "?horizonEntries=1&horizonEntries=0",
      "?HorizonEntries=1",
    ])
      expect(horizonEntryPreview(query)).toBe(false);
  });

  it("echoes the session choice on serializable work and never admits an opposite stamp", async () => {
    const enabled = transport(1, reply, false, true);
    const disabled = transport(1);
    const q = { ...request, horizon: 3 as const, radius: 0 as const };
    const on = await enabled.gateway.generate(q, quiet);
    const off = await disabled.gateway.generate(q, quiet);
    expect(on.stats.revision).toBe(off.stats.revision);
    expect(on.horizonEntries).toBe(true);
    expect(off.horizonEntries).toBeUndefined();
    expect(enabled.sent.every(({ stamp }) => stamp.horizonEntries === true)).toBe(true);
    expect(enabled.sent.some(({ stamp }) => stamp.horizon)).toBe(true);
    expect(disabled.sent.every(({ stamp }) => stamp.horizonEntries === undefined)).toBe(true);
    const opposite = transport(
      1,
      (work) => {
        const packet = reply(work);
        if (!work.stamp.horizon) return packet;
        const { horizonEntries, ...stamp } = work.stamp;
        expect(horizonEntries).toBe(true);
        return { ...packet, stamp };
      },
      false,
      true,
    );
    await expect(opposite.gateway.generate(q, quiet)).rejects.toThrow(/invalid compute result/iu);
  });

  it("rejects malformed wire values for both scheduled preview modes", () => {
    // Horizon replies own even-addressed 2×2 sectors, not individual page centres.
    const base: Stamp = { epoch: 1, revision: 4, page: { x: -2, z: 0 }, lod: 2, horizon: true };
    const optedIn: Stamp = { ...base, horizonEntries: true };
    for (const expected of [base, optedIn]) {
      const packet = reply({ stamp: expected, map: request.map, trace: {} });
      expect(readPacket(packet, expected, "frame")).toBe(packet);
      const wrongMode = { ...packet, stamp: expected === base ? optedIn : base };
      expect(() => readPacket(wrongMode, expected, "frame")).toThrow(/stale or mismatched job/iu);
      for (const malformed of [false, "true", 1, null]) {
        const wire = { ...packet, stamp: { ...packet.stamp, horizonEntries: malformed } };
        expect(() => readPacket(wire, expected, "frame")).toThrow(/stale or mismatched job/iu);
      }
    }
  });

  it("partitions old and opted-in sector/apron caches on the same revision", async () => {
    const addresses: Stamp[] = [];
    const common = {
      epoch: 1,
      revision: 4,
      center: { x: 0, z: 1 },
      detail: new Set(["0:1"]),
      native: new Set<string>(),
      radius: 3 as const,
      workers: 1,
      available: LIMITS.residentBytes,
      signal: new AbortController().signal,
      progress: quiet,
      load(stamp: Stamp) {
        addresses.push(stamp);
        return Promise.resolve(reply({ stamp, map: request.map, trace: {} }));
      },
    };
    const legacy = await survey({ ...common, cache: new Map<string, Packet>() });
    expect(addresses.length).toBe(legacy.stats.sectors + 1);
    addresses.length = 0;
    const optIn = await survey({ ...common, cache: legacy.packets, horizonEntries: true });
    expect(optIn.stats.hits).toBe(0);
    expect(addresses.length).toBe(legacy.stats.sectors + 1);
    expect(addresses.every((s) => s.horizonEntries === true)).toBe(true);
    expect([...optIn.packets.keys()].every((k) => !legacy.packets.has(k))).toBe(true);
    addresses.length = 0;
    const warm = await survey({ ...common, cache: optIn.packets, horizonEntries: true });
    expect(addresses).toHaveLength(0);
    expect(warm.stats.hits).toBe(optIn.stats.sectors);
  });
});

describe("Vector generation window with a scheduled transport", () => {
  it("reuses signed sectors without masking distinct foreground or leaking survey ownership", async () => {
    const { gateway, sent } = transport(2, reply, true);
    const initial = await gateway.generate({ ...request, horizon: 5 }, quiet);
    expect(initial.stats.horizon).toMatchObject({ hits: 0, sectors: 36, cells: 112 });
    expect(initial.instances).toHaveLength(9);
    expect(initial.apron?.providerId).toBe("generation:apron");
    expect(new Set([...initial.instances, ...(initial.surround ?? [])].map((i) => i.id)).size).toBe(
      121,
    );
    const shifted = await gateway.generate(
      { ...request, horizon: 5, center: { x: -1, z: 1 } },
      quiet,
    );
    expect(shifted.stats).toMatchObject({
      cacheHits: 6,
      horizon: { hits: 30, sectors: 36, cells: 112 },
    });
    expect(shifted.surround?.some((item) => initial.surround?.includes(item))).toBe(true);
    const edited = await gateway.generate(
      { ...request, horizon: 5, center: shifted.center, hour: 19, lod: 1 },
      quiet,
    );
    expect(shifted.apron).not.toBe(initial.apron);
    expect(edited.apron).toBe(shifted.apron);
    expect(sent.filter((w) => w.stamp.apron)).toHaveLength(2);
    expect(edited.stats.horizon).toMatchObject({ hits: 36, sectors: 36, cells: 112 });
    expect(sent.filter((j) => j.stamp.horizon)).toHaveLength(42);
    const indoor = await gateway.generate(
      { ...request, horizon: 5, map: { ...request.map, mode: "interior" } },
      quiet,
    );
    expect(indoor.surround).toBeUndefined();
    expect(sent.filter((j) => j.stamp.horizon)).toHaveLength(42);
  });
  it("rejects an incomplete sector and never publishes its pending cache", async () => {
    const { gateway } = transport(1, (work) => {
      const p = reply(work);
      if (!work.stamp.horizon) return p;
      return { ...p, result: { ...p.result, instances: p.result.instances.slice(1) } };
    });
    await gateway.generate(request, quiet);
    await expect(gateway.generate({ ...request, horizon: 3 }, quiet)).rejects.toThrow(
      /invalid compute result/iu,
    );
    expect((await gateway.generate(request, quiet)).stats.cacheHits).toBe(9);
  });
  it("publishes in stable spatial order, resolving a shared cropped owner only once and only one hop", async () => {
    const owners = [
      { x: 7, z: 0 },
      { x: -4, z: 0 },
    ];
    const generate = (work: PageWork) => reply(work, work.crop ? [{ x: 807, z: 0 }] : owners);
    const slow = transport(1, generate);
    const fast = transport(2, generate, true);
    const a = await slow.gateway.generate(request, quiet);
    const b = await fast.gateway.generate(request, quiet);
    expect(fast.delivered.slice(0, 2)).toEqual([2, 1]);
    const query = ({ stamp, crop, sky }: PageWork) => ({ stamp, crop, sky });
    expect(fast.sent.map(query)).toEqual(slow.sent.map(query));
    expect(b.instances).toEqual(a.instances);
    expect(b.instances.map((o) => o.id)).toEqual([
      "-2:1",
      "-3:1",
      "-2:0",
      "-2:2",
      "-1:1",
      "-3:0",
      "-3:2",
      "-1:0",
      "-1:2",
      "-4:0",
      "7:0",
    ]);
    expect(b.stats).toMatchObject({ workers: 2, pages: 9, owners: 2, cacheHits: 0, workerMs: 22 });
    expect(fast.sent.filter((job) => job.sky)).toHaveLength(1);
    expect(fast.sent.filter((job) => job.crop).map((job) => job.crop)).toEqual(
      Array(2).fill({
        min: { x: -384, z: 0 },
        max: { x: 0, z: 384 },
      }),
    );
  });

  it("retains only the last good window, and keys it by revision, LOD, observer and time", async () => {
    const g = transport(2, (work) => {
      const packet = reply(work);
      if (work.stamp.lod !== 0) return packet;
      return {
        ...packet,
        result: {
          ...packet.result,
          instances: [],
          issues: [{ code: "budget", source: "plaza", message: "Too detailed." }],
        },
      };
    });
    const next = (patch: Partial<WindowRequest> = {}) =>
      g.gateway.generate({ ...request, ...patch }, quiet);
    const initial = await next();
    expect((await next()).stats).toMatchObject({
      cacheHits: 9,
      workerMs: 0,
      epoch: 2,
      revision: 1,
    });
    await expect(next({ lod: 0 })).rejects.toMatchObject({
      issues: [{ code: "budget", source: "plaza" }],
    });
    expect((await next()).stats.cacheHits).toBe(9);
    const dusk = await next({ hour: 19 });
    expect(dusk.stats.cacheHits).toBe(9);
    expect(dusk.instances.every((p, index) => p === initial.instances[index])).toBe(true);
    expect(g.sent.at(-1)?.sky).toEqual({ seed: request.map.seed, hour: 19, only: true });
    expect(dusk.sky?.intensity).toBe(19);
    // Neither the old nor new centre needs a geometry rebuild.
    const before = g.sent.length;
    const shifted = await next({ center: { x: -1, z: 1 }, hour: 19 });
    expect(shifted.stats.cacheHits).toBe(6);
    expect(shifted.sky).toBe(dusk.sky);
    expect(g.sent.slice(before)).toHaveLength(3);
    expect(g.sent.slice(before).every((w) => w.sky === undefined)).toBe(true);
    expect((await next({ lod: 1 })).stats.cacheHits).toBe(0);
    expect((await next({ lod: 1, map: { ...request.map, seed: 9246 } })).stats).toMatchObject({
      cacheHits: 0,
      revision: 2,
    });
  });

  it("retires live realms, ignores both late completions and admits the immediate replacement", async () => {
    const g = transport(2);
    const events: string[] = [];
    const old = g.gateway.generate(request, (s) => events.push(s));
    const replacement = g.gateway.generate(
      { ...request, radius: 0, center: { x: 12, z: -8 } },
      quiet,
    );
    await expect(old).rejects.toMatchObject({ name: "AbortError" });
    expect((await replacement).instances.map((o) => o.id)).toEqual(["12:-8"]);
    expect(g.cancelled).toEqual([1, 2]);
    expect(g.retired()).toBe(2);
    expect(g.delivered).toEqual([1, 2, 3]);
    expect(events).toEqual([]);
  });

  it("rejects a fresh transport envelope with a stale generation stamp or missing observer light", async () => {
    const stale = transport(1, (work) => ({ ...reply(work), stamp: { ...work.stamp, epoch: 0 } }));
    await expect(stale.gateway.generate(request, quiet)).rejects.toThrow(
      /invalid compute result/iu,
    );
    const dark = transport(1, (work) => ({
      stamp: work.stamp,
      result: reply(work).result,
      elapsedMs: 1,
    }));
    await expect(dark.gateway.generate(request, quiet)).rejects.toThrow(/light/iu);
    const room = await dark.gateway.generate(
      { ...request, map: { ...request.map, mode: "interior" } },
      quiet,
    );
    expect(room.sky).toBeUndefined();
  });

  it("detects different page packets claiming one instance before a frame can be published", async () => {
    const g = transport(1, (work) => {
      const p = reply(work, work.crop ? [] : [{ x: 8, z: 0 }]);
      return {
        ...p,
        result: { ...p.result, instances: [{ ...tile(work.stamp.page), id: "duplicate" }] },
      };
    });
    await expect(g.gateway.generate({ ...request, radius: 0 }, quiet)).rejects.toMatchObject({
      issues: [{ source: "duplicate", code: "conflict" }],
    });
    expect(g.sent).toHaveLength(2);
  });

  it("counts the union of external owners across pages before launching the next phase", async () => {
    const g = transport(1, (work) =>
      reply(
        work,
        Array.from({ length: LIMITS.dependencyPages }, (_, i) => ({
          x: 30 + i,
          z: work.stamp.page.x,
        })),
      ),
    );
    const failed = g.gateway.generate(request, quiet);
    await expect(failed).rejects.toMatchObject({ issues: [{ code: "budget" }] });
    await expect(failed).rejects.toThrow(/owners/u);
    expect(g.sent.filter((w) => w.crop)).toHaveLength(0);
  });

  it("keeps the previous complete view and changes only the explicitly focused geometry tier", async () => {
    // All packet views are individually valid. A shared backing in this mock
    // exercises the per-response admission charge without repeated allocation.
    const large = new Float32Array(new ArrayBuffer(LIMITS.pageBytes - 4096), 0, 9);
    const g = transport(1, (work) => {
      const packet = reply(work);
      if (work.stamp.lod !== 0 || work.sky?.only) return packet;
      return {
        ...packet,
        result: { ...packet.result, instances: [tile(work.stamp.page, large)] },
      };
    });
    const far = await g.gateway.generate(request, quiet);
    const near = { ...request, lod: 0 as const };
    const strictStart = g.sent.length;
    await expect(g.gateway.generate(near, quiet)).rejects.toBeInstanceOf(WindowCapacityIssue);
    expect(g.sent.slice(strictStart).every((work) => work.stamp.lod === 0)).toBe(true);
    const retained = await g.gateway.generate(request, quiet);
    expect(retained.stats.cacheHits).toBe(9);
    expect(retained.instances.every((item, index) => item === far.instances[index])).toBe(true);

    const focusStart = g.sent.length;
    const mixed = await g.gateway.generate({ ...near, focusDetail: true }, quiet);
    expect(mixed.focusDetail).toBe(true);
    const first = g.sent.slice(focusStart);
    expect(first.filter((work) => work.stamp.lod === 0).map((w) => w.stamp.page)).toEqual([
      request.center,
    ]);
    expect(first.filter((work) => work.stamp.lod === 1)).toHaveLength(8);

    const next = { x: request.center.x + 1, z: request.center.z };
    const handoffStart = g.sent.length;
    const shifted = await g.gateway.generate({ ...near, center: next, focusDetail: true }, quiet);
    expect(shifted.focusDetail).toBe(true);
    const jobs = g.sent.slice(handoffStart);
    expect(jobs.filter((work) => work.stamp.lod === 0).map((w) => w.stamp.page)).toEqual([next]);
    expect(jobs.some((w) => pageKey(w.stamp.page) === pageKey(request.center) && w.stamp.lod === 1))
      .toBe(true);
  });

  it("refuses an aggregate geometry overflow even if each view fits its own packet ceiling", async () => {
    const g = transport(1, (work) => {
      const p = reply(work);
      // Only the first triangle is drawn; the full backing store remains resident.
      const view = new Float32Array(new ArrayBuffer(LIMITS.pageBytes - 4096), 0, 9);
      return { ...p, result: { ...p.result, instances: [tile(work.stamp.page, view)] } };
    });
    const failed = g.gateway.generate(request, quiet);
    await expect(failed).rejects.toMatchObject({ issues: [{ code: "budget" }] });
    await expect(failed).rejects.toThrow(/resident/u);
    expect(g.sent.length).toBe(Math.floor(LIMITS.residentBytes / LIMITS.pageBytes) + 1);
  });
});

describe("Physical crop independent of orientation and origin", () => {
  it("supports signed single-page extremes but never wraps a wider window or truncates a fraction", () => {
    const p = { x: -LIMITS.pageIndex, z: LIMITS.pageIndex };
    expect(visiblePages(p, 0)).toEqual([p]);
    expect(() => visiblePages(p, 1)).toThrow(RangeError);
    expect(() => visiblePages({ x: 0, z: -0.1 }, 0)).toThrow(RangeError);
  });
  it("checks native projected triangles, not just bounds, vertices or the occurrence pivot", () => {
    for (const p of [
      { x: 0, z: 0 },
      { x: 8000, z: -8000 },
    ]) {
      const w = windowBounds(p, 0);
      const check = (points: number[], yaw = 0) =>
        intersects({ ...tile(p, new Float32Array(points)), yaw }, w);
      // AABB grazes the southwest corner but the physical triangle misses.
      expect(check([-2, 0, 1, 1, 0, -2, -2, 0, -2])).toBe(false);
      // Vertical wall crossing the window, with no projected vertex inside.
      expect(check([-1, 0, 35, 129, 0, 35, -1, 3, 35])).toBe(true);
      expect(check([128, 0, 32, 128, 1, 32, 128, 1, 45])).toBe(false);
      expect(check([-0.001, 0, 40, -0.001, 1, 40, -0.001, 1, 45])).toBe(false);
      expect(check([0.001, 0, 40, 0.001, 1, 40, 0.001, 1, 45])).toBe(true);
      expect(check([-20, 0, 40, -20, 1, 40, -19, 1, 45], Math.PI / 2)).toBe(true);
      expect(check([-20, 0, 40, -20, 1, 40, -19, 1, 45])).toBe(false);
    }
  });
});

it("evicts optional sector storage before refusing a real ring, with identical visible cells across completion orders", async () => {
  const build = (
    center: Page,
    available: number,
    workers: number,
    cache = new Map<string, Packet>(),
  ) =>
    survey({
      center,
      radius: 5,
      available,
      workers,
      cache,
      epoch: 1,
      revision: 1,
      signal: new AbortController().signal,
      detail: new Set(visiblePages(center, 1).map(pageKey)),
      native: new Set(),
      progress: quiet,
      async load(stamp: Stamp) {
        // Deliberately deliver the required apron after nearby sectors.
        if (stamp.apron) for (let i = 0; i < 10; i++) await Promise.resolve();
        return reply({ stamp, map: request.map, trace: {} });
      },
    });
  const center = { x: 23, z: -6 };
  const all = await build(center, LIMITS.residentBytes, 1);
  const cap = Math.floor(all.stats.bytes * 0.92);
  const budget = await build(center, cap, 2);
  expect(budget.instances).toEqual(all.instances);
  expect(budget.apron).toEqual(all.apron);
  expect(budget.stats.cells).toBe(112);
  expect(budget.stats.bytes).toBeLessThanOrEqual(cap);
  expect(budget.packets.size).toBeLessThan(all.packets.size);
  const serial = await build(center, cap, 1);
  expect(serial.stats.bytes).toBe(budget.stats.bytes);
  expect([...serial.packets.keys()].sort()).toEqual([...budget.packets.keys()].sort());
  for (const packet of budget.packets.values())
    if (packet.stamp.horizon) expect(packet.result.instances).toHaveLength(4);
  // Revisit after a signed shift: never treat part of a sector as complete.
  const next = { x: 24, z: -6 };
  const shifted = await build(next, LIMITS.residentBytes, 2, budget.packets);
  expect(shifted.stats.hits).toBeGreaterThan(0);
  expect(shifted.instances).toEqual((await build(next, LIMITS.residentBytes, 1)).instances);
  const keys = [...budget.packets.keys()];
  await expect(build(next, 1, 2, budget.packets)).rejects.toThrow(/resident budget/iu);
  expect([...budget.packets.keys()]).toEqual(keys);
});
