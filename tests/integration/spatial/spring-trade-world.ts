import { expect } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { siteGeneration, siteDraft, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { springTrade, springGrant, tradeKit } from "./spring-trade";

/** @param flip - Survey axis and fresh independent lock.
 * @param signal - Generation lifetime.
 * @returns The actual command decision with the original journal, never a retry under a different edition. */
export async function submitTrade(flip: boolean, signal: AbortSignal) {
  const grant = springGrant(flip);
  const kit = await tradeKit(grant);
  const { root, sketch, at } = springTrade(flip, kit.metadata.lock);
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, sketch);
  const worker = await tradeKit(structuredClone(grant), true);
  expect(worker.metadata.lock).toBe(root.catalog);
  const t = new Telemetry("test.spring.trade", false);
  const span = t.start("spring.trade.generate");
  const sent = transport(t, worker);
  let ok = false;
  try {
    const host = await siteGeneration(
      journal,
      (r, stop, o) => planSite(sent.pool, r, t, t.inject(span), stop, o, root.catalog, kit),
      { installation: kit },
    );
    const result = await host.handle(canonicalJson(draft), signal);
    expect(sent.sent.length).toBeGreaterThan(0);
    expect(sent.detached()).toBe(true);
    ok = true;
    return { root, at, result, journal };
  } finally {
    sent.pool.dispose();
    t.finish(span, ok ? "ok" : "error");
  }
}

/** @param flip - Authored orientation, never retried on failure.
 * @param signal - Generation lifetime.
 * @returns One durable recipe read under a third, independent installation. */
export async function openTrade(flip: boolean, signal: AbortSignal) {
  const { result, journal, root, at } = await submitTrade(flip, signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 1000));
  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const receiver = await tradeKit(springGrant(flip));
  const { request, plan } = await restoreSite(cold, undefined, receiver);
  const field = planSiteFrontier(request, plan, receiver.stock, receiver);
  if (field.kind !== "Planned") throw Error(field.detail);
  const run = plan.tributary;
  if (!run) throw Error("No spring");
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  return { at, root, cold, saved, request, plan, run, field, receiver };
}
export type TradeSurvey = Awaited<ReturnType<typeof openTrade>>;
