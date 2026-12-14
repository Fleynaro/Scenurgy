import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it, vi } from "vitest";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierOrigin } from "@scenurgy/settlement-pack/frontier";
import {
  frontierPacketBytes,
  geometryBytes,
  siteOutputBytes,
} from "../../../apps/client/compute/site/packet";
import { createUprightSweep } from "../../../apps/client/physics/capsule-sweep";
import {
  createSolidRayQuery,
  type SolidRayDomain,
} from "../../../apps/client/physics/physical-ray";
import {
  prepareFrontierSolids,
  inspectRoadWindow,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { anchorRoadGroup } from "../../../apps/client/rendering/site/transport/anchor";
import { cookPair, mountStaticBank } from "../../../apps/client/physics/static-banks";
import { native } from "../physics/static-contact-scene";
import { read, type Survey } from "./frontier-road-source";
import { faceProbe, inspectBanks, type Bank } from "./road-bank-probes";
import { roadHost } from "./road-stage-fixture";

const signal = new AbortController().signal;
const cases = [
  { seed: 371807113, yaw: 2, alternate: false },
  { seed: 288103770, yaw: 0, alternate: true },
] as const;
type Host = Awaited<ReturnType<typeof roadHost>>;

/** @param scene - Actual native host. @param bank - One of the simultaneous
 * body populations. @param host - Cold World. @param survey - Independent
 * coordinates at the two-level crossing. Claims only this small interior box. */
function checkCrossing(scene: Scene, bank: Bank, host: Host, survey: Survey) {
  const { source } = host.group;
  const point = (y: number): Vec3 => {
    const [x, , z] = survey.at(0, y, 0);
    return [x + source.origin[0] - bank.origin[0], y, z + source.origin[1] - bank.origin[1]];
  };
  const [x, , z] = point(0);
  const state: SolidRayDomain = {
    frame: source.frame,
    tick: 0,
    epoch: 1,
    owners: bank.owners,
    covered: { min: [x - 1, -2, z - 1], max: [x + 1, 10, z + 1] },
  };
  let current = state;
  const ray = createSolidRayQuery(scene, () => current, 3, 1e-5);
  const sweep = createUprightSweep(scene, () => current, {
    radius: 0.32,
    height: 1.76,
    maxDistance: 3,
    endpointError: 1e-5,
  });
  try {
    for (const [y, owner] of [
      [0.125, source.landId],
      [6.25, "quarry:terrace"],
    ] as const) {
      // An actor does not choose its bank. Even a coincident new surface
      // cannot supply another window's blocked start or travel.
      const query = { ...state, from: point(y + 1.05), to: point(y - 0.05), collideWith: 4 };
      expect(ray(query)).toMatchObject({ kind: "Hit", owner });
      expect(sweep.check(query)).toMatchObject({ kind: "Blocked", owner, initial: false });
      expect(sweep.check({ ...query, from: point(y + 0.855) })).toMatchObject({
        kind: "Blocked",
        owner,
        initial: true,
      });
      current = { ...state, owners: { ...bank.owners } };
      expect(ray(query).kind).toBe("Incomplete");
      expect(sweep.check(query).kind).toBe("Incomplete");
      current = state;
    }
  } finally {
    sweep.dispose();
  }
}

it.each(cases)(
  "isolates two complete signed windows in the same Havok scene at yaw $yaw",
  async (sample) => {
    const host = await roadHost(sample, true);
    const { journal, kit, plan, anchor, original, group } = host;
    const { field, cell } = anchor;
    const pin = await read(journal, sample, 0.125, kit);
    try {
      await native(async (scene, physics) => {
        const pages = new Map<string, FrontierSolids>();
        const base = await prepareFrontierSolids(
          scene,
          field,
          original,
          signal,
          undefined,
          undefined,
          undefined,
          anchor,
        );
        const points = new Map([["survey:land", faceProbe(original.batches, false, [0, 0])]]);
        const inspect = inspectBanks(scene, physics, points);
        let charge = 0,
          delta = 0;
        const cells = async (centre: Cell) => {
          const list: FrontierSolids[] = [];
          for (let z = -2; z <= 2; z++)
            for (let x = -2; x <= 2; x++) {
              const here: Cell = [centre[0] + x, centre[1] + z];
              const key = here.join(":");
              let stage = pages.get(key);
              if (!stage) {
                const { geometry } = await host.read(here, signal);
                stage = await prepareFrontierSolids(
                  scene,
                  field,
                  geometry,
                  signal,
                  here,
                  undefined,
                  undefined,
                  anchor,
                );
                pages.set(key, stage);
                const packet = frontierPacketBytes(geometry) + (geometry ? 128 : 16) + stage.bytes;
                expect(packet).toBeLessThanOrEqual(3 * 1024 * 1024);
                charge += packet;
                if (geometry) {
                  const origin = frontierOrigin(plan, here);
                  points.set("frontier:" + key, faceProbe(geometry.batches, false, origin));
                  const source = await readSiteSurfaces(
                    geometry,
                    { placed: [], cellSize: plan.cellSize, size: 8 },
                    signal,
                  );
                  if (!source) throw Error("No measured land");
                  const terrain = source.contacts.reduce(
                    (sum, p) => sum + p.positions.byteLength + p.indices.byteLength,
                    0,
                  );
                  delta += terrain;
                  if (stage.roadBatches) {
                    const stock = group.stock.reduce(
                      (sum, p) =>
                        sum + p.collision.positions.byteLength + p.collision.indices.byteLength,
                      0,
                    );
                    delta += stock;
                    const visual = group.stock.reduce(
                      (sum, { geometry: g }) =>
                        sum + g.positions.byteLength + g.normals.byteLength + g.indices.byteLength,
                      0,
                    );
                    expect(stage.bytes).toBe(
                      2 * (terrain + stock) +
                        visual +
                        128 +
                        4096 * group.stock.length +
                        geometryBytes(stage.roadBatches),
                    );
                    for (const row of group.stock)
                      points.set(
                        row.owner,
                        faceProbe(
                          stage.roadBatches.filter((b) => b.parts[0]?.owner === row.owner),
                          row.kind === "bearing",
                          origin,
                        ),
                      );
                  } else expect(stage.bytes).toBe(terrain * 2);
                }
              }
              list.push(stage);
            }
          return list;
        };
        let live: Bank | undefined, candidate: Bank | undefined;
        try {
          expect(base.bytes + geometryBytes(original.batches) + 128).toBeLessThanOrEqual(
            siteOutputBytes,
          );
          const initial = await cells(cell);
          const part = base.solids[0];
          if (!part) throw Error("Missing original");
          expect(() =>
            mountStaticBank(scene, anchor, 1, [{ ...part, x: 0, z: 0 }], () => true),
          ).toThrow(/Invalid native pair/);
          expect(() => cookPair(scene, anchor, part.owner, () => part.shape)).toThrow(/Reissued/);
          expect(physics.getBodies()).toHaveLength(0);
          live = inspectRoadWindow(scene, anchor, 1, base, cell, initial);
          const prior = inspect.check(live, 1);
          const before = [...physics.getBodies()];
          checkCrossing(scene, live, host, pin);
          const target: Cell = [cell[0] + 1, cell[1]];
          const next = await cells(target);
          expect(pages.size).toBe(30);
          expect(delta).toBeGreaterThan(0);
          expect(charge).toBeLessThan(30 * 3 * 1024 * 1024);
          // Request all 25 real addresses, not just the old cells with a
          // shifted centre. All this land is genuine; the group is absent.
          const away: Cell = [cell[0] + 3, cell[1]];
          const distant = await cells(away);
          expect(pages.size).toBe(40);
          expect(distant.every((p) => !p.roadBatches)).toBe(true);
          const released = vi.spyOn(physics.getPhysicsPlugin(), "disposeShape");
          const create = vi.spyOn(physics.getPhysicsPlugin(), "initBody");
          try {
            const selected = pages.get(cell.join(":"));
            if (!selected) throw Error("Missing nominated slot");
            await expect(
              prepareFrontierSolids(
                scene,
                field,
                host.geometry,
                signal,
                cell,
                undefined,
                selected.bytes - 1,
                anchor,
              ),
            ).rejects.toThrow(/allowance/);
            expect(released).toHaveBeenCalledTimes(10);
            expect(() => inspectRoadWindow(scene, anchor, 2, base, away, distant)).toThrow(
              /Off-window/,
            );
            const other = anchorRoadGroup(journal, kit, group, host, { paired: true });
            expect(() => inspectRoadWindow(scene, other, 2, base, target, next)).toThrow(
              /Unregistered/,
            );
            expect(() =>
              inspectRoadWindow(
                scene,
                anchor,
                2,
                base,
                target,
                next.filter((p) => p !== selected),
              ),
            ).toThrow(/Unregistered/);
            expect(() => inspectRoadWindow(scene, anchor, 2, base, target, initial)).toThrow(
              /Incomplete/,
            );
            expect(() =>
              inspectRoadWindow(
                scene,
                anchor,
                2,
                base,
                target,
                next.map((p) => (p === selected ? { ...p } : p)),
              ),
            ).toThrow(/Incomplete/);
            expect(() => inspectRoadWindow(scene, anchor, 1, base, target, next)).toThrow(
              /Unavailable/,
            );
            const stranger = new Scene(scene.getEngine(), { virtual: true });
            try {
              expect(() => inspectRoadWindow(stranger, anchor, 2, base, target, next)).toThrow(
                /Unregistered/,
              );
            } finally {
              stranger.dispose();
            }
            expect(create).not.toHaveBeenCalled();
            expect(before.every((b, i) => physics.getBodies()[i] === b)).toBe(true);
            expect(live.current()).toBe(true);
          } finally {
            released.mockRestore();
            create.mockRestore();
          }
          // Simulate a real registration failure only after earlier candidate
          // bodies have reached the native scene. No old shape is reassigned.
          const plugin = physics.getPhysicsPlugin();
          const set = plugin.setShape.bind(plugin);
          let added = 0;
          const late = vi.spyOn(plugin, "setShape").mockImplementation((body, shape) => {
            if (++added === 5) throw Error("late attach failure");
            set(body, shape);
          });
          try {
            expect(() => inspectRoadWindow(scene, anchor, 2, base, target, next)).toThrow(
              /late attach/,
            );
            expect(added).toBe(5);
            expect(physics.getBodies()).toHaveLength(before.length);
            expect(before.every((b, i) => physics.getBodies()[i] === b && !b.isDisposed)).toBe(
              true,
            );
            expect(live.current()).toBe(true);
            inspect.check(live, 1);
          } finally {
            late.mockRestore();
          }
          candidate = inspectRoadWindow(scene, anchor, 2, base, target, next);
          expect(physics.getBodies()).toHaveLength(live.count + candidate.count);
          const repeated = inspect.check(live, 1),
            nextBodies = inspect.check(candidate, 2);
          inspect.check(live, 4);
          inspect.check(candidate, 4);
          let common = 0;
          for (const [id, body] of prior) {
            expect(repeated.get(id)).toBe(body);
            const second = nextBodies.get(id);
            if (second) {
              common++;
              expect(second.shape).not.toBe(body.shape);
            }
          }
          expect(common).toBe(22);
          checkCrossing(scene, live, host, pin);
          checkCrossing(scene, candidate, host, pin);
          candidate.dispose();
          expect(physics.getBodies()).toHaveLength(before.length);
          expect(before.every((b, i) => physics.getBodies()[i] === b && !b.isDisposed)).toBe(true);
          inspect.check(live, 1);
          checkCrossing(scene, live, host, pin);
          const intruder = new TransformNode("unregistered", scene);
          const foreign = new PhysicsBody(intruder, PhysicsMotionType.STATIC, false, scene);
          try {
            expect(live.current()).toBe(false);
            expect(() => inspectRoadWindow(scene, anchor, 2, base, target, next)).toThrow(
              /Foreign/,
            );
          } finally {
            foreign.dispose();
            intruder.dispose();
          }
          const leaf = before[0]?.shape;
          if (!leaf) throw Error("Expected prior body");
          leaf.filterMembershipMask = 2;
          expect(live.current()).toBe(false);
          expect(() => inspectRoadWindow(scene, anchor, 2, base, target, next)).toThrow(/Foreign/);
        } finally {
          candidate?.dispose();
          live?.dispose();
          inspect.dispose();
          base.dispose();
          for (const page of pages.values()) page.dispose();
        }
        expect(physics.getBodies()).toHaveLength(0);
        expect(scene.meshes).toHaveLength(0);
        expect(scene.transformNodes).toHaveLength(0);
      });
    } finally {
      host.dispose();
    }
  },
  30000,
);
