import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { roadPageSite } from "../../apps/client/composition/site-installation";
import { readPlayerSlot, savePlayerWorld } from "../../apps/client/player/checkpoint";

/** Publish only the original surveyed terrain under its existing exact writer.
 * The test cannot insert a fake outlet, prepared crossing, DOM field, or read lease. */
export async function saveOutletFixture(withRoad: boolean) {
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
    new AbortController().signal,
  );
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const stamp = await savePlayerWorld(journal, await readPlayerSlot());
  if (!stamp) throw Error("Missing survey checkpoint");
  return { stamp, world: root.world, timeline: root.timeline };
}

export { readPlayerSlot };
