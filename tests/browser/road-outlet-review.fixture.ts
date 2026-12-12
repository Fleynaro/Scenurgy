import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { siteContext, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { discoverInstalledRoadOutlets } from "../../apps/client/composition/road-sources";
import { roadPageSite } from "../../apps/client/composition/site-installation";
import {
  applyReviewedLayeredRoadCrossing,
  reviewLayeredRoadCrossing,
  roadCrossingDraft,
} from "../../apps/client/composition/transport/road-crossing";
import { readPlayerSlot, savePlayerWorld } from "../../apps/client/player/checkpoint";

/** Publish the original surveyed terrain under its exact writer. No fake
 * outlet, prepared crossing, DOM field or read lease can enter the fixture. */
async function surveyed(withRoad: boolean, signal: AbortSignal) {
  const kit = await roadPageSite(),
    root = playerGenesis(
      allocatePlayerDraft(parseWorldSeed(2597140), crypto.randomUUID()),
      kit.metadata.lock,
    ),
    journal = new WorldJournal(root);
  const original = await siteGeneration(journal, undefined, { installation: kit });
  const result = await original.handle(
    canonicalJson(
      siteDraft(root, {
        size: 19,
        cellSize: 6.25,
        style: { period: 0.7, richness: 0.42, hue: 44 },
        relief: 0,
        vegetation: 0,
        rivers: 0,
        lakes: 0,
        links: [],
        samples: [],
        items: [],
        courses: withRoad
          ? [
              {
                id: "avenue",
                layer: "road",
                vertices: [
                  [11, 0],
                  [11, 7],
                ],
              },
            ]
          : [],
      }),
    ),
    signal,
  );
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  return { journal, root };
}

/** The original survey has no committed transport group. */
export async function saveOutletFixture(withRoad: boolean) {
  const { journal, root } = await surveyed(withRoad, new AbortController().signal);
  const stamp = await savePlayerWorld(journal, await readPlayerSlot());
  if (!stamp) throw Error("Missing survey checkpoint");
  return { stamp, world: root.world, timeline: root.timeline };
}

/** Advance the command cursor independently of the crossing revision. For the
 * broken control, use a genuine tombstone on a real footing so the archive
 * stays structurally valid while the recorded crossing cannot be rehydrated. */
async function maintenance(journal: WorldJournal, remove?: DurableId) {
  const { world, timeline, catalog, writerEpoch } = journal.head();
  const intent = {
    world,
    timeline,
    catalog,
    commandId: parseDurableId(remove ? "fixture:retire-bearing" : "fixture:unused-command", ""),
    hash: await canonicalHash({ remove: remove ?? null }),
  };
  const opened = journal.begin(intent, {
    world,
    timeline,
    continuity: siteContext.continuity,
    roles: [],
    destroyIds: remove ? [remove] : [],
    genesisTypes: [],
    subjectGenesis: [],
  });
  if (opened.kind !== "Attempt") throw Error("Missing fixture permission");
  if (remove)
    journal.commit(
      await journal.prepare(
        opened.attempt,
        { events: [{ kind: "Entity.Destroy", entity: remove }], bindings: {} },
        ({ after }) => after.entity(remove)?.status === "destroyed",
      ),
    );
  else journal.cancelCommand(intent, { world, timeline, commandId: intent.commandId, writerEpoch });
}

/** @param missingFooting - Structurally valid but no longer a live closed group.
 * @returns Real committed identities and the exact checkpoint token, never buffers. */
export async function saveCrossingFixture(missingFooting: boolean) {
  const signal = new AbortController().signal;
  const { journal, root } = await surveyed(true, signal);
  const found = await discoverInstalledRoadOutlets(journal, signal);
  const outlet = found.kind === "Discovered" && found.outlets[0];
  if (!outlet) throw Error("Expected a real survey outlet");
  const draft = roadCrossingDraft(
    journal,
    outlet,
    parseDurableId("fixture:upper-crossing", ""),
    44,
  );
  if (!draft) throw Error("Expected an exact crossing request");
  const reviewed = await reviewLayeredRoadCrossing(journal, outlet, canonicalJson(draft), signal);
  if (reviewed.kind !== "Reviewed") throw Error(canonicalJson(reviewed));
  const committed = await applyReviewedLayeredRoadCrossing(journal, reviewed, signal);
  if (committed.kind !== "Committed") throw Error(canonicalJson(committed));
  const members = Object.values(committed.outcome.bindings);
  const lane = members.find((owner) => journal.read().entity(owner)?.types.includes("roads:Lane"));
  const bearing = members.find((owner) =>
    journal.read().entity(owner)?.types.includes("roads:Bearing"),
  );
  if (!lane || !bearing) throw Error("Expected verified deck and footing owners");
  const crossing = journal.head();
  await maintenance(journal, missingFooting ? bearing : undefined);
  const saved = journal.head();
  const stamp = await savePlayerWorld(journal, await readPlayerSlot());
  if (!stamp) throw Error("Missing crossing checkpoint");
  return {
    stamp,
    world: root.world,
    timeline: root.timeline,
    lane,
    members,
    revision: saved.revision,
    cursor: saved.commandCursor,
    roadRevision: crossing.revision,
    roadCursor: crossing.commandCursor,
  };
}

export { readPlayerSlot };
