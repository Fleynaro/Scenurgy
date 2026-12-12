import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { materializeSite, springPageReader } from "../../../apps/client/compute/site";
import {
  openSpringSource,
  issuedSpringField,
} from "../../../apps/client/compute/site/spring-source";
import { transport } from "../assets/site-transport";
import { openTrade } from "./spring-trade-world";
import { tradeKit, springGrant } from "./spring-trade";

it("never spends a second full transfer on a retired signed compact miss", async () => {
  // Exercise the actual pack and transfer protocol in isolation. Neither
  // a native renderer nor a second display can provide the source here.
  const life = new AbortController();
  const { signal } = life;
  const trade = await openTrade(true, signal);
  const {
    receiver: kit,
    root: { catalog },
    cold,
    saved,
  } = trade;
  const head = cold.read();
  const current = () => !signal.aborted && cold.read() === head;
  const worker = await tradeKit(springGrant(true), true);
  expect(worker).not.toBe(kit);
  expect(worker.metadata.lock).toBe(catalog);
  const source = openSpringSource(kit, catalog, signal);
  if (!source) throw Error("Missing installation");
  const telemetry = new Telemetry("test.spring.renew", false);
  const span = telemetry.start("spring.renew");
  const trace = telemetry.inject(span);
  const stream = transport(telemetry, worker);
  const { pool } = stream;
  let ok = false;
  try {
    const { request, plan } = source.project(trade.request, trade.plan);
    const mesh = await materializeSite(
      pool,
      request,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      catalog,
      source.receiver,
    );
    expect(mesh.batches.length).toBeGreaterThan(0);
    const field = issuedSpringField(kit, catalog, request, plan);
    if (!field) throw Error("Missing commissioned field");
    const reader = springPageReader(current);
    const read = await reader(pool, request, field, telemetry, trace, catalog, undefined, kit);
    const page = await read([-2, 2], signal);
    expect(page.geometry?.batches.length).toBeGreaterThan(0);
    const jobs = stream.sent.length,
      receipts = stream.packets.length;
    const full = stream.sent.at(-1);
    if (!full) throw Error("No first bind");
    expect(stream.packets.at(-1)).toBeGreaterThan(0);

    // This real injected worker deliberately does not retain an
    // installation cache. The correlated compact result is a miss;
    // cancellation after its return must not authorize a fresh bind.
    const gate = stream.holdNext();
    const pending = read([-2, 1], signal);
    const deliver = await Promise.race([
      gate,
      pending.then(() => {
        throw Error("Bypassed pending receipt");
      }),
    ]);
    try {
      expect(stream.sent).toHaveLength(jobs + 1);
      expect(stream.sent.at(-1)).toBeLessThan(full);
      expect(stream.packets).toHaveLength(receipts + 1);
      expect(stream.packets.at(-1)).toBe(0);
      expect(stream.detached()).toBe(true);
      source.dispose();
      expect(current()).toBe(true);
    } finally {
      deliver();
    }
    await expect(pending).rejects.toThrow(/spring/i);
    await expect(read([-2, 1], signal)).rejects.toThrow(/spring/i);
    expect(stream.sent).toHaveLength(jobs + 1);
    expect(stream.packets).toHaveLength(receipts + 1);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    ok = true;
  } finally {
    source.dispose();
    life.abort();
    pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 30000);
