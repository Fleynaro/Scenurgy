import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  installedSite,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { RootCheckpointStore } from "../../apps/client/world/root-checkpoint-store";

/** @returns Measured results from an actual IndexedDB round trip. Using a full survey
 * makes accidental repetition of the terrain in every constraint exceed the archive's
 * ordinary serialization budget, even though each individual command fits easily. */
async function checkSiteArchive() {
  const root = {
    world: parseDurableId("scope:world", ""),
    timeline: parseDurableId("scope:root", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(177),
    catalog: (await installedSite()).metadata.lock,
  };
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { recordConstraints: true });
  const stop = new AbortController().signal;
  const first = siteDraft(root, {
    size: 48,
    cellSize: 2,
    style: { period: 0.45, richness: 0.6, hue: 73 },
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [{ id: "beacon", form: "lamp", pin: [4, 10] }],
  });
  const initial = await host.handle(canonicalJson(first), stop);
  if (initial.kind !== "Committed") throw Error(canonicalJson(initial));
  const [surface] = journal.read().byType("site:Surface", undefined, 2);
  if (!surface) throw Error("Missing retained surface");
  for (let max = 5; max > 0; max--) {
    const result = await host.handle(
      canonicalJson({
        ...first,
        commandId: "scope:ceiling." + String(max),
        shapes: {},
        entities: [
          { id: "ground", type: "site:Surface", reuse: "existing-only", worldRef: surface.id },
          { id: "light", type: "site:Lamp", reuse: "existing-only", worldRef: "site:beacon" },
        ],
        constraints: [author.require("ceiling", "site:limit", "light", max)],
      }),
      stop,
    );
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
  }
  // Use a separate store and a continuation timeline. The camera and all planner
  // objects could now be gone. Nothing except the durable archive crosses this boundary.
  const slot = await new RootCheckpointStore(indexedDB).saveSlot("survey", null, journal);
  const reader = new RootCheckpointStore(indexedDB);
  const stored = await reader.readSlot("survey");
  if (stored?.digest !== slot.digest) throw Error("Failed to reopen the published slot");
  const resumed = await reader.restore(stored.digest, root, parseDurableId("scope:resumed", ""));
  const site = await restoreSite(resumed);
  return {
    kind: "Restored",
    slot,
    tiles: site.plan.tiles.length,
    owners: site.plan.placed.map((p) => p.id),
    limits: site.request.typeLimits?.map((p) => p.max),
    inherited: resumed.inheritedReceipt(root.timeline, parseDurableId("scope:ceiling.1", ""))?.kind,
  };
}

self.onmessage = () => {
  void checkSiteArchive().then(
    (value) => {
      self.postMessage({ ok: true, value });
    },
    (cause: unknown) => {
      self.postMessage({
        ok: false,
        message: cause instanceof Error ? cause.message : "Archive failed",
      });
    },
  );
};
