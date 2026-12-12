import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft, type PlayerControls } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import {
  installSiteProviders,
  restoreSite,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import {
  bundledSite,
  retainedSites,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { site, siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { planSite } from "../../../apps/client/compute/site";
import { courseReader } from "../../../apps/client/rendering/site/course";
import { packs, session } from "../settlement/promenade-session";
import { transport } from "../assets/site-transport";
import { sample, seed, suffix } from "./course-fields-input";

const release = "b7469e8f2295e85880911ba9f1906b884fca95e6ca6beb14434bb2c50e62d47d";
const signal = new AbortController().signal;
const fields = new Map([["sketch", JSON.stringify(sample)]]);

it("keeps missing registrations and missing inspection authority closed", async () => {
  const kit = await installSiteProviders([...packs].reverse());
  expect(kit.metadata.lock).toBe(release);
  const author = siteAuthoring(() => Promise.resolve(kit));
  const draft = await author.author(seed, suffix, fields);
  const pristine = new WorldJournal(await author.genesis(draft));
  const noNative = await siteGeneration(pristine, undefined, { installation: kit });
  const denied = await noNative.handle(draft.command, signal);
  expect(denied.kind).toBe("Unresolved");
  expect(pristine.head().revision).toBe(0);
  await expect(resolvePlayerCatalog(release, draft, [site])).rejects.toThrow(/unavailable/u);
  const defaultKits = [await bundledSite(), ...(await retainedSites())];
  expect(defaultKits).toHaveLength(4);
  for (const previous of defaultKits) {
    expect(previous.metadata.lock).not.toBe(release);
    expect(previous.promenades).toBeUndefined();
    expect(previous.reaches).toBeUndefined();
  }
  const other = await installSiteProviders(packs.slice(1));
  await expect(siteForLock(other.metadata.lock)).rejects.toThrow(/Unlinked/u);
  expect(playerCapabilities.filter((c) => c.id === site.id)).toEqual([site]);
  await expect(siteForLock(release)).resolves.toMatchObject({ promenades: true, reaches: true });
  await expect(resolvePlayerCatalog(release, draft)).resolves.toMatchObject({
    genesis: { catalog: release },
  });
});

/** Deliberately no kit override: both the proposed path and its physical packet
 * must be independently recognized by the actual client worker installation. */
it("replays a real measured path through the installed worker, with no injected worker grants", async () => {
  const installation = await siteForLock(release);
  const { capability, genesis: root } = await resolvePlayerCatalog(
    release,
    allocatePlayerDraft(seed, suffix),
  );
  const draft = await capability.author(seed, suffix, fields);
  const world = new WorldJournal(root);
  const challenges = new Set<string>();
  for (const fresh of [true, false])
    await session(async (_reader, _peer, log, scene) => {
      const transportOnly = transport(log);
      const span = log.start("test.site.deployed");
      const trace = log.inject(span);
      const read = courseReader(scene, transportOnly.pool, log, trace, () => Promise.resolve());
      const observe: typeof read = (job, stop) => {
        expect(job.catalog).toBe(release);
        expect(challenges.has(job.challenge)).toBe(false);
        challenges.add(job.challenge);
        return read(job, stop);
      };
      try {
        if (fresh) {
          const host = await siteGeneration(
            world,
            (request, stop, receipt) =>
              planSite(transportOnly.pool, request, log, trace, stop, receipt, root.catalog),
            { installation, course: observe },
          );
          const answer = await host.handle(draft.command, signal);
          expect(answer.kind).toBe("Committed");
          expect(world.head().revision).toBe(1);
        } else {
          const cold = WorldJournal.recover(root, structuredClone(world.captureRootCheckpoint()));
          const fork = cold.fork(parseDurableId("player:resume-walk", ""));
          // A real but differently registered presentation must refuse before
          // acquiring any worker or accessing its (deliberately absent) DOM.
          await expect(
            site.open({ kind: "restored", journal: fork }, {} as PlayerControls, log, signal),
          ).rejects.toThrow(/Foreign site projection/u);
          await expect(restoreSite(fork, undefined, installation)).rejects.toThrow();
          const observed = await restoreSite(fork, undefined, installation, {
            read: observe,
            signal,
          });
          expect(observed.request.links).toContainEqual({
            from: "spring",
            to: "seat",
            kind: "connect",
            distance: 1,
            via: "west",
          });
          expect(fork.head().revision).toBe(1);
          expect(fork.head().timeline).not.toBe(root.timeline);
        }
        expect(transportOnly.packets.some((size) => size > 0)).toBe(true);
        expect(transportOnly.detached()).toBe(true);
      } finally {
        transportOnly.pool.dispose();
        log.finish(span, "ok");
      }
    });
  expect(challenges.size).toBe(2);
}, 20000);
