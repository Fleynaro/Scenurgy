import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  nativeConnectGeneration,
  nativeConnectSite,
  restoreNativeConnection,
} from "../../apps/client/composition/transport/native-connect";
import {
  nativeConnectDraft,
  nativeConnectorOwner,
} from "../../apps/client/composition/transport/native-connect-contract";
import { RootCheckpointStore } from "../../apps/client/world/root-checkpoint-store";

/** Test-only producer. Continue authenticates and independently opens the saved
 * World through its public UI; this producer does not inject any view objects. */
export async function publishNativeRouteCheckpoint() {
  const [kit, runtime] = await Promise.all([nativeConnectSite(), nativeConnectGeneration()]);
  const identity = allocatePlayerDraft(parseWorldSeed(71104), crypto.randomUUID());
  const root = playerGenesis(identity, kit.metadata.lock);
  const journal = new WorldJournal(root);
  const stop = new AbortController().signal;
  const generated = await runtime.handle(
    journal,
    siteDraft(root, {
      size: 20,
      cellSize: 4.5,
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      style: { period: 0.7, richness: 0.5, hue: 213 },
      samples: [],
      links: [],
      items: [{ id: "planter", form: "street-fixtures:Planter", pin: [7, 11] }],
      courses: [
        {
          id: "first",
          layer: "road",
          vertices: [
            [2, 7],
            [5, 7],
          ],
        },
        {
          id: "second",
          layer: "road",
          vertices: [
            [12, 7],
            [17, 7],
          ],
        },
      ],
    }),
    stop,
  );
  if (generated.kind !== "Committed") throw Error(canonicalJson(generated));
  const demand = canonicalJson(
    nativeConnectDraft(journal.head(), parseDurableId("native-fixture:connect", ""), {
      stations: [
        [5, 7],
        [12, 7],
      ],
      widthMm: 2000,
      gradePermille: 120,
      headroomMm: 2750,
    }),
  );
  const answer = await runtime.handle(journal, demand, stop);
  if (answer.kind !== "Committed") throw Error(canonicalJson(answer));
  const owner = nativeConnectorOwner(answer.outcome.hash);
  const proof = await restoreNativeConnection(journal, owner, stop);
  if (!proof) throw Error("No independently checked native Route");
  const targets = proof.geometry.map(({ id, positions, normals, indices }) => {
    // Aim inside a genuine top-facing SDK triangle, not at an assumed cell
    // centre or a ray reported by the Player, so edges don't choose the soil.
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * Number(indices[i]);
      const b = 3 * Number(indices[i + 1]);
      const c = 3 * Number(indices[i + 2]);
      if (Number(normals[a + 1]) < 0.8) continue;
      const mean = (k: number) =>
        (Number(positions[a + k]) + Number(positions[b + k]) + Number(positions[c + k])) / 3;
      const point: Vec3 = [mean(0), mean(1), mean(2)];
      return { id, point };
    }
    throw Error("No artist-authored top triangle for " + id);
  });
  const saved = await new RootCheckpointStore(indexedDB).saveSlot("player.terrain", null, journal);
  return {
    owner,
    world: root.world,
    root: root.timeline,
    extent: proof.original.bounds,
    targets,
    slot: saved.digest,
  };
}
