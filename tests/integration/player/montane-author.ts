import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";

const session = "c45813f3-676a-4212-a173-2247802b4d43";
const signal = new AbortController().signal;

/** @param seed - World seed. @param authored - Only director-controlled fields.
 * @returns Live receipt, journal and genesis to check atomicity on both paths. */
export async function attempt(seed: number, authored: SiteSketch) {
  const context = allocatePlayerDraft(parseWorldSeed(seed), session);
  const current = await bundledSite();
  const { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context);
  const draft = await capability.author(
    context.seed,
    session,
    new Map([["sketch", canonicalJson(authored)]]),
  );
  const writer = await installedWorldGeneration(),
    journal = new WorldJournal(genesis);
  const before = structuredClone(journal.head());
  const result = await writer.handle(journal, draft.command, signal);
  return { result, journal, genesis, before };
}

/** @param seed - World seed. @param authored - Only director-controlled fields.
 * @returns Cold work ticket using the installed catalogue, not an isolated Nature build. */
export async function publish(seed: number, authored: SiteSketch) {
  const { result, journal, genesis } = await attempt(seed, authored);
  expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  const { request, plan } = await restoreSite(cold, undefined, kit);
  return { kit, request, plan };
}
