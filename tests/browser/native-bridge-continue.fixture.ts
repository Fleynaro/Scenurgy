import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { validatePreparedAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { nativeBridgeDraft } from "../../apps/client/composition/transport/native-bridge-contract";
import {
  nativeBridgeGeneration,
  nativeBridgeOwner,
  nativeBridgeSite,
  restoreNativeBridge,
  reviewNativeBridge,
} from "../../apps/client/composition/transport/native-bridge";
import { readSiteSurfaces } from "../../apps/client/rendering/site/physical-surfaces";
import { RootCheckpointStore } from "../../apps/client/world/root-checkpoint-store";
import { cases, wetBridgeSketch } from "../integration/spatial/native-bridge-fixture";

type Triangles = Pick<GeometryBatch, "positions" | "indices">;
const axes = [0, 1, 2] as const;
const vertex = (mesh: Triangles, at: number, k: number) =>
  Number(mesh.positions[3 * Number(mesh.indices[at]) + k]);
const point = (mesh: Triangles, i: number): Vec3 =>
  axes.map((k) => (vertex(mesh, i, k) + vertex(mesh, i + 1, k) + vertex(mesh, i + 2, k)) / 3) as [
    number,
    number,
    number,
  ];

/** Find an interior water triangle well away from the crossing, then compare
 * the real optical ray and the independently extracted native terrain stream.
 * A miss does not depend on whether the read-only Player mounts physics. */
async function waterProbe(
  proof: NonNullable<Awaited<ReturnType<typeof restoreNativeBridge>>>,
  signal: AbortSignal,
) {
  const original = await readSiteSurfaces(proof.original, proof.plan, signal);
  const ground = original?.contacts.find(({ owner }) => owner === null);
  if (!ground || !original) throw Error("Missing original terrain contact");
  for (const batch of proof.original.batches) {
    if (batch.material !== "water") continue;
    for (const water of batch.parts) {
      if (water.part !== "water" || water.owner !== null) continue;
      for (let i = 3 * water.firstFace; i < 3 * (water.firstFace + water.faceCount); i += 3) {
        const target = point(batch, i);
        if (target[2] < -30 || target[2] > -20) continue;
        // Pick inside genuine terrain-provider water, not decorative ripples
        // or against an assumed shoreline. Independently query a finite
        // segment which spans the water datum on both sides.
        const from: Vec3 = [target[0], target[1] + 0.1, target[2]];
        const down: Vec3 = [0, -1, 0];
        const ray = new Ray(new Vector3(...from), new Vector3(...down), 0.2);
        if (original.inspect(from, down, 0.2)?.part !== "water") continue;
        const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
        for (let j = 0; j < ground.indices.length; j += 3) {
          for (const p of axes)
            corners[p].set(
              vertex(ground, j + p, 0),
              vertex(ground, j + p, 1),
              vertex(ground, j + p, 2),
            );
          const hit = ray.intersectsTriangle(...corners);
          if (hit && hit.distance >= 0 && hit.distance <= ray.length)
            throw Error("Optical water also acquired solid native contact");
        }
        return target;
      }
    }
  }
  throw Error("No clear, optically observed water triangle");
}

/** Publish through the normal opt-in host and save a genuine root. Continue
 * sees only the sealed checkpoint, not these measured targets or objects. */
export async function publishWetBridgeCheckpoint() {
  const profile = cases[0];
  const { site, demand } = wetBridgeSketch(profile);
  const [kit, runtime] = await Promise.all([nativeBridgeSite(), nativeBridgeGeneration()]);
  const identity = allocatePlayerDraft(parseWorldSeed(profile.seed), crypto.randomUUID());
  const root = playerGenesis(identity, kit.metadata.lock);
  const journal = new WorldJournal(root);
  const stop = new AbortController().signal;
  const generated = await runtime.handle(journal, siteDraft(root, site), stop);
  if (generated.kind !== "Committed") throw Error(canonicalJson(generated));
  const request = canonicalJson(
    nativeBridgeDraft(journal.head(), parseDurableId("wet-fixture:bridge", ""), demand),
  );
  const review = await reviewNativeBridge(journal, request, stop);
  if (!review) throw Error("No reviewed wet structure");
  const accepted = await runtime.handle(journal, request, stop, review);
  if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
  const owner = nativeBridgeOwner(accepted.outcome.hash);
  const prior = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const proof = await restoreNativeBridge(
    prior.fork(parseDurableId("wet-fixture:probe", "")),
    owner,
    stop,
  );
  if (!proof) throw Error("No cold bridge readback");
  const chosen = proof.geometry.map((mesh) => {
    for (let i = 0; i < mesh.indices.length; i += 3)
      if (Number(mesh.normals[3 * Number(mesh.indices[i]) + 1]) > 0.8)
        return { id: mesh.id, point: point(mesh, i) };
    throw Error("No opaque top face for " + mesh.id);
  });
  const nativeBounds = validatePreparedAsset(proof.asset.recipe).construction.bounds;
  const extent = {
    min: axes.map((k) => Math.min(nativeBounds.min[k], proof.original.bounds.min[k])) as [
      number,
      number,
      number,
    ],
    max: axes.map((k) => Math.max(nativeBounds.max[k], proof.original.bounds.max[k])) as [
      number,
      number,
      number,
    ],
  };
  const water = await waterProbe(proof, stop);
  const saved = await new RootCheckpointStore(indexedDB).saveSlot("player.terrain", null, journal);
  return {
    owner,
    world: root.world,
    root: root.timeline,
    extent,
    chosen,
    water,
    slot: saved.digest,
  };
}
