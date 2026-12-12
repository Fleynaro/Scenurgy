import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import {
  installSiteProviders,
  foothillSitePack,
  tributarySitePack,
} from "@scenurgy/settlement-pack/specialists";
import { installedConnector, installedTributary } from "@scenurgy/settlement-pack/frontier";
import { materializeSite, openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { connectorLinks } from "../assets/connector-transfer";
import { springGrant, tradeKit } from "./spring-trade";
import { openTrade, submitTrade } from "./spring-trade-world";
import { springRoute } from "./spring-trade-route";

const signal = new AbortController().signal;

it("delivers an actual cold deck and signed spring but never accepts a borrowed or mixed receiver", async () => {
  const trade = await openTrade(true, signal);
  const { request, plan, field, receiver, root, run } = trade;
  const path = springRoute(trade);
  // Observed after the blind run; the input did not nominate the
  // crossing station, the confluence, or either entrance terminal.
  expect(path.deck).toEqual([14, 17]);
  expect(path.extension.at(-1)).toEqual([-15, 26]);
  expect(run.cells).toHaveLength(9);
  expect(run.cells[0]).toEqual([-12, 17]);
  expect(run.cells.at(-1)).toEqual([-15, 12]);
  expect(field.sample(-15, 12).y).toBe(1.85);
  const worker = await tradeKit(springGrant(true), true);
  const foreign = await tradeKit({ ...springGrant(true), springMm: 1851 });
  const mixed = await installSiteProviders([
    ...connectorLinks,
    foothillSitePack,
    tributarySitePack(springGrant(true)),
  ]);
  expect(installedConnector(mixed, mixed.metadata.lock)).toBe(true);
  expect(installedTributary(mixed, mixed.metadata.lock)).toBe(true);
  const t = new Telemetry("test.spring.invalid", false),
    span = t.start("test.spring.invalid.open"),
    trace = t.inject(span);
  const client = transport(t, worker);
  const { catalog } = root;
  let ok = false;
  try {
    for (const kit of [foreign, Object.freeze({ ...receiver })]) {
      await expect(
        planSite(client.pool, request, t, trace, signal, undefined, catalog, kit),
      ).rejects.toThrow("Unlinked connector receiver");
    }
    await expect(
      planSite(client.pool, request, t, trace, signal, undefined, mixed.metadata.lock, mixed),
    ).rejects.toThrow("Unlinked tributary receiver");
    const { tributary, ...dry } = plan;
    expect(tributary).toEqual(run);
    for (const changed of [
      dry,
      { ...plan, tributary: { ...run, catalog: foreign.metadata.lock } },
      { ...plan, feeders: [] },
      { ...plan, districts: [] },
    ])
      await expect(
        materializeSite(client.pool, request, changed, t, trace, signal, "near", catalog, receiver),
      ).rejects.toThrow("Unlinked tributary receiver");
    for (const kit of [undefined, foreign, Object.freeze({ ...receiver })]) {
      const read = await openFrontierReader(
        client.pool,
        request,
        field,
        t,
        trace,
        catalog,
        undefined,
        kit,
      );
      await expect(read([-2, 2], signal)).rejects.toThrow("Unlinked tributary receiver");
    }
    expect(client.sent).toHaveLength(0);
    // A receiver with the right identity cannot justify a shortened branch.
    // This *must* cross the wire: only the worker can re-open its original source.
    const stale = await openFrontierReader(
      client.pool,
      request,
      { ...field, plan: { ...plan, tributary: { ...run, cells: run.cells.slice(1) } } },
      t,
      trace,
      catalog,
      undefined,
      receiver,
    );
    await expect(stale([-2, 2], signal)).rejects.toThrow();
    expect(client.sent).toHaveLength(1);
    expect(client.packets).toHaveLength(0);
    ok = true;
  } finally {
    client.pool.dispose();
    t.finish(span, ok ? "ok" : "error");
  }
}, 30000);

it("retains a genuine bounded refusal on the unchanged second valley rather than silently retrying a different input", async () => {
  const { result, journal } = await submitTrade(false, signal);
  expect(result).toMatchObject({ kind: "Unresolved", reason: "SearchExhausted" });
  expect(journal.head().revision).toBe(0);
  expect(journal.read().byType("site:Surface", undefined, 1)).toEqual([]);
}, 30000);
