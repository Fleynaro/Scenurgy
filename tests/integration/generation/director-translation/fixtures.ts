import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import type { TranslationTransport } from "@scenurgy/world-host/director-translation";
import { WorldJournal } from "@scenurgy/world";
import {
  installedTerrainPortals,
  portalContext,
  portalScope,
  terrainPortalDraft,
  terrainPortalGeneration,
} from "@scenurgy/world-host/terrain-portals";
import { installedTerrain } from "../../../../apps/client/terrain/generation/terrain-design";
import {
  terrainGeneration,
  terrainGenerationDraft,
  terrainInputAuthority,
} from "../../../../apps/client/terrain/generation/terrain-generation";
import { terrainGenesis } from "../../../../apps/client/terrain/terrain-region";

/** These fixtures author the exact ordinary requests independently of the text backend. */
export async function terrain() {
  const { metadata } = await installedTerrain(),
    journal = new WorldJournal(await terrainGenesis(parseWorldSeed("41017")));
  const full: GenerationDraft = {
    ...terrainGenerationDraft(journal.head(), 1.5),
    expectedRevision: 0,
    seed: "41017",
  };
  return {
    metadata,
    journal,
    full,
    auth: terrainInputAuthority(journal.head()),
    coordinator: await terrainGeneration(journal),
  };
}
/** A second installation has unrelated shapes, geometry and authority coordinates. */
export async function passage() {
  const { catalog, metadata } = await installedTerrainPortals();
  const journal = new WorldJournal({
    world: parseDurableId("test:translation", ""),
    timeline: parseDurableId("test:timeline", ""),
    catalog,
    seed: parseWorldSeed(41007),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  });
  const head = journal.head(),
    full = terrainPortalDraft(head, { from: [9, 2], to: [9, 11], widthM: 2, headroomM: 2 });
  return {
    metadata,
    journal,
    full,
    auth: {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: head.catalog,
      context: portalContext,
      scope: portalScope,
      allowPartial: false,
    },
    coordinator: await terrainPortalGeneration(journal),
  };
}

/** Scripted transport is confined to tests. It maps fixture answers, not English keywords in production. */
export const scripted = (text: string): TranslationTransport => ({
  translate: () => Promise.resolve(text),
});
export const prompt = "🏞️ Подробнее: 150 см рельефа";
export const source = { start: 0, end: prompt.length };
export const proposal = (edits: readonly unknown[], assumptions: readonly string[] = []): string =>
  canonicalJson({ kind: "proposal", edits, assumptions });
export const constraint = (value: unknown) => ({ target: "constraints", value, source });
export function deferred<T>() {
  let complete: ((value: T) => void) | undefined;
  const promise = new Promise<T>((resolve) => {
    complete = resolve;
  });
  return {
    promise,
    resolve: (value: T) => {
      if (!complete) throw Error("Uninitialized test latch");
      complete(value);
    },
  };
}
