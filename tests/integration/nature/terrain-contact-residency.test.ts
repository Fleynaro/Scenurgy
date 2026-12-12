import { createHash } from "node:crypto";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { parseWorldSeed, surfaceCellMetres } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import {
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { terrainContactResidency } from "../../../apps/client/terrain/physics/terrain-contact-residency";
import type { ContactDemand } from "../../../apps/client/terrain/physics/terrain-contact-residency";
import { sampleWindowContacts } from "../../../apps/client/terrain/physics/terrain-native-window";
import { createTerrainRegion, terrainCurrent } from "../../../apps/client/terrain/terrain-region";
import { native } from "../physics/static-contact-scene";

const mid = { x: 0, z: 0 };
const west = { x: -1, z: 0 };
const east = { x: 1, z: 0 };

/** @param claim - Refcounted physical demand. @returns Only a fully verified live pair. */
async function mounted(claim: ContactDemand | undefined) {
  if (claim === undefined || (await claim.ready) !== "Ready") throw Error("No contact claim");
  const parts = claim.read();
  if (parts === undefined) throw Error("No verified native contact");
  return parts;
}

it("shares the exact middle contact between orbit and flight demands and rebuilds only evicted cells", async () => {
  const { authority, journal } = await createTerrainRegion(parseWorldSeed(41017));
  const evidence: { pins: string[]; heights: number[] }[] = [];
  let foreign: ContactDemand | undefined;
  for (const [first, second] of [
    [west, east],
    [east, west],
  ] as const) {
    await native(async (scene, physics) => {
      const observer = new AbortController();
      const session = new AbortController();
      const telemetry = new Telemetry("test.terrain.native-residency", false),
        span = telemetry.start("signed.contact"),
        trace = telemetry.inject(span);
      const dispatches: number[] = [];
      const pins = new Map<number, string>();
      let starts = 0;
      const pool = new ComputePool(
        () => {
          starts++;
          let receive: (result: unknown) => void = () => {
            throw Error("No worker receiver");
          };
          return {
            listen(reply) {
              receive = reply;
            },
            send(command) {
              if (command.kind !== "compute.run") throw Error("Unexpected active cancellation");
              const work: unknown = structuredClone(command.input);
              if (!isTerrainWork(work) || work.resource !== "contact-v1")
                throw Error("No contact work");
              expect(work.detail).toBe(8);
              dispatches.push(work.cell.x);
              void runTerrainWork(work, telemetry, session.signal).then(
                ({ output, transfer }) => {
                  const receipt: unknown = structuredClone(output, { transfer });
                  expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
                  if (!("bytes" in output)) throw Error("No transferred contact data");
                  // Read the host's received bytes, not the now-detached worker view.
                  if (
                    !receipt ||
                    typeof receipt !== "object" ||
                    !("bytes" in receipt) ||
                    !(receipt.bytes instanceof Uint8Array)
                  )
                    throw Error("Missing host bytes");
                  const digest = createHash("sha256").update(receipt.bytes).digest("hex");
                  const prior = pins.get(work.cell.x);
                  if (prior) expect(digest).toBe(prior);
                  pins.set(work.cell.x, digest);
                  receive({
                    kind: "compute.completed",
                    version: 1,
                    id: command.id,
                    output: receipt,
                  });
                },
                () => {
                  receive({ kind: "compute.failed", version: 1, id: command.id });
                },
              );
            },
            dispose() {},
          };
        },
        { jobs: 1, bytes: 128 * 1024, watchdogMs: 2000 },
      );
      const baselineHead = journal.head();
      const bodyCounts: number[] = [];
      const scope = await terrainContactResidency({
        authority,
        scene,
        compute: pool,
        trace,
        current: () => !session.signal.aborted && terrainCurrent(journal, authority),
        observe: (name) => telemetry.observe(name, telemetry.extract(trace)),
        paint: () => {
          bodyCounts.push(physics.getBodies().length);
          return Promise.resolve();
        },
      });
      try {
        if (foreign) expect(scope.replace([mid, first], session.signal, foreign)).toBeUndefined();
        const heights = new Map<number, number>();
        const inspect = (members: Awaited<ReturnType<typeof mounted>>) => {
          expect(sampleWindowContacts(scene, members)).toBe(members.length);
          for (const { x, node } of members) {
            const at = (x + 0.371) * surfaceCellMetres;
            const hit = physics.raycast(
              new Vector3(at, 32, 0.413 * surfaceCellMetres),
              new Vector3(at, -32, 0.413 * surfaceCellMetres),
            );
            expect(hit.hasHit && hit.body === node.physicsBody).toBe(true);
            const prior = heights.get(x);
            if (prior !== undefined) expect(hit.hitPointWorld.y).toBe(prior);
            heights.set(x, hit.hitPointWorld.y);
          }
        };
        // A separate selector can hold the common cell while the camera asks
        // for its pair. Cancel it after joining both; the camera still owns it.
        const watching = scope.acquire([mid], observer.signal);
        const camera = scope.acquire([first, mid], session.signal);
        const views = await mounted(camera);
        const shared = views.find(({ x }) => x === 0);
        const oldOnly = views.find(({ x }) => x === first.x);
        if (!camera || !shared || !oldOnly) throw Error("No original pair");
        expect((await mounted(watching))[0]).toBe(shared);
        observer.abort();
        expect(watching?.read()).toBeUndefined();
        inspect(views);

        // These are the same two overlapping pair requests used by the
        // ordinary terrain renderer when either normal camera crosses.
        const next = scope.replace([mid, second], session.signal, camera);
        const later = await mounted(next);
        if (!next) throw Error("No opposite pair");
        expect(camera.read()).toBeUndefined();
        expect(oldOnly.node.isDisposed()).toBe(true);
        expect(later.find(({ x }) => x === 0)).toBe(shared);
        expect(dispatches.filter((x) => x === 0)).toEqual([0]);
        expect(dispatches).toHaveLength(3);
        expect(physics.getBodies()).toHaveLength(2);
        inspect(later);
        foreign = next;

        const returned = await mounted(scope.replace([mid, first], session.signal, next));
        inspect(returned);
        expect(returned.find(({ x }) => x === 0)).toBe(shared);
        expect(returned.find(({ x }) => x === first.x)).not.toBe(oldOnly);
        expect(dispatches.filter((x) => x === first.x)).toHaveLength(2);
        expect(dispatches.filter((x) => x === 0)).toEqual([0]);
        expect(Math.max(...bodyCounts)).toBe(1); // Old-only body always gone before the new cook.
        expect(starts).toBe(1);
        expect(scope.stats().peakChargedBytes).toBeLessThanOrEqual(3 * 128 * 1024);
        expect(journal.head()).toBe(baselineHead);

        const pinList = [-1, 0, 1].map((x) => pins.get(x) ?? "");
        const heightList = [-1, 0, 1].map((x) => heights.get(x) ?? NaN);
        expect(new Set(pinList).size).toBe(3);
        expect(heightList.every(Number.isFinite)).toBe(true);
        evidence.push({ pins: pinList, heights: heightList });
      } finally {
        observer.abort();
        session.abort();
        await scope.close();
        pool.dispose();
        telemetry.finish(span, "ok");
        await telemetry.shutdown();
      }
      expect(physics.getBodies()).toHaveLength(0);
      expect(scope.stats()).toMatchObject({ units: 0, chargedBytes: 0, leases: 0 });
    });
  }
  expect(evidence[0]).toEqual(evidence[1]);
});
