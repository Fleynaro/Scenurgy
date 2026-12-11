import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  installedTerrainPortals,
  restoreTerrainPortal,
  terrainPortalDraft,
  terrainPortalGeneration,
} from "@scenurgy/world-host/terrain-portals";
import { describe, expect, it } from "vitest";
import { measureStaticSurfaces } from "../../../apps/client/rendering/static-surfaces/projection";
import { inspectTerrainPortal } from "../../../apps/client/player/capabilities/subtractive-ground";

/** The player renderer's contract is given only recovered, already-committed mesh bytes.
 * It shares no role IDs, scene routing, or fixture options with the headless generator. */
describe("cold World terrain portal projection", () => {
  it("keeps frame metres and rechecks rendering limits without starting generation again", async () => {
    const { catalog } = await installedTerrainPortals();
    const signal = new AbortController().signal;
    const genesis = {
      world: parseDurableId("test:portal-projection", ""),
      timeline: parseDurableId("test:main", ""),
      seed: parseWorldSeed(41007),
      catalog,
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
    const root = new WorldJournal(genesis);
    const operation = await terrainPortalGeneration(root);
    const request = terrainPortalDraft(root.head(), {
      from: [9, 2],
      to: [9, 11],
      widthM: 2,
      headroomM: 2,
    });
    expect(await operation.handle(canonicalJson(request), signal)).toMatchObject({
      kind: "Committed",
    });
    const cold = WorldJournal.recover(genesis, {
      head: root.head(),
      batches: root.batches(undefined, 2),
      receipts: root.commandReceipts(undefined, 2),
    });
    const portal = await restoreTerrainPortal(cold, signal);
    if (!portal) throw Error("No checked retained portal");
    expect(inspectTerrainPortal(cold, portal, true)).toMatchObject({
      partial: true,
      effects: [],
      entities: [
        {
          role: "section",
          owner: portal.owner,
          provider: "rock:materializeEarth",
          detail: {
            clearWidthM: 2,
            headroomM: 2,
            lengthM: 9,
            actualPath: {
              vertices: [
                [9, 2],
                [9, 11],
              ],
            },
            witness: portal.witness,
          },
        },
      ],
    });
    // The detached proof is already in frame metres. Adding a second origin transform would
    // move the entrance independently of the World witness, so the default is exact zero.
    const surface = { id: portal.owner, frame: portal.frame, geometry: portal.mesh.geometry };
    const report = measureStaticSurfaces({ frame: portal.frame, surfaces: [surface] });
    expect(report).toMatchObject({
      frame: portal.frame,
      surfaces: 1,
      triangles: portal.mesh.geometry.indices.length / 3,
    });
    expect(report.bounds.min[2]).toBeLessThan(portal.placement.from[1]);
    expect(report.bounds.max[2]).toBeGreaterThanOrEqual(portal.placement.to[1]);
    // The same XYZ array is not a witness in a different admitted local frame.
    expect(() =>
      measureStaticSurfaces({
        frame: parseDurableId("other:frame", ""),
        surfaces: [surface],
      }),
    ).toThrow(/frame/i);
    expect(cold.head().commandCursor).toBe(1);
  });
});
