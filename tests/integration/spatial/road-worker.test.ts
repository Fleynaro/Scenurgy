import { expect, it, vi } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import type { SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import {
  frontierSide,
  planSiteFrontier,
  siteFrontierVersion,
} from "@scenurgy/settlement-pack/frontier";
import {
  basinSitePack,
  habitatSitePack,
  installSiteProviders,
  layeredRoadSitePack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import {
  bundledSite,
  layeredSite,
  retainedSites,
  roadPageCatalog,
  roadPageSite,
  routeSite,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { linkSiteEditions } from "../../../apps/client/composition/site/editions";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { frontierSource, packetHash } from "../../../apps/client/compute/site/packet";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  restoreRoadGroup,
  roadGroupCurrent,
  type RoadSource,
} from "../../../apps/client/rendering/site/transport/source";
import {
  sheetHashes,
  splitRoadSheets,
} from "../../../apps/client/rendering/site/transport/streams";
import { transport } from "../assets/site-transport";
import { id } from "./frontier-road-source";
import { installedRoad } from "./layered-road-install";

const signal = new AbortController().signal;
const release = "c67002496534122db9b89c753ec6c02442f0a23f5933d0117e575c557cfe1203";
const foreign = release.slice(0, -1) + (Number.parseInt(release.slice(-1), 16) ^ 1).toString(16);

/** @param source - Already checked group read, issued independently of this worker.
 * @param geometry - Actual transferred display packet. @param plan - Omit only
 * for the signed empty-tile fixture. Check both retained and signed addresses,
 * separately matching soil and paving on both visual and native indices. */
async function compare(source: RoadSource, geometry: SiteGeometry, plan?: SitePlan) {
  const scope = plan ?? { size: frontierSide, cellSize: source.pitch, placed: [] };
  const surfaces = await readSiteSurfaces(geometry, scope, signal);
  const ground = surfaces?.contacts.find((c) => c.owner === null);
  const layers = ground && splitRoadSheets(geometry, ground);
  if (!layers) throw Error("No measured terrain pair");
  for (const part of ["ground", "path"] as const) {
    const original = source.surface(plan ? source.owner : source.landId, part);
    if (original.kind !== "Surface") throw Error(original.reason);
    expect(await sheetHashes(layers[part])).toEqual(await sheetHashes(original));
  }
}

it("links only the exact stock + habitat + measured road deployment without changing menus", async () => {
  const reversed = await installSiteProviders([layeredRoadSitePack, habitatSitePack]);
  expect(reversed.metadata.lock).toBe(release);
  expect(roadPageCatalog).toBe(release);
  const actual = await siteForLock(release);
  expect(actual).toBe(await roadPageSite());
  expect(actual.layeredRoads).toBe(true);
  expect(actual).not.toBe(reversed);
  for (const previous of [
    await bundledSite(),
    await routeSite(),
    await layeredSite(),
    ...(await retainedSites()),
  ]) {
    expect(await siteForLock(previous.metadata.lock)).toBe(previous);
    expect(previous.layeredRoads).not.toBe(true);
  }
  // Same signed operation, same habitat namespace and provider ID, but an
  // old terrain contract: neither provider matching nor a near digest suffices.
  const nearby = await installSiteProviders([basinSitePack, layeredRoadSitePack]);
  expect(nearby.layeredRoads).toBe(true);
  await expect(siteForLock(nearby.metadata.lock)).rejects.toThrow(/Unlinked/u);
  await expect(siteForLock(foreign)).rejects.toThrow(/Unlinked/u);
});

it("can link an independently selected exact reader without opening its neighbours", async () => {
  const alternate = await installSiteProviders([basinSitePack, layeredRoadSitePack]);
  const catalog = alternate.metadata.lock;
  const loadAlternate = vi.fn(() => Promise.resolve(alternate));
  const loadReleased = vi.fn(roadPageSite);
  const read = linkSiteEditions([
    { catalog, load: loadAlternate },
    { catalog: release, load: loadReleased },
  ]);

  expect(read(foreign)).toBeUndefined();
  const first = read(catalog);
  expect(first).toBeDefined();
  expect(read(catalog)).toBe(first);
  await expect(first).resolves.toBe(alternate);
  expect(loadAlternate).toHaveBeenCalledOnce();
  expect(loadReleased).not.toHaveBeenCalled();

  const misplaced = linkSiteEditions([{ catalog, load: loadReleased }]);
  await expect(misplaced(catalog)).rejects.toThrow(/Unlinked/u);
  await expect(misplaced(catalog)).rejects.toThrow(/Unlinked/u);
  expect(loadReleased).toHaveBeenCalledOnce();
  expect(() =>
    linkSiteEditions([
      { catalog, load: loadAlternate },
      { catalog, load: loadReleased },
    ]),
  ).toThrow(/Duplicate/u);
});

it.each([
  { seed: 7399001, yaw: 1 },
  { seed: 4709033, yaw: 0 },
] as const)(
  "replays an independently linked worker survey on a nested road continuation at yaw $yaw",
  async (profile) => {
    const { cold, ports, scope } = await installedRoad(profile, profile.yaw === 0);
    const journal = cold().fork(id("child")).fork(id("return"));
    const head = journal.head(),
      view = journal.read();
    const kit = await siteForLock(head.catalog);
    const group = await restoreRoadGroup(
      journal,
      { ...ports, site: kit },
      { ...scope, timeline: head.timeline },
      signal,
    );
    if (group.kind !== "Ready") throw Error(group.reason);
    const { source } = group;
    expect(source.sourceTimeline).toBe(scope.timeline);
    expect(source.timeline).toBe(head.timeline);
    expect(roadGroupCurrent(group, journal, ports.site)).toBe(false);
    const { plan, request } = await restoreSite(journal, undefined, kit);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error(field.detail);
    const log = new Telemetry("test.road.deployment", false),
      span = log.start("test.road.worker"),
      trace = log.inject(span);
    // No injected worker kit. Only the message scheduler is local; the
    // normal pool, transfer, locks, worker verification and receiver run.
    const worker = transport(log);
    try {
      const near = await materializeSite(
        worker.pool,
        request,
        plan,
        log,
        trace,
        signal,
        "near",
        head.catalog,
      );
      await compare(source, near, plan);
      const open = (catalog: string) =>
        openFrontierReader(worker.pool, request, field, log, trace, catalog);
      const read = await open(head.catalog);
      const full = await read(source.cell, signal);
      if (!full.geometry) throw Error("No exterior page");
      await compare(source, full.geometry);
      const token = await frontierSource(release, request, plan);
      // Another legitimate worker pin must not disclose even a warm
      // source under the previous installation's valid compact address.
      const packet = new TextEncoder().encode(
        canonicalJson({
          op: "frontier.read",
          cell: source.cell,
          version: siteFrontierVersion,
          source: token,
          catalog: (await bundledSite()).metadata.lock,
        }),
      ).buffer;
      const missed = await executeSiteWork(
        { kind: "site.work", version: 1, trace, packet, hash: await packetHash(packet) },
        log,
        signal,
      );
      expect(missed.output.value).toBe("source-missing");
      expect(missed.transfer).toHaveLength(0);
      const warm = await read(source.cell, signal);
      if (!warm.geometry) throw Error("Lost signed page");
      await compare(source, warm.geometry);
      expect(worker.sent.at(-1)).toBeLessThan(Number(worker.sent.at(-2)));
      const delivered = worker.packets.length;
      const wrong = await open(foreign);
      await expect(wrong(source.cell, signal)).rejects.toThrow(/Compute job failed/u);
      expect(worker.packets.length).toBe(delivered);
      expect(worker.detached()).toBe(true);
      expect(roadGroupCurrent(group, journal, kit)).toBe(true);
      expect(journal.head()).toBe(head);
      expect(journal.read()).toBe(view);
    } finally {
      worker.pool.dispose();
      log.finish(span, "ok");
    }
  },
  20000,
);
