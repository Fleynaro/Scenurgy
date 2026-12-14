import assert from "node:assert/strict";
import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  frontierSide,
  planSiteFrontier,
  buildFrontierBlock,
  fitFrontierBlocks,
} from "@scenurgy/settlement-pack/frontier";
import { openFrontierReader } from "../../../apps/client/compute/site";
import {
  frontierGroupReply,
  frontierReply,
  frontierPacketBytes,
  frontierHeaderBytes,
  frontierSource,
  siteOutputBytes,
} from "../../../apps/client/compute/site/packet";
import { deliverSignedPages } from "../../../apps/client/compute/site/frontier-delivery";
import { roadSurvey } from "./site-road";
import { transport } from "./site-transport";

async function survey(north = false) {
  const a = await roadSurvey(north);
  const field = planSiteFrontier(a.request, a.plan, a.kit.stock, a.kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  return { ...a, field };
}
const live = new AbortController().signal;
const allowance = 3 * 1024 * 1024;

it("replays the same 55 signed demands through individual and co-arriving worker reads", async () => {
  const a = await survey(),
    telemetry = new Telemetry("test.group", false),
    span = telemetry.start("test.group.stream");
  const stream = transport(telemetry);
  let ok = false,
    trips = 0;
  try {
    const channel = (group: boolean) =>
      openFrontierReader(
        stream.pool,
        a.request,
        a.field,
        telemetry,
        telemetry.inject(span),
        a.catalog,
        group
          ? {
              maxPageBytes: allowance,
              onDispatch: () => {
                trips++;
              },
            }
          : undefined,
      );
    const individual = await channel(false),
      walking = await channel(true);
    let prior = new Set<string>();
    // Record all five complete resident sets. Only overlaps are omitted from
    // demand. Bursts are deliberately synchronized: a transport control, not
    // a claim that browser callbacks will arrive in these groups.
    const route = [1, -1, -2, 0, 1].map((x) => {
      const cells = Array.from(
        { length: 25 },
        (_, i): Cell => [x + (i % 5) - 2, Math.floor(i / 5) - 2],
      );
      const orders = cells.filter((cell) => !prior.has(cell.join(":")));
      prior = new Set(cells.map((c) => c.join(":")));
      return orders;
    });
    expect(route.map((c) => c.length)).toEqual([25, 10, 5, 10, 5]);
    let calls = 0;
    for (const orders of route) {
      for (let i = 0; i < orders.length; i += 3) {
        const burst = orders.slice(i, i + 3);
        const pages = await Promise.all(burst.map((cell) => walking(cell, live)));
        for (const [j, cell] of burst.entries()) {
          const single = await individual(cell, live);
          const original = buildFrontierBlock(a.field, cell);
          // Includes surface attribution, bounds and typed arrays in order,
          // not just a triangle count or an untrusted worker digest.
          assert.deepStrictEqual(pages[j], original);
          assert.deepStrictEqual(single, original);
          ++calls;
        }
      }
    }
    expect(calls).toBe(55);
    expect(trips).toBe(22);
    expect(stream.sent.length).toBe(55 + 22);
    expect(stream.sent.filter((n) => n > 1024)).toHaveLength(2);
    expect(stream.packets.every((n) => n <= siteOutputBytes)).toBe(true);
    expect(stream.detached()).toBe(true);
    ok = true;
  } finally {
    stream.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 30000);

it("holds all three credits through a delayed transfer and re-admits a cold group after eviction", async () => {
  const a = await survey(),
    b = await survey(true);
  const telemetry = new Telemetry("test.group.cold", false),
    span = telemetry.start("test.group.worker");
  const stream = transport(telemetry);
  const cells: readonly Cell[] = [
    [-1, 0],
    [0, 0],
    [2, -1],
  ];
  let ok = false;
  try {
    const read = await openFrontierReader(
      { prepareAfterAdmission: stream.pool },
      a.request,
      a.field,
      telemetry,
      telemetry.inject(span),
      a.catalog,
      { maxPageBytes: allowance, onDispatch: () => {} },
    );
    const other = await openFrontierReader(
      { prepareAfterAdmission: stream.pool },
      b.request,
      b.field,
      telemetry,
      telemetry.inject(span),
      b.catalog,
    );
    await read([-2, 1], live);
    const controllers = cells.map(() => new AbortController());
    const delayed = stream.holdNext();
    const settled = Promise.allSettled(
      cells.map((cell, i) => read(cell, controllers[i]?.signal ?? live)),
    );
    const deliver = await delayed;
    try {
      expect(stream.sent).toHaveLength(2);
      for (const c of controllers) c.abort();
      await expect(read([-3, 1], live)).rejects.toThrow("Too many");
      expect(stream.sent).toHaveLength(2);
    } finally {
      deliver();
    }
    expect((await settled).map((r) => r.status)).toEqual(["rejected", "rejected", "rejected"]);
    await other([1, 2], live);
    // An old single compact miss must not chain into a new full source bind
    // after its demand retires. Its carrier still owns the original credit
    // through the genuine delayed terminal transfer.
    const dead = new AbortController();
    const holdMiss = stream.holdNext();
    const retired = read(cells[0] ?? [-1, 0], dead.signal);
    const rejected = expect(retired).rejects.toMatchObject({ name: "AbortError" });
    const replyMiss = await holdMiss;
    const sentBefore = stream.sent.length;
    dead.abort();
    replyMiss();
    await rejected;
    expect(stream.sent).toHaveLength(sentBefore);
    expect(stream.packets[sentBefore - 1]).toBe(0);

    const mark = stream.sent.length;
    const again = await Promise.all(cells.map((cell) => read(cell, live)));
    // A compact miss, one complete admission, two ordinary compact reads.
    expect(stream.packets[mark]).toBe(0);
    expect(stream.sent.length - mark).toBe(4);
    expect(stream.sent.slice(mark).filter((n) => n > 1024)).toHaveLength(1);
    for (const [i, cell] of cells.entries())
      assert.deepStrictEqual(again[i], buildFrontierBlock(a.field, cell));
    expect(stream.detached()).toBe(true);
    ok = true;
  } finally {
    stream.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 30000);

it("rejects a partial writer, mixed recipes, reordered siblings and cross-cell buffer aliases", async () => {
  const a = await survey();
  const source = await frontierSource(a.catalog, a.request, a.plan);
  const cells: readonly Cell[] = [
    [-8, -5],
    [-9, -5],
  ];
  const first = cells[0],
    second = cells[1];
  if (!first || !second) throw Error("Missing addresses");
  const p = { ...buildFrontierBlock(a.field, first), source },
    q = { ...buildFrontierBlock(a.field, second), source };
  expect(fitFrontierBlocks(a.field, [first], 4096, live)).toBeUndefined();
  expect(() => fitFrontierBlocks(a.field, [first], 4095, live)).toThrow();
  assert.deepStrictEqual(
    fitFrontierBlocks(a.field, [first], siteOutputBytes / 2, live)?.[0],
    buildFrontierBlock(a.field, first),
  );
  const decode = (raw: unknown) => frontierGroupReply(raw, source, a.field, cells);
  expect(decode([p, q])).toHaveLength(2);
  expect(() => decode([p])).toThrow("Incomplete");
  expect(() => decode([q, p])).toThrow("Uncorrelated");
  expect(() => decode([p, { ...q, source: source + "0" }])).toThrow("Foreign");
  expect(() => decode([p, { ...q, geometry: p.geometry }])).toThrow("Aliased");
  expect(() => decode([p, { ...q, geometry: { ...q.geometry, nextSurface: 1 } }])).toThrow();
});

it("declines an exhausted late page and falls back to original full cells without a partial transfer", async () => {
  const { field } = await survey();
  const first: Cell = [0, 0],
    last: Cell = [-8, -5];
  // The first member is entirely retained. A valid empty page still cannot
  // let a partial second page acquire regional residency.
  assert.deepStrictEqual(fitFrontierBlocks(field, [first], 4096, live), [{ cell: first }]);
  expect(fitFrontierBlocks(field, [first, last], 8192, live)).toBeUndefined();
  const calls: Cell[] = [];
  let attempts = 0;
  const read = deliverSignedPages(
    (cell, signal) => {
      calls.push(cell);
      const block = fitFrontierBlocks(field, [cell], siteOutputBytes, signal)?.[0];
      if (!block) throw Error("Invalid individual page");
      return Promise.resolve(block);
    },
    () => true,
    (cells, signal) => {
      attempts++;
      return Promise.resolve(fitFrontierBlocks(field, cells, 8192, signal) ?? "split");
    },
    allowance,
  );
  const values = await Promise.all([read(first, live), read(last, live)]);
  expect(attempts).toBe(1);
  expect(calls).toEqual([first, last]);
  assert.deepStrictEqual(values, [
    buildFrontierBlock(field, first),
    buildFrontierBlock(field, last),
  ]);
});

it("accounts for retained metadata, copying only nominated columns without copying the numeric streams", async () => {
  const a = await survey(true),
    district = a.plan.districts?.[0]?.item;
  if (!district) throw Error("No actual exterior allocation");
  const cell: Cell = [
    Math.floor(district.at[0] / frontierSide),
    Math.floor(district.at[1] / frontierSide),
  ];
  const expected = buildFrontierBlock(a.field, cell);
  const geometry = expected.geometry;
  if (!geometry) throw Error("Missing construction");
  const note = "not part of the signed projection";
  const extra = {
    ...geometry,
    note,
    bounds: { ...geometry.bounds, note, min: Object.assign([...geometry.bounds.min], { note }) },
    coverage: { ...geometry.coverage, note },
    owners: geometry.owners.map((o) => ({ ...o, note, bounds: { ...o.bounds, note } })),
    batches: geometry.batches.map((b) => ({
      ...b,
      note,
      parts: b.parts.map((p) => ({ ...p, note })),
    })),
  };
  const source = await frontierSource(a.catalog, a.request, a.plan);
  const receipt = { cell, source, geometry: extra };
  const charge = frontierPacketBytes(geometry);
  expect(charge).toBeGreaterThan(frontierHeaderBytes);
  expect(frontierPacketBytes(undefined)).toBe(frontierHeaderBytes);
  expect(() => frontierReply(receipt, a.field, cell, charge - 1)).toThrow("allowance");
  const single = frontierReply(receipt, a.field, cell, charge);
  const old: Cell = [0, 0];
  const group = frontierGroupReply([receipt, { cell: old, source }], source, a.field, [cell, old]);
  if (typeof group === "string") throw Error("Unexpected fallback");
  for (const result of [single, group[0]]) {
    assert.deepStrictEqual(result, expected);
    const page = result.geometry;
    if (!page) throw Error("Missing delivery");
    expect(page.batches).not.toBe(extra.batches);
    for (const [i, draw] of page.batches.entries()) {
      const sent = extra.batches[i];
      if (!sent) throw Error("Unknown batch");
      expect(draw.parts).not.toBe(sent.parts);
      for (const name of ["positions", "indices", "normals", "colors"] as const)
        expect(draw[name]).toBe(sent[name]);
    }
  }
});
