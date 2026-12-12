import { expect, it } from "vitest";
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

const signal = new AbortController().signal;
it("refuses the literal river-keyed trip before planning on the named-deck installation", async () => {
  const kit = await districtCaveSite();
  const draft = siteDraft(root, northSketch("literal"));
  expect(draft.constraints.find((c) => c.id === "link1")?.op).toBe("traverse:via");
  const journal = new WorldJournal(root);
  const before = journal.read();
  let attempts = 0;
  const host = await siteGeneration(
    journal,
    () => {
      attempts++;
      throw Error("Unregistered crossing must not dispatch");
    },
    { installation: kit },
  );
  await expect(host.handle(canonicalJson(draft), signal)).rejects.toMatchObject({
    code: "UnknownVocabulary",
  });
  expect(attempts).toBe(0);
  expect(journal.read()).toBe(before);
  expect(journal.batches(undefined, 1)).toEqual([]);
});

it("finds a cold signed loop and a continuous survey route across the named wet gate", async () => {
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
    expect(trip.path[0]).toEqual([7, 0]);
    // First observed edge counts on this catalog. A shorter graph must not
    // quietly lose the signed return, shop approach or gallery approach.
    expect([trip.direct.length - 1, trip.branch.length - 1]).toEqual([9, 99]);
    expect([trip.outbound.length - 1, trip.inbound.length - 1]).toEqual([16, 7]);
    expect([trip.market.length, trip.gallery.length]).toEqual([13, 12]);
    expect(trip.path.length - 1).toBe(154);
    expect(restored.captureRootCheckpoint()).toEqual(checkpoint);
    ok = true;
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 45000);
