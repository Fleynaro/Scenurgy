import { expect } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import {
  installedTerrainPortals,
  restoreTerrainPortal,
  terrainPortalDraft,
  terrainPortalGeneration,
} from "@scenurgy/nature-pack/portals";
import { WorldJournal } from "@scenurgy/world";

/** @param signal - Exact owning World lifetime. @returns The real portal mesh, capture stamp
 * and eye used by player sight. No test-only collider, stock or optical worker job. */
export async function opticalPortalSnapshot(signal: AbortSignal) {
  const { catalog } = await installedTerrainPortals();
  const genesis = {
    world: parseDurableId("test:sight-compute", ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(68745109),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(genesis);
  const generation = await terrainPortalGeneration(world);
  const door = terrainPortalDraft(world.head(), {
    from: [1, 8.5],
    to: [11, 8.5],
    widthM: 3,
    headroomM: 4,
  });
  expect(await generation.handle(canonicalJson(door), signal)).toMatchObject({ kind: "Committed" });
  const reader = WorldJournal.recover(genesis, structuredClone(world.captureRootCheckpoint()));
  const portal = await restoreTerrainPortal(reader, signal);
  const asset = portal && reader.read().asset(portal.owner);
  if (!portal || !asset) throw Error("Missing actual portal");
  const head = reader.head();
  const snapshot = {
    stamp: {
      world: head.world,
      timeline: head.timeline,
      frame: portal.frame,
      worldRevision: head.revision,
      tick: 0,
      snapshotEpoch: head.writerEpoch,
    },
    covered: [{ min: [0, -2, 0], max: [12, 7, 12] }],
    instances: [
      {
        id: portal.owner,
        pose: asset.pose,
        prepared: validatePreparedAsset(asset.recipe),
        built: {
          schemaVersion: 1,
          recipe: asset.recipe.digest,
          level: 0,
          geometry: [portal.mesh.geometry],
        },
        thinSheets: [],
      },
    ],
  } as const;
  return {
    snapshot,
    eye: { eye: [6.25, portal.metrics.floorMm / 1000 + 1.431, 8.671], yaw: 0, pitch: 0 } as const,
    current: () => reader.head() === head,
  };
}
