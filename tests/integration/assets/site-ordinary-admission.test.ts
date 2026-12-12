import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it, vi } from "vitest";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import type { Cell } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import {
  frontierContacts,
  prepareFrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import type {
  FrontierReady,
  FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { flightWindow } from "../../../apps/client/terrain/generation/flight-window";
import { native } from "../physics/static-contact-scene";
import { roadSurvey } from "./site-road";
import { transport } from "./site-transport";

const pageLimit = 3 * 1024 * 1024;
const frame = parseDurableId("site:continuation", "");
const owner = parseDurableId("site:ordinary-admission", "");
const signed = ({ x, z }: SurfaceCell): Cell => [x, z];

it.each(["staged", "parked"] as const)(
  "restores the previous native bank after reentrant cancellation of a %s worker window",
  async (kind) => {
    const { request, plan, kit, stock } = await roadSurvey(false);
    const field = planSiteFrontier(request, plan, stock, kit);
    if (field.kind === "Unresolved") throw Error(field.detail);
    const telemetry = new Telemetry("test.ordinary-admission", false),
      span = telemetry.start("signed.native"),
      worker = transport(telemetry, kit),
      lifetime = new AbortController();
    try {
      const read = await openFrontierReader(
        worker.pool,
        request,
        field,
        telemetry,
        telemetry.inject(span),
        kit.metadata.lock,
      );
      await native(async (scene, physics) => {
        const original = buildSiteGeometry(plan, "near", 0, plan.size, undefined, stock);
        const base = await prepareFrontierSolids(scene, field, original, lifetime.signal);
        const contacts = frontierContacts(scene, field, base, () => !lifetime.signal.aborted);
        const mounts: number[] = [];
        const disposed = new Set<FrontierSolids>();
        const stream = flightWindow<FrontierSolids>({
          owner,
          frame,
          recipe: await canonicalHash([kit.metadata.lock, request, plan]),
          cellBytes: pageLimit,
          current: () => !lifetime.signal.aborted,
          async load(cell, signal) {
            const point = signed(cell);
            const { geometry } = await read(point, signal);
            const visualBytes = frontierPacketBytes(geometry);
            const value = await prepareFrontierSolids(
              scene,
              field,
              geometry,
              signal,
              point,
              undefined,
              pageLimit - visualBytes,
            );
            return { value, bytes: visualBytes + value.bytes };
          },
          admit: (centre, pages, demand) => contacts.admit(signed(centre), pages, demand),
          show: (centre) => {
            mounts.push(centre.x);
          },
          turnaround: {
            hide() {},
            verify: (pages) =>
              Promise.resolve(pages.every((p) => p.solids.every((s) => s.shape.live))),
          },
          dispose(page) {
            expect(disposed.has(page)).toBe(false);
            disposed.add(page);
            page.dispose();
          },
        });
        const before = { x: 0, z: 0 },
          west = { x: -1, z: 0 };
        const target = kind === "staged" ? west : before;
        const keep = kind === "staged" ? before : west;
        const members = (ready: FrontierReady) => {
          const snapshot = ready.ground.current();
          if (!snapshot.covered) throw Error("Unverified physical support");
          return physics
            .getBodies()
            .map((body) => snapshot.owners.get(body))
            .sort();
        };
        try {
          expect(await stream.shift(before)).toBe("Ready");
          if (kind === "parked") {
            expect(await stream.shift(west)).toBe("Ready");
            expect(stream.stats().parkedUnits).toBe(5);
          }
          const prior = contacts.ready;
          if (!prior) throw Error("Missing prior native owner");
          const beforeOwners = members(prior);
          expect(beforeOwners.length).toBeGreaterThan(0);
          expect(beforeOwners).not.toContain(undefined);
          const nativeRay = physics.raycast.bind(physics);
          let cancelDuringProbe = true;
          let releasedDuringProbe: number | undefined;
          const fault = vi.spyOn(physics, "raycast").mockImplementation((...args) => {
            const hit = nativeRay(...args);
            if (cancelDuringProbe) {
              cancelDuringProbe = false;
              const count = disposed.size;
              stream.retire(); // Native reply is valid, but this exact window no longer has a demand.
              releasedDuringProbe = disposed.size - count;
            }
            return hit;
          });
          try {
            expect(await stream.shift(target)).toBe("Retired");
          } finally {
            fault.mockRestore();
          }
          expect(releasedDuringProbe, "Havok still held the staged shapes").toBe(0);
          const restored = contacts.ready;
          expect(restored?.centre).toEqual(signed(keep));
          if (!restored) throw Error("Lost previous native window");
          expect(members(restored)).toEqual(beforeOwners);
          expect(prior.ground.current().covered).toBeUndefined();
          expect(mounts).toEqual(kind === "staged" ? [before.x] : [before.x, west.x]);
          expect(stream.stats()).toMatchObject({ units: 25, visibleUnits: 25, leases: 1 });
          expect(disposed.size).toBe(5);
          expect(await stream.shift(target)).toBe("Ready");
          expect(contacts.ready?.centre).toEqual(signed(target));
          expect(worker.detached()).toBe(true);

          if (kind === "staged") {
            // Losing the demand and losing the rollback proof are separate.
            // Fault only probes after the first native transform of the
            // attempted restoration, never the successful candidate query.
            let revoke = true;
            let lostRestore = false;
            const failure = vi.spyOn(physics, "raycast").mockImplementation((...args) => {
              if (lostRestore) throw Error("Injected unavailable restored coverage");
              const hit = nativeRay(...args);
              if (revoke) {
                revoke = false;
                stream.retire();
                scene.onNewTransformNodeAddedObservable.addOnce(() => {
                  lostRestore = true;
                });
              }
              return hit;
            });
            try {
              expect(await stream.shift(before)).toBe("Retired");
              expect(lostRestore).toBe(true);
              expect(contacts.ready).toBeUndefined();
              expect(physics.getBodies()).toHaveLength(0);
              expect(mounts).toEqual([before.x, target.x]);
            } finally {
              failure.mockRestore();
            }
            // Equal signed input does not revive an uncertified native bank.
            expect(await stream.shift(before)).toBe("Failed");
            expect(contacts.ready).toBeUndefined();
          }
        } finally {
          contacts.dispose();
          await stream.close();
          base.dispose();
        }
        expect(physics.getBodies()).toHaveLength(0);
        expect(disposed.size).toBe(stream.stats().providerCalls);
      });
    } finally {
      lifetime.abort();
      worker.pool.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  },
);
