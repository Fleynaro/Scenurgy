import { expect } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { districtCaveSite } from "../../../apps/client/composition/site-installation";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { northRoot as root, northSketch } from "./north-switchback";
import { northRoute } from "./north-route";

/** @param signal - Full Site command lifetime.
 * @returns New worker request and cold World, not a replay of saved geometry. */
export async function openNorth(signal: AbortSignal) {
  const kit = await districtCaveSite();
  const draft = siteDraft(root, northSketch("named"));
  expect(draft.constraints.find((c) => c.id === "link1")?.op).toBe("reach:via");
  const journal = new WorldJournal(root);
  const telemetry = new Telemetry("test.north.loop", false);
  const span = telemetry.start("test.north.loop.world");
  const trace = telemetry.inject(span);
  const worker = transport(telemetry);
  let ok = false;
  try {
    const host = await siteGeneration(
      journal,
      (r, stop, observation) =>
        planSite(worker.pool, r, telemetry, trace, stop, observation, root.catalog),
      { installation: kit },
    );
    const result = await host.handle(canonicalJson(draft), signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 1400));
    expect(worker.sent.length).toBeGreaterThan(0);
    expect(worker.detached()).toBe(true);
    const checkpoint = journal.captureRootCheckpoint();
    const restored = WorldJournal.recover(root, structuredClone(checkpoint));
    const { request, plan } = await restoreSite(restored, undefined, kit);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error(field.detail);
    const trip = northRoute(request, field);
    expect(restored.captureRootCheckpoint()).toEqual(checkpoint);
    ok = true;
    return { request, plan, field, trip, restored, checkpoint };
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}
