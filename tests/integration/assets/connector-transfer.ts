import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { installedConnector, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  regionalSitePack,
  feederSitePack,
  avenueSitePack,
  connectorSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { planSite } from "../../../apps/client/compute/site";
import { connectorGoal } from "../settlement/connector-goal";
import { transport } from "./site-transport";

export const connectorLinks = [regionalSitePack, feederSitePack, avenueSitePack, connectorSitePack];

/** @param south - Separate direction, demand and World seed.
 * @param inset - Distance to nearest requested local road.
 * @returns Cold survey committed by the normal coordinator over the
 * compute pool. Only scheduling is in process. The host and worker
 * separately install each reader; no kit goes through structuredClone. */
export async function connectorTransfer(south: boolean, inset = 1) {
  const { seed, sketch } = connectorGoal(south, south, inset);
  const host = await installSiteProviders(connectorLinks);
  const worker = await installSiteProviders([...connectorLinks].reverse());
  const root = {
    world: parseDurableId("town:avenues", ""),
    timeline: parseDurableId("branch:isolated", ""),
    seed: parseWorldSeed(seed),
    catalog: host.metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  if (
    worker === host ||
    !installedConnector(host, root.catalog) ||
    !installedConnector(worker, root.catalog)
  )
    throw Error("Missing independent installations");
  const journal = new WorldJournal(root);
  const telemetry = new Telemetry("test.connector", false),
    span = telemetry.start("test.connector.issue"),
    trace = telemetry.inject(span);
  const warm = transport(telemetry, worker);
  let passed = false;
  try {
    const writer = await siteGeneration(
      journal,
      (r, signal, seen) =>
        planSite(warm.pool, r, telemetry, trace, signal, seen, root.catalog, host),
      { installation: host },
    );
    const draft = siteDraft(root, sketch);
    const result = await writer.handle(canonicalJson(draft), new AbortController().signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 500));
    const live = await restoreSite(journal, undefined, host);
    const message = { op: "plan", request: live.request, catalog: root.catalog };
    if (
      warm.sent.length !== 1 ||
      warm.sent[0] !== new TextEncoder().encode(canonicalJson(message)).length ||
      !warm.detached()
    )
      throw Error("Unexpected bytes or missing ownership transfer");
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const kit = await installSiteProviders(connectorLinks);
    const { request, plan } = await restoreSite(cold, undefined, kit);
    if (
      kit === host ||
      kit === worker ||
      canonicalJson([live.request, live.plan]) !== canonicalJson([request, plan])
    )
      throw Error("Mismatched cold installation or layout");
    const { feeders, avenue, districts } = plan;
    const feeder = feeders?.[0];
    if (!feeder || !avenue || !districts) throw Error("Missing paired approach");
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error(field.detail);
    passed = true;
    return { root, kit, field, request, plan, feeder, avenue, districts };
  } finally {
    warm.pool.dispose();
    telemetry.finish(span, passed ? "ok" : "error");
  }
}
