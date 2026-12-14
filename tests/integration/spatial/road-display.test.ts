import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { Ray } from "@babylonjs/core/Culling/ray";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import type { SiteBatch, SiteMaterial } from "@scenurgy/settlement-pack";
import { geometryBytes, frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import {
  installSiteGround,
  enterSiteGround,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  prepareRoadDisplay,
  type RoadDisplayHost,
} from "../../../apps/client/rendering/site/transport/display";
import { native } from "../physics/static-contact-scene";
import { id } from "./frontier-road-source";
import { faceProbe } from "./road-bank-probes";
import { roadHost } from "./road-stage-fixture";

const samples = [
  { seed: 190777231, yaw: 1, alternate: true },
  { seed: 4173091, yaw: 2, alternate: false },
] as const;
const slots: readonly SiteMaterial[] = [
  "earth",
  "stone",
  "roof",
  "metal",
  "wood",
  "glass",
  "water",
  "cloth",
  "leaf",
  "light",
];

it.each(samples)(
  "prepares one hidden road display without withdrawing the prior survey, yaw $yaw",
  async (sample) => {
    const source = await roadHost(sample, true);
    const { original, plan, anchor, kit, journal, group, head, owner, worker } = source;
    try {
      const surfaces = await readSiteSurfaces(original, plan, owner.signal);
      if (!surfaces) throw Error("Missing retained contacts");
      await native(async (scene, physics) => {
        const local = await installSiteGround(scene, plan, surfaces, owner.signal);
        if (!local || !enterSiteGround(plan, local)) throw Error("Missing live survey actor");
        // Match the real host: an active finite scene and a vacant virtual
        // regional backend belonging to the SAME engine, not two live worlds.
        const regional = new Scene(scene.getEngine(), { virtual: true });
        regional.useRightHandedSystem = true;
        const bytes = await readFile(
          join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
        );
        const plugin = new HavokPlugin(
          false,
          await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
        );
        if (!regional.enablePhysics(Vector3.Zero(), plugin)) throw Error("No regional backend");
        const finishes = new Map(
          slots.map((s) => [s, new PBRMaterial("site-" + s, scene)] as const),
        );
        const batches = new Map<Mesh, SiteBatch>();
        for (const batch of original.batches) {
          const finish = finishes.get(batch.material);
          if (!finish) throw Error("No display lease");
          const mesh = new Mesh(batch.material, scene);
          upload(mesh, batch, finish);
          batches.set(mesh, batch);
        }
        const host: RoadDisplayHost = {
          scene,
          native: regional,
          local,
          original,
          plan,
          journal,
          kit,
          batches,
          finishes,
          request: source.request,
          catalog: head.catalog,
          stock: kit.stock,
          pool: worker.pool,
          telemetry: source.log,
          trace: source.trace,
          current: () => !owner.signal.aborted,
        };
        const entered = local.controller.snapshot(),
          stamp = local.current();
        if (!entered) throw Error("No pose");
        const start = Vector3.FromArray(entered.centre).add(Vector3.Up());
        const ray = new Ray(start, Vector3.Down(), 4);
        const before = scene.pickWithRay(ray);
        expect(before?.hit).toBe(true);
        const bodies = physics.getBodies().slice(),
          active = [...batches];
        const untouched = () => {
          expect(local.controller.snapshot()).toEqual(entered);
          const now = local.current();
          expect([now.epoch, now.tick, now.covered]).toEqual([
            stamp.epoch,
            stamp.tick,
            stamp.covered,
          ]);
          expect(physics.getBodies()).toHaveLength(bodies.length);
          expect(bodies.every((b, i) => physics.getBodies()[i] === b && !b.isDisposed)).toBe(true);
          const support = physics.raycast(start, start.add(ray.direction.scale(4))).body;
          expect(support && now.owners.get(support)).toBe(entered.support);
          expect(scene.pickWithRay(ray)?.pickedMesh).toBe(before?.pickedMesh);
          expect(batches.size).toBe(active.length);
          for (const [mesh, batch] of active) {
            expect(mesh.isEnabled()).toBe(true);
            expect(batches.get(mesh)).toBe(batch);
            expect(mesh.getIndices()).toBe(batch.indices);
          }
          expect(journal.head()).toBe(head);
        };
        const create = vi.spyOn(plugin, "initShape"),
          release = vi.spyOn(plugin, "disposeShape");
        const empty = () => {
          untouched();
          expect(scene.meshes).toHaveLength(active.length);
          expect(regional.meshes).toHaveLength(0);
          expect(create.mock.calls.length).toBe(release.mock.calls.length);
        };
        const signal = new AbortController().signal;
        const prepare = (input = host) => prepareRoadDisplay(input, anchor, anchor.cell, signal);
        try {
          const withoutCompute = { ...host };
          delete withoutCompute.pool;
          await expect(prepare(withoutCompute)).rejects.toThrow("Unavailable road display compute");
          empty();
          const control = new AbortController();
          const stage = await prepareRoadDisplay(host, anchor, anchor.cell, control.signal);
          expect(stage.verify()).toBe(true);
          untouched();
          const signed = source.geometry.batches,
            roads = stage.page.roadBatches;
          if (!roads) throw Error("Missing road stock");
          expect(stage.rows).toHaveLength(signed.length + roads.length);
          expect(new Set(roads.flatMap((b) => b.parts.map((p) => p.owner)))).toEqual(
            new Set(group.stock.map((x) => x.owner)),
          );
          expect(stage.page.solids.map((s) => s.owner)).toEqual([
            group.source.landId,
            ...group.stock.map((x) => x.owner),
          ]);
          expect(stage.signedBytes).toBe(
            frontierPacketBytes(source.geometry) + geometryBytes(signed) + 128 + stage.page.bytes,
          );
          const earth = original.batches.filter(
            (b) =>
              b.material === "earth" &&
              b.parts.some((p) => p.owner === null && p.part === "geologic-section"),
          );
          expect(stage.masks.length).toBeGreaterThan(0);
          expect(stage.masks).toHaveLength(earth.length);
          expect(stage.retainedBytes).toBe(
            2 * geometryBytes(original.batches) +
              geometryBytes(earth) +
              earth.reduce((sum, b) => sum + b.indices.byteLength, 0) +
              128 +
              stage.base.bytes,
          );
          expect(stage.retainedBytes).toBeLessThan(5 * 1024 * 1024);
          expect(stage.signedBytes).toBeLessThan(3 * 1024 * 1024);
          for (const row of [...stage.rows, ...stage.masks]) {
            expect(row.mesh.isEnabled()).toBe(false);
            expect(batches.has(row.mesh)).toBe(false);
          }
          // Directly challenge Babylon's disabled holders, not the active
          // scene pick. One independent contactable point on each original
          // survey, deck and structural owner must reach a real indexed face.
          expect(create.mock.calls.length).toBe(
            2 * (stage.base.solids.length + stage.page.solids.length),
          );
          for (const member of [undefined, ...group.stock]) {
            const selected = stage.rows.filter(
              (r) => r.batch.parts[0]?.owner === (member?.owner ?? null),
            );
            const { point, n } = faceProbe(
              member ? selected.map((r) => r.batch) : signed,
              member?.kind === "bearing",
              [0, 0],
            );
            const probe = new Ray(point.add(n.scale(0.02)), n.scale(-1), 0.04);
            const hit = selected
              .map((r) => r.mesh.intersects(probe))
              .find((p) => p.hit && p.faceId >= 0 && Math.abs(p.distance - 0.02) < 0.0002);
            expect(hit?.pickedPoint?.subtract(point).length()).toBeLessThan(0.0002);
          }
          const mask = stage.masks[0],
            road = roads[0],
            land = stage.rows[0];
          const cut = mask?.mesh.getIndices();
          if (!mask || !cut || !road || !land) throw Error("Missing candidate");
          expect(mask.mesh.position.asArray()).toEqual([
            -group.source.origin[0],
            0,
            -group.source.origin[1],
          ]);
          const prior = batches.get(mask.previous);
          if (!prior) throw Error("No previous earth");
          expect(mask.batch.positions.buffer).not.toBe(prior.positions.buffer);
          expect(cut).not.toBe(prior.indices);
          const part = prior.parts.find((p) => p.owner === null && p.part === "geologic-section");
          if (!part) throw Error("No exterior section");
          const k = 3 * part.firstFace + 2;
          expect(cut[k]).toBe(0);
          cut[k] = Number(prior.indices[k]);
          expect(stage.verify()).toBe(false);
          cut[k] = 0;
          expect(stage.verify()).toBe(true);
          for (const values of [land.batch.normals, road.colors, mask.batch.colors]) {
            const original = Number(values[0]);
            values[0] = original === 0.25 ? 0.75 : 0.25;
            expect(stage.verify()).toBe(false);
            values[0] = original;
            expect(stage.verify()).toBe(true);
          }
          // Even correct arrays cannot serve a moved or externally enabled holder.
          land.mesh.setEnabled(true);
          expect(stage.verify()).toBe(false);
          land.mesh.setEnabled(false);
          land.mesh.position.x += 0.25;
          expect(stage.verify()).toBe(false);
          land.mesh.position.x -= 0.25;
          land.mesh.rotation.y = 0.25;
          expect(stage.verify()).toBe(false);
          land.mesh.rotation.y = 0;
          land.mesh.scaling.z = -1;
          expect(stage.verify()).toBe(false);
          land.mesh.scaling.z = 1;
          expect(stage.verify()).toBe(true);
          control.abort();
          expect(stage.verify()).toBe(false);
          expect([...stage.base.solids, ...stage.page.solids].every((s) => !s.shape.live)).toBe(
            true,
          );
          stage.dispose();
          empty();
          await expect(
            prepareRoadDisplay(host, anchor, anchor.cell, signal, {
              signed: stage.signedBytes - 1,
            }),
          ).rejects.toThrow();
          await expect(
            prepareRoadDisplay(host, anchor, anchor.cell, signal, {
              retained: stage.retainedBytes - 1,
            }),
          ).rejects.toThrow();
          empty();
          const dispatches = worker.sent.length;
          await expect(prepare({ ...host, plan: { ...plan } })).rejects.toThrow();
          await expect(prepare({ ...host, request: { ...host.request } })).rejects.toThrow();
          await expect(prepare({ ...host, kit: { ...kit } })).rejects.toThrow();
          await expect(
            prepare({ ...host, journal: journal.fork(id("foreign-view")) }),
          ).rejects.toThrow();
          await expect(prepare({ ...host, native: scene })).rejects.toThrow();
          await expect(prepare({ ...host, rasterCuts: true })).rejects.toThrow();
          await expect(
            prepareRoadDisplay(host, anchor, [anchor.cell[0] + 1, anchor.cell[1]], signal),
          ).rejects.toThrow();
          await expect(
            prepareRoadDisplay(host, { ...anchor }, anchor.cell, signal),
          ).rejects.toThrow();
          // The source itself can be mutated before the receiver is invoked.
          // Neither the current substrate nor a new hash of it is authority.
          for (const values of [prior.colors, prior.normals]) {
            const x = Number(values[0]);
            values[0] = x === 0.25 ? 0.75 : 0.25;
            await expect(prepare()).rejects.toThrow("Unverified road optical");
            values[0] = x;
          }
          const labels = prior.parts;
          expect(labels.length).toBeGreaterThan(1);
          const first = labels[0],
            second = labels[1];
          if (!first || !second) throw Error("Missing labels");
          const id1 = first.part,
            id2 = second.part;
          expect(id1).not.toBe(id2);
          Reflect.set(first, "part", id2);
          Reflect.set(second, "part", id1);
          await expect(prepare()).rejects.toThrow("Unverified road optical");
          Reflect.set(first, "part", id1);
          Reflect.set(second, "part", id2);
          expect(worker.sent.length).toBe(dispatches);
          empty();
          // Fail AFTER Babylon has updated the hidden indices. The live
          // mesh, its CPU storage and every native body must still be intact.
          const method: TypedPropertyDescriptor<Mesh["setIndices"]> | undefined =
            Object.getOwnPropertyDescriptor(Mesh.prototype, "setIndices");
          const set = method?.value;
          if (!set) throw Error("Missing Babylon index setter");
          let failed = false;
          const patch = vi.spyOn(Mesh.prototype, "setIndices").mockImplementation(function (
            this: Mesh,
            ...args
          ) {
            const result = set.apply(this, args);
            if (args[3] && !this.isEnabled()) {
              failed = true;
              throw Error("Interrupted standby cut");
            }
            return result;
          });
          try {
            await expect(prepare()).rejects.toThrow("Interrupted standby cut");
          } finally {
            patch.mockRestore();
          }
          expect(failed).toBe(true);
          empty();
          // Corrupt a visual-only stream *after* the retained proof was
          // captured but while the independent signed worker answer is held.
          const lag = worker.holdNext();
          const changed = prepare();
          const resume = await Promise.race([
            lag,
            changed.then(() => {
              throw Error("No pending visual");
            }),
          ]);
          const oldNormal = Number(prior.normals[0]);
          prior.normals[0] = oldNormal === 0.25 ? 0.75 : 0.25;
          resume();
          try {
            await expect(changed).rejects.toThrow("Damaged queued display");
          } finally {
            prior.normals[0] = oldNormal;
          }
          empty();
          const stop = new AbortController();
          const delivered = worker.holdNext();
          const pending = prepareRoadDisplay(host, anchor, anchor.cell, stop.signal);
          const send = await Promise.race([
            delivered,
            pending.then(() => {
              throw Error("Worker not held");
            }),
          ]);
          stop.abort();
          send();
          await expect(pending).rejects.toThrow();
          empty();
        } finally {
          create.mockRestore();
          release.mockRestore();
          local.dispose();
          regional.dispose();
        }
      });
    } finally {
      source.dispose();
    }
  },
  20000,
);
