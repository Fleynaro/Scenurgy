import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import {
  literalElevationCapability,
  restoreRecordedLiteralElevation,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import {
  validatePreparedAsset,
  type GeometryBatch,
  type LocalPose,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import edition from "../../apps/client/composition/site/grade-replay.edition";
import { RootCheckpointStore } from "../../apps/client/world/root-checkpoint-store";
import { mounted } from "../integration/spatial/literal-approach-fixture";
import { profiles, signal } from "../integration/spatial/literal-world-fixture";

const axes = [0, 1, 2] as const;

type Draw = { geometry: GeometryBatch; pose: LocalPose; slots: readonly SurfaceSlot[] };
/** A genuine top-facing emitted triangle, not data exposed by the player view. */
function rayPoint({ geometry, pose, slots }: Draw, id: string): Vec3 {
  const range = geometry.surfaces.find(({ slot }) => slots.find((s) => s.id === slot)?.part === id);
  if (!range) throw Error("No stock optical part");
  for (let at = range.firstIndex; at < range.firstIndex + range.indexCount; at += 3) {
    const u = Number(geometry.indices[at]),
      v = Number(geometry.indices[at + 1]),
      w = Number(geometry.indices[at + 2]);
    if (!(Number(geometry.normals[u * 3 + 1]) >= 0.7)) continue;
    const mean = (k: (typeof axes)[number]) =>
      pose.position[k] +
      (Number(geometry.positions[u * 3 + k]) +
        Number(geometry.positions[v * 3 + k]) +
        Number(geometry.positions[w * 3 + k])) /
        3;
    return [mean(0), mean(1), mean(2)];
  }
  throw Error("No exposed stock top triangle");
}

/** Assemble through the real installed writer, then save using the same checkpoint API
 * as the Player. This test-only producer doesn't supply callbacks to Continue. */
export async function publishGradeCheckpoint(rewrite: boolean) {
  const profile = profiles[0];
  const link = edition[0];
  if (!link) throw Error("Missing grade fixture edition");
  const kit = await link.load();
  if (kit.metadata.lock !== link.catalog) throw Error("Incorrect grade fixture edition");
  const { identity } = allocatePlayerDraft(parseWorldSeed(profile.seed), crypto.randomUUID());
  const { a, request, selection, use } = await mounted(profile, kit, identity);
  const writer = new InstalledLayoutRegistry([literalElevationCapability(kit, use(a.cold).ports)]);
  const answer = await writer.handle(a.cold, request, signal);
  if (answer.kind !== "Committed") throw Error(canonicalJson(answer));
  const upper = answer.outcome.bindings.upper;
  const recipe = await restoreRecordedLiteralElevation(a.cold, kit, selection.wedge, signal);
  const deck = recipe?.stock.find(({ owner }) => owner === upper);
  const wedge = recipe?.prior.find(({ asset }) => asset.owner === selection.wedge);
  if (!upper || !recipe || !deck || !wedge) throw Error("Missing committed grade steel");
  let journal = a.cold;
  if (rewrite) {
    // A structurally valid archive and envelope hash still cannot authorize a moved footing.
    const archive = structuredClone(journal.captureRootCheckpoint());
    const event = archive.batches.at(-1)?.events.find(({ kind }) => kind === "Constraint.Append");
    if (event?.kind !== "Constraint.Append") throw Error("No archive extension");
    const changed = structuredClone(event.constraint.data) as {
      replay: { feet: { groundMm: number }[] };
    };
    const foot = changed.replay.feet[0];
    if (!foot) throw Error("No bounded footing");
    foot.groundMm += 125;
    Object.assign(event.constraint, { data: changed, digest: await canonicalHash(changed) });
    journal = WorldJournal.recover(a.old.genesis, archive);
  }
  const store = new RootCheckpointStore(indexedDB);
  const saved = await store.saveSlot("player.terrain", null, journal);
  const { plan } = await restoreSite(a.cold, undefined, kit);
  const base = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  // Independently obtain expected points and full bounds without using any part of
  // the viewport's road adapter or browser side WebGL state.
  const prior = recipe.prior.map(({ asset, mesh }) => ({
    geometry: mesh.geometry,
    pose: asset.pose,
    slots: validatePreparedAsset(asset.recipe).construction.slots,
  }));
  const extent = { min: [...base.bounds.min], max: [...base.bounds.max] };
  for (const { geometry, pose } of [...prior, ...recipe.stock])
    for (const index of geometry.indices)
      for (const k of axes) {
        const v = Number(geometry.positions[index * 3 + k]) + pose.position[k];
        extent.min[k] = Math.min(Number(extent.min[k]), v);
        extent.max[k] = Math.max(Number(extent.max[k]), v);
      }
  const targets = [
    {
      expect: upper + " · pavement",
      point: rayPoint({ ...deck, slots: deck.construction.slots }, "pavement"),
    },
    {
      expect: selection.wedge + " · road",
      point: rayPoint(
        {
          geometry: wedge.mesh.geometry,
          pose: wedge.asset.pose,
          slots: validatePreparedAsset(wedge.asset.recipe).construction.slots,
        },
        "road",
      ),
    },
  ];
  return {
    world: journal.head().world,
    root: journal.head().timeline,
    slot: saved.digest,
    extent,
    targets,
  };
}
