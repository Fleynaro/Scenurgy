import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { anchorRoadGroup } from "../../../apps/client/rendering/site/transport/anchor";
import { restoreRoadGroup } from "../../../apps/client/rendering/site/transport/source";
import { transport } from "../assets/site-transport";
import { id, type Sample } from "./frontier-road-source";
import { installedRoad } from "./layered-road-install";

/** @param sample - Actual issued stock in the specified orientation.
 * @param paired - Request separate charged native channels for staging.
 * @returns A cold descendant of a retained page and the physically separate
 * publication. No geometry from the publisher is supplied to either worker. */
export async function roadHost(sample: Sample & { alternate: boolean }, paired = false) {
  const { cold, ports, scope } = await installedRoad(sample, sample.alternate);
  const journal = cold().fork(id("descent")).fork(id("handover"));
  const head = journal.head();
  const kit = await siteForLock(head.catalog);
  const owner = new AbortController();
  const group = await restoreRoadGroup(
    journal,
    { ...ports, site: kit },
    { ...scope, timeline: head.timeline },
    owner.signal,
  );
  if (group.kind !== "Ready") throw Error(group.reason);
  const survey = await restoreSite(journal, undefined, kit);
  const { plan, request } = survey;
  const anchor = anchorRoadGroup(journal, kit, group, survey, paired ? { paired: true } : {});
  const log = new Telemetry("test.road.stage", false);
  const span = log.start("test.road.host"),
    trace = log.inject(span);
  const worker = transport(log);
  const dispose = () => {
    owner.abort();
    worker.pool.dispose();
    log.finish(span, "ok");
  };
  try {
    const original = await materializeSite(
      worker.pool,
      request,
      plan,
      log,
      trace,
      owner.signal,
      "near",
      head.catalog,
    );
    const read = await openFrontierReader(
      worker.pool,
      request,
      anchor.field,
      log,
      trace,
      head.catalog,
    );
    const { geometry } = await read(anchor.cell, owner.signal);
    if (!geometry) throw Error("Missing worker terrain");
    return {
      journal,
      head,
      group,
      kit,
      anchor,
      owner,
      request,
      plan,
      worker,
      original,
      geometry,
      read,
      dispose,
      log,
      trace,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
