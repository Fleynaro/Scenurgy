import assert from "node:assert/strict";
import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { buildSiteGeometry, type Cell } from "@scenurgy/settlement-pack";
import { buildFrontierBlock, installedConnector } from "@scenurgy/settlement-pack/frontier";
import { installSiteProviders } from "@scenurgy/settlement-pack/specialists";
import { materializeSite, openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { payload, siteReply } from "../../../apps/client/compute/site/packet";
import { blockOf } from "./site-avenue-world";
import { connectorLinks, connectorTransfer } from "./connector-transfer";
import { transport } from "./site-transport";

const signal = new AbortController().signal;

it.each([false, true])(
  "commissions in a separate installed worker and reopens local and signed pages cold (south=%s)",
  async (south) => {
    const { root, kit, field, request, plan, feeder, avenue, districts } =
      await connectorTransfer(south);
    const worker = await installSiteProviders([...connectorLinks].reverse());
    const telemetry = new Telemetry("test.connector", false),
      span = telemetry.start("test.connector.pages"),
      trace = telemetry.inject(span);
    const channel = transport(telemetry, worker);
    let ok = false;
    try {
      expect(worker).not.toBe(kit);
      const near = await materializeSite(
        channel.pool,
        request,
        plan,
        telemetry,
        trace,
        signal,
        "near",
        root.catalog,
        kit,
      );
      const local = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
      assert.deepStrictEqual(near.batches, local.batches);
      const port = field.ports.find((p) => p.id === feeder.port);
      if (!port) throw Error("No measured outlet");
      const mouth: Cell = [port.at[0] + port.out[0], port.at[1] + port.out[1]];
      const selected = new Map<string, Cell>();
      for (const at of [mouth, ...avenue.cells, ...districts.map((lot) => lot.item.at)]) {
        const block = blockOf(at);
        selected.set(block.join(":"), block);
      }
      const cells = [...selected.values()];
      expect(cells.length).toBeGreaterThanOrEqual(9);
      if (south) cells.reverse();
      const read = await openFrontierReader(
        channel.pool,
        request,
        field,
        telemetry,
        trace,
        root.catalog,
        undefined,
        kit,
      );
      const routed = new Set([mouth, ...avenue.cells].map((at) => blockOf(at).join(":")));
      for (const cell of [...cells, cells[0]]) {
        if (!cell) throw Error("No signed owner");
        const page = await read(cell, signal);
        assert.deepStrictEqual(page, buildFrontierBlock(field, cell));
        expect(page.geometry?.batches.length).toBeGreaterThan(0);
        if (routed.has(cell.join(":")))
          expect(
            page.geometry?.batches.some((b) =>
              b.parts.some((p) => p.part === "path" && p.faceCount >= 2),
            ),
          ).toBe(true);
      }
      // Each independent embedding declines compact reuse. Exercise the
      // actual cold full-read fallback instead of seeding a global cache.
      expect(channel.packets.filter((n) => n > 0)).toHaveLength(cells.length + 2);
      expect(channel.packets.filter((n) => n === 0)).toHaveLength(cells.length);
      expect(channel.detached()).toBe(true);
      ok = true;
    } finally {
      channel.pool.dispose();
      telemetry.finish(span, ok ? "ok" : "error");
    }
  },
  30000,
);

it("rejects a lock alone, a copied installation, DTO flags and any attempt to pave an observed World", async () => {
  const { root, kit, plan, request, feeder } = await connectorTransfer(false);
  const old = await installSiteProviders(connectorLinks.slice(0, -1));
  const copy = Object.freeze({ ...kit });
  const edited = await installSiteProviders(connectorLinks);
  expect(edited.metadata).not.toBe(kit.metadata);
  // A host outside TypeScript can try to change a read-only property.
  // Pin both the original admitted lock and the current claimed lock.
  if (Reflect.set(edited.metadata, "lock", old.metadata.lock)) {
    expect(installedConnector(edited, old.metadata.lock)).toBe(false);
    expect(installedConnector(edited, root.catalog)).toBe(false);
  } else expect(installedConnector(edited, old.metadata.lock)).toBe(false);
  const witness = { kind: "Witness", plan, work: 1 };
  const job = {
    op: "geometry",
    request,
    plan,
    catalog: root.catalog,
    detail: "near",
    begin: 0,
    end: plan.size,
    firstSurface: 0,
  };
  expect(installedConnector(kit, root.catalog)).toBe(true);
  expect(installedConnector(copy, root.catalog)).toBe(false);
  expect(installedConnector(old, root.catalog)).toBe(false);
  expect(payload(job, kit).op).toBe("geometry");
  expect(siteReply(witness, request, kit, root.catalog)).toEqual(witness);
  for (const receiver of [undefined, copy, old]) {
    expect(() => siteReply(witness, request, receiver, root.catalog)).toThrow();
    expect(() => payload(job, receiver)).toThrow();
  }
  for (const catalog of [undefined, old.metadata.lock]) {
    expect(() => siteReply(witness, request, kit, catalog)).toThrow();
    expect(() => payload({ ...job, catalog }, kit)).toThrow();
  }
  for (const flag of [{ connectors: true }, { installation: { catalog: root.catalog } }]) {
    expect(() => payload({ ...job, ...flag }, kit)).toThrow();
    expect(() => siteReply({ ...witness, ...flag }, request, kit, root.catalog)).toThrow();
  }
  for (const feeders of [
    [feeder, feeder],
    [{ ...feeder, port: "foreign" }],
    [{ ...feeder, cover: [[0, 0]] }],
  ]) {
    const changed = { ...plan, feeders };
    expect(() => payload({ ...job, plan: changed }, kit)).toThrow();
    expect(() => siteReply({ ...witness, plan: changed }, request, kit, root.catalog)).toThrow();
  }
  expect(() =>
    payload(
      { op: "plan", catalog: root.catalog, request, observation: { plan, blocked: [] } },
      kit,
    ),
  ).toThrow();
  expect(() => payload({ ...job, passage: "a".repeat(64) }, kit)).toThrow();
});

it("refuses foreign worker and receiver identities and remeasures changed arms under a real catalog", async () => {
  const { kit, request, field, plan, avenue, root } = await connectorTransfer(true);
  const worker = await installSiteProviders(connectorLinks);
  const telemetry = new Telemetry("test.connector", false),
    span = telemetry.start("test.connector.denied"),
    trace = telemetry.inject(span);
  const channel = transport(telemetry, worker);
  const foreign = transport(telemetry, Object.freeze({ ...worker }));
  let ok = false;
  try {
    await expect(
      planSite(
        channel.pool,
        request,
        telemetry,
        trace,
        signal,
        undefined,
        root.catalog,
        Object.freeze({ ...kit }),
      ),
    ).rejects.toThrow("Unlinked connector receiver");
    await expect(
      materializeSite(channel.pool, request, plan, telemetry, trace, signal, "near", root.catalog),
    ).rejects.toThrow("Unlinked connector receiver");
    const unlinked = await openFrontierReader(
      channel.pool,
      request,
      field,
      telemetry,
      trace,
      root.catalog,
    );
    await expect(unlinked([0, 2], signal)).rejects.toThrow("Unlinked connector receiver");
    expect(channel.sent).toHaveLength(0);
    // An equal digest and host credentials are insufficient if the worker
    // did not itself execute the installation checks.
    await expect(
      planSite(foreign.pool, request, telemetry, trace, signal, undefined, root.catalog, kit),
    ).rejects.toThrow();
    expect(foreign.sent).toHaveLength(1);
    expect(foreign.packets).toHaveLength(0);
    const changed = { ...plan, avenue: { ...avenue, cells: avenue.cells.slice(1) } };
    const stale = await openFrontierReader(
      channel.pool,
      request,
      { ...field, plan: changed },
      telemetry,
      trace,
      root.catalog,
      undefined,
      kit,
    );
    await expect(stale([0, 2], signal)).rejects.toThrow();
    expect(channel.sent).toHaveLength(1);
    expect(channel.packets).toHaveLength(0);
    ok = true;
  } finally {
    channel.pool.dispose();
    foreign.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
});
