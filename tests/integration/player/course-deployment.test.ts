import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft, type PlayerControls } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  installSiteProviders,
  restoreSite,
  siteLayoutCapability,
  strataSitePack,
} from "@scenurgy/settlement-pack/specialists";
import {
  bundledSite,
  retainedSites,
  siteForLock,
  layeredSite,
  layeredCatalog,
  routeSite,
} from "../../../apps/client/composition/site-installation";
import { site, siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { planSite } from "../../../apps/client/compute/site";
import { courseReader } from "../../../apps/client/rendering/site/course";
import { altered } from "../settlement/site-source";
import { packs, session } from "../settlement/promenade-session";
import { transport } from "../assets/site-transport";
import { grove, sample, seed, suffix } from "./course-fields-input";

const release = "b7469e8f2295e85880911ba9f1906b884fca95e6ca6beb14434bb2c50e62d47d";
const signal = new AbortController().signal;
const fields = new Map([["sketch", JSON.stringify(sample)]]);

it("keeps missing registrations and missing inspection authority closed", async () => {
  const kit = await installSiteProviders([...packs].reverse());
  expect(kit.metadata.lock).toBe(release);
  const author = siteAuthoring(() => Promise.resolve(kit));
  const draft = await author.author(seed, suffix, fields);
  const pristine = new WorldJournal(await author.genesis(draft));
  const noNative = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const denied = await noNative.handle(pristine, draft.command, signal);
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

const groundFields = new Map([["sketch", JSON.stringify(grove)]]);
it("binds the entire regional package and refuses a neighbouring or partial grant", async () => {
  const exact = await layeredSite();
  expect(exact.metadata.lock).toBe(
    "98f69583f86de77c8893e280d9907380617f9abaef6a5c7c9c6410aad4af8a91",
  );
  const assembled = await installSiteProviders([strataSitePack, ...packs].reverse());
  expect(assembled.metadata.lock).toBe(exact.metadata.lock);
  expect(await siteForLock(exact.metadata.lock)).toBe(exact);
  const wrong = await installSiteProviders([strataSitePack, ...packs.slice(1)]);
  await expect(siteForLock(wrong.metadata.lock)).rejects.toThrow(/Unlinked/u);
  await expect(siteForLock("0" + layeredCatalog.slice(1))).rejects.toThrow(/Unlinked/u);
  const prior = await routeSite();
  expect(prior.metadata.lock).toBe(release);
  expect(prior.strata).toBeUndefined();
  const basic = siteAuthoring(routeSite);
  await expect(basic.author(seed, suffix, groundFields)).rejects.toThrow();
  const original = await basic.author(seed, suffix, fields);
  const candidate = siteAuthoring(layeredSite);
  await expect(candidate.review(original, original.command)).rejects.toThrow();
  expect((await basic.author(seed, suffix, fields)).hash).toBe(original.hash);
});

/** Deliberately no kit override: both the proposed path and its physical packet
 * must be independently recognized by the actual client worker installation.
 * @param catalog - Exact regional or earlier walk grant. */
async function replay(catalog: string) {
  const installation = await siteForLock(catalog);
  const regional = catalog === layeredCatalog;
  const rootFields = regional ? groundFields : fields;
  const capability = regional
    ? siteAuthoring(layeredSite)
    : (await resolvePlayerCatalog(catalog, allocatePlayerDraft(seed, suffix))).capability;
  const draft = await capability.author(seed, suffix, rootFields);
  const root = await capability.genesis(draft);
  expect(root.catalog).toBe(catalog);
  const world = new WorldJournal(root);
  const challenges = new Set<string>();
  for (const fresh of [true, false])
    await session(async (_reader, _peer, log, scene) => {
      const transportOnly = transport(log);
      const span = log.start("test.site.deployed");
      const trace = log.inject(span);
      const read = courseReader(scene, transportOnly.pool, log, trace, () => Promise.resolve());
      const observe: typeof read = (job, stop) => {
        expect(job.catalog).toBe(catalog);
        expect(challenges.has(job.challenge)).toBe(false);
        challenges.add(job.challenge);
        return read(job, stop);
      };
      try {
        if (fresh) {
          const ports = { course: observe };
          const link = siteLayoutCapability(
            installation,
            (request, stop, receipt) =>
              planSite(transportOnly.pool, request, log, trace, stop, receipt, root.catalog),
            ports,
          );
          // Changing the host's options after linking cannot substitute a reader.
          ports.course = () => Promise.resolve(undefined);
          const host = new InstalledLayoutRegistry([link]);
          const other = new WorldJournal({ ...root, catalog: (await bundledSite()).metadata.lock });
          await expect(host.handle(other, draft.command, signal)).resolves.toEqual({
            kind: "Unresolved",
            reason: "Unsupported",
          });
          expect(other.head().revision).toBe(0);
          expect(transportOnly.sent).toHaveLength(0);
          expect(challenges.size).toBe(0);
          const answer = await host.handle(world, draft.command, signal);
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
          if (regional) {
            // The old measured authority can consume the same raw meshes.
            // It cannot restore a field-bearing journal or impersonate the
            // source grant by re-sealing only the terrain recipe.
            await expect(
              restoreSite(fork, undefined, await routeSite(), { read: observe, signal }),
            ).rejects.toThrow(/Unsupported site edition/u);
            const swapped = await altered(world.captureRootCheckpoint(), (data) => {
              const source = data.siteSource;
              if (!source) throw Error("Lost the named source");
              return {
                ...data,
                siteSource: { ...source, ir: { ...source.ir, catalog: release } },
              };
            });
            const wrong = WorldJournal.recover(root, swapped);
            await expect(
              restoreSite(wrong, undefined, installation, { read: observe, signal }),
            ).rejects.toThrow();
            expect(challenges.size).toBe(1);
            expect(transportOnly.sent).toHaveLength(0);
          }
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
          if (regional) {
            expect(observed.plan.tiles[3 * 17 + 4]?.vegetation).toBe(0.618);
            expect(observed.plan.tiles[3 * 17 + 5]?.vegetation).toBe(0);
            for (const x of [7, 8, 9]) expect(observed.plan.tiles[6 * 17 + x]?.road).toBe(true);
          }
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
}

it.each([release, layeredCatalog])(
  "replays an independently registered path under %s",
  replay,
  20000,
);
