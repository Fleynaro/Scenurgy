import { expect, it } from "vitest";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "@scenurgy/contracts";
import type { Cell, SiteBatch } from "@scenurgy/settlement-pack";
import {
  createSolidRayQuery,
  type SolidRayDomain,
} from "../../../apps/client/physics/physical-ray";
import { staticChannel } from "../../../apps/client/physics/static-banks";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { SolarLight } from "../../../apps/client/rendering/atmosphere/solar-light";
import {
  frontierContacts,
  inspectRoadWindow,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker, type SiteGround } from "../../../apps/client/rendering/site/native-ground";
import { inspectResident } from "../../../apps/client/rendering/site/resident-sight";
import { native } from "../physics/static-contact-scene";
import { read } from "./frontier-road-source";
import { faceProbe } from "./road-bank-probes";
import { type FramePages, type Page, withFramePages } from "./road-frame-pages";
import { roadHost } from "./road-stage-fixture";

const cases = [
  { seed: 53709431, yaw: 0, alternate: true },
  { seed: 98744393, yaw: 1, alternate: false },
] as const;

/** @param actor - Existing finite or first regional controller.
 * @param direction - Unit survey outlet. @param steps - Ordinary fixed ticks. */
function walk(actor: SiteGround, direction: Cell, steps: number) {
  for (let i = 0; i < steps; i++) {
    actor.advance();
    const result = actor.controller.step(actor.current(), direction);
    if (result.kind !== "Moved") throw Error("Missed crossing " + String(i));
  }
}

/** @param store - Actual previously paid survey and signed rows.
 * @param pages - Exactly one physical window. @param ground - Real controller and scope.
 * @param origin - Native basis of THIS bank. Optical positions never rebase.
 * @returns An epoch snapshot. No selected getter consults mutable scene membership. */
function frame(
  store: FramePages,
  pages: readonly Page[],
  ground: Pick<SiteGround, "controller" | "current">,
  origin: Cell,
) {
  const batches = new Map<AbstractMesh, SiteBatch>();
  for (const row of [...store.retained, ...pages.flatMap((p) => p.rows)])
    batches.set(row.mesh, row.batch);
  const data = [...batches.keys()];
  const casters = data.filter(
    (m) => batches.get(m)?.material !== "water" && batches.get(m)?.material !== "glass",
  );
  Object.freeze(data);
  Object.freeze(casters);
  const pose = ground.controller.snapshot();
  if (!pose || !ground.current().covered) throw Error("Missing bank traveller");
  return Object.freeze({
    pages,
    ground,
    origin,
    batches,
    pose,
    casters,
    main: Object.freeze({ data, length: data.length }),
  });
}
type Frame = ReturnType<typeof frame>;

/** @param scene - One existing NullEngine viewport. @param first - Initial
 * mounted frame. @returns A TEST-ONLY reader. Babylon executes real mesh
 * selection, picking and shadow-list lookup; this does not read pixels. */
function camera(scene: Scene, first: Frame) {
  const eye = new TargetCamera("fixed", new Vector3(0, 400, 0.01), scene);
  eye.setTarget(Vector3.Zero());
  eye.mode = Camera.ORTHOGRAPHIC_CAMERA;
  eye.orthoTop = eye.orthoRight = 260;
  eye.orthoBottom = eye.orthoLeft = -260;
  eye.maxZ = 850;
  scene.activeCamera = eye;
  const sun = new SolarLight("fixed", new Vector3(0.12, -0.95, 0.1).normalize(), scene);
  sun.shadowFrustumSize = 600;
  const gen = new ShadowGenerator(128, sun);
  sun.project({ center: Vector3.Zero(), span: 540 });
  const map = gen.getShadowMap();
  if (!map) throw Error("No shadow pass");
  let live = first,
    pinned: Frame | undefined;
  type Ticket = { from: Frame; candidate: Frame };
  let ticket: Ticket | undefined,
    preparing = false;
  const read = () => pinned ?? live;
  const accepts = (m: AbstractMesh) => read().batches.has(m);
  scene.pointerDownPredicate = scene.pointerUpPredicate = scene.pointerMovePredicate = accepts;
  const seen: Frame[] = [],
    shadow: Frame[] = [];
  let observe: (() => void) | undefined;
  scene.onAfterActiveMeshesEvaluationObservable.add(() => observe?.());
  scene.getActiveMeshCandidates = () => {
    const held = read();
    seen.push(held);
    return held.main;
  };
  map.getCustomRenderList = () => {
    const held = read();
    shadow.push(held);
    return held.casters;
  };
  return {
    read,
    request(candidate: Frame) {
      return (ticket = Object.freeze({ from: live, candidate }));
    },
    publish(expected: Ticket, prepare: () => boolean) {
      if (pinned || preparing || ticket !== expected) return false;
      preparing = true;
      try {
        const { candidate } = expected;
        if (
          !prepare() ||
          !candidate.ground.current().covered ||
          !live.ground.current().covered ||
          candidate.ground.controller.snapshot() !== candidate.pose ||
          live.ground.controller.snapshot() !== live.pose ||
          ticket !== expected ||
          live !== expected.from
        )
          return false;
        // No Babylon writes, observer installation, disposal or notification
        // between the final token check and the shared selection change.
        live = candidate;
        return true;
      } finally {
        if (ticket === expected) ticket = undefined;
        preparing = false;
      }
    },
    paint(check: () => void) {
      if (pinned || preparing) throw Error("Reentered draw");
      const target = live;
      seen.length = shadow.length = 0;
      pinned = target;
      observe = check;
      try {
        scene.render();
        expect(seen.length).toBeGreaterThan(0);
        expect(shadow.length).toBeGreaterThan(0);
        expect([...seen, ...shadow].every((r) => r === target)).toBe(true);
        const actual = scene.getActiveMeshes();
        expect(actual.length).toBe(target.main.length);
        expect(actual.data.slice(0, actual.length).every((m) => target.batches.has(m))).toBe(true);
      } finally {
        observe = undefined;
        pinned = undefined;
      }
    },
  };
}

/** @param selected - Live selection for this entire read.
 * @param present - A true entering or leaving edge page.
 * @param other - Unique edge page absent here, but still allocated.
 * @param scene - Actual render scene.
 * Check a real triangle: a disabled row in the wrong pointer predicate
 * can still be picked by Babylon even if the active camera omits it. */
function edge(selected: Frame, present: Page, other: Page, scene: Scene) {
  for (const page of [present, other]) {
    const { point, n } = faceProbe(
      page.rows.map((r) => r.batch),
      false,
      page.offset,
    );
    const ray = new Ray(point.add(n.scale(0.03)), n.scale(-1), 0.06);
    for (const predicate of [
      scene.pointerDownPredicate,
      scene.pointerUpPredicate,
      scene.pointerMovePredicate,
      (m: AbstractMesh) => selected.batches.has(m),
    ]) {
      const hit = scene.pickWithRay(ray, predicate);
      expect(hit?.hit).toBe(page === present);
      if (page === present) {
        expect(page.rows.some((r) => r.mesh === hit?.pickedMesh)).toBe(true);
        expect(selected.casters.some((m) => m === hit?.pickedMesh)).toBe(true);
      }
    }
  }
}

it.each(cases)(
  "pins one optical and native frame through interrupted road selection, yaw $yaw",
  async (sample) => {
    const source = await roadHost(sample, true);
    const { anchor, group, owner } = source;
    const { field, cell } = anchor;
    try {
      const survey = await read(source.journal, sample, 0.125, source.kit);
      const [dx, dz] = survey.mouth.out;
      const [x, , z] = survey.at(0, 0.125, 0);
      const next: Cell = [cell[0] - dz, cell[1] + dx];
      await native((scene) =>
        withFramePages(source, scene, async (store, physics) => {
          const { local, regional, origin, base } = store;
          const start = local.controller.snapshot();
          if (!start) throw Error("Missing pose");
          const steps = Math.round(
            ((x + origin[0] - start.centre[0]) * dx + (z + origin[1] - start.centre[2]) * dz) /
              siteWalker.stepMetres,
          );
          walk(local, [dx, dz], steps - 60);
          const a = await store.window(cell);
          const physical = frontierContacts(
            regional,
            field,
            base,
            () => !owner.signal.aborted,
            local,
            anchor,
          );
          let standby: ReturnType<typeof inspectRoadWindow> | undefined;
          let controller: ReturnType<typeof createGroundedTraversal> | undefined;
          try {
            expect(
              physical.admit(
                cell,
                a.map((p) => p.solids),
              ),
              physical.rejection,
            ).toBe(true);
            const first = physical.ready;
            if (!first) throw Error("No initial bank");
            walk(first.ground, [dx, dz], 60);
            for (const r of [...store.retained, ...a.flatMap((p) => p.rows)])
              r.mesh.setEnabled(true);
            expect(store.valid(a)).toBe(true);
            const old = frame(store, a, first.ground, first.origin);
            expect(old.pose.support).toBe(group.source.landId);
            const view = camera(scene, old);
            const before = [...physics.getBodies()];
            const b = await store.window(next);
            const added = b.filter((p) => !a.includes(p));
            const removed = a.filter((p) => !b.includes(p));
            const overlap = a.filter((p) => b.includes(p));
            const count = (list: Page[]) => list.reduce((n, p) => n + p.bytes, 0);
            expect([store.cache.size, added.length, removed.length, overlap.length]).toEqual([
              30, 5, 5, 20,
            ]);
            const total = count([...store.cache.values()]);
            expect(store.retainedBytes).toBeGreaterThan(base.bytes);
            expect(total).toBe(count(a) + count(b) - count(overlap));
            expect(total).toBeLessThanOrEqual(30 * 3 * 1024 * 1024);
            const entering = added.find((p) => p.rows.length),
              leaving = removed.find((p) => p.rows.length);
            if (!entering || !leaving) throw Error("No real entering or leaving rows");
            const inspect = () => {
              const f = view.read();
              const stamp = f.ground.current(),
                pose = f.ground.controller.snapshot();
              expect(pose).toEqual(f.pose);
              expect(stamp.epoch).toBe(f.pose.epoch);
              expect(stamp.tick).toBe(old.pose.tick);
              expect(staticChannel(regional, stamp.owners)).toBe(f === old ? 1 : 2);
              const ray = createSolidRayQuery(
                regional,
                () => view.read().ground.current(),
                1,
                siteWalker.endpointError,
              );
              const u = x + origin[0] - f.origin[0],
                v = z + origin[1] - f.origin[1];
              for (const [y, id] of [
                [0.125, group.source.landId],
                [6.25, "quarry:terrace"],
              ] as const) {
                expect(
                  ray({ ...stamp, from: [u, y + 0.04, v], to: [u, y - 0.04, v] }),
                ).toMatchObject({ kind: "Hit", owner: id });
              }
              expect(inspectResident(f.batches, [x, 6.31, z], [0, -1, 0], 0.12)?.owner).toBe(
                "quarry:terrace",
              );
              edge(f, f === old ? leaving : entering, f === old ? entering : leaving, scene);
            };
            // The display is fixed at the original road frame. Measure only
            // the short occupied prism at the crossing, not empty space or a
            // complete path through the candidate 25-cell bank.
            const candidate = () => {
              const bank = inspectRoadWindow(
                regional,
                anchor,
                2,
                base,
                next,
                b.map((p) => p.solids),
              );
              standby = bank;
              const [atX, y, atZ] = old.pose.centre;
              const u = atX + old.origin[0] - bank.origin[0],
                v = atZ + old.origin[1] - bank.origin[1];
              const centre: Vec3 = [u, y, v];
              const current = (): SolidRayDomain => ({
                frame: old.pose.frame,
                epoch: old.pose.epoch + 1,
                tick: old.pose.tick,
                owners: bank.owners,
                covered: bank.current()
                  ? { min: [u - 1, -2, v - 1], max: [u + 1, 9, v + 1] }
                  : undefined,
              });
              controller = createGroundedTraversal(regional, current, siteWalker);
              expect(controller.adopt(current(), { centre, support: old.pose.support }).kind).toBe(
                "Placed",
              );
              expect(physics.getBodies()).toHaveLength(first.bodies + bank.count);
              return frame(store, b, { controller, current }, bank.origin);
            };
            const prepare = () => {
              for (const p of added) for (const r of p.rows) r.mesh.setEnabled(true);
              return (
                store.valid(a) && store.valid(b) && !!standby?.current() && physical.ready === first
              );
            };
            const abandoned = candidate();
            const failed = view.request(abandoned);
            const switchingMesh = entering.rows[0]?.mesh;
            if (!switchingMesh) throw Error("No new mesh");
            let interrupted = 0;
            const observer = switchingMesh.onEnabledStateChangedObservable.add(() => {
              interrupted++;
              expect(view.read()).toBe(old);
              inspect();
              expect(view.publish(failed, prepare)).toBe(false);
              throw Error("after actual enable");
            });
            expect(() => view.publish(failed, prepare)).toThrow("after actual enable");
            switchingMesh.onEnabledStateChangedObservable.remove(observer);
            expect(interrupted).toBe(1);
            expect(switchingMesh.isEnabled()).toBe(true);
            controller?.dispose();
            standby?.dispose();
            expect(physics.getBodies()).toHaveLength(before.length);
            expect(
              before.every((body, i) => !body.isDisposed && physics.getBodies()[i] === body),
            ).toBe(true);
            expect(view.read()).toBe(old);
            inspect();
            const incoming = candidate();
            const stale = view.request(incoming),
              ticket = view.request(incoming);
            expect(view.publish(stale, prepare)).toBe(false);
            expect(view.publish(failed, prepare)).toBe(false);
            expect(prepare()).toBe(true);
            let reads = 0;
            view.paint(() => {
              reads++;
              expect(view.read()).toBe(old);
              inspect();
              expect(view.publish(ticket, prepare)).toBe(false);
            });
            expect(reads).toBe(1);
            expect(view.read()).toBe(old);
            expect(view.publish(ticket, prepare)).toBe(true);
            expect(view.read()).toBe(incoming);
            expect(incoming.pose.epoch).toBe(old.pose.epoch + 1);
            expect(before.every((b) => !b.isDisposed)).toBe(true);
            expect(store.cache.size).toBe(30);
            view.paint(() => {
              expect(view.read()).toBe(incoming);
              inspect();
            });
            // Retirement is a separate, later operation, not part of the
            // reference change. Dispose bodies before the last owner of a shape.
            physical.dispose();
            for (const p of removed) p.dispose();
            expect(before.every((b) => b.isDisposed)).toBe(true);
            if (!standby) throw Error("Missing carried bank");
            expect(physics.getBodies()).toHaveLength(standby.count);
            expect(store.cache.size).toBe(25);
            expect(count([...store.cache.values()])).toBe(count(b));
            expect(store.valid(b)).toBe(true);
            view.paint(() => {
              expect(view.read()).toBe(incoming);
              inspect();
            });
            expect(source.journal.head()).toBe(source.head);
          } finally {
            controller?.dispose();
            standby?.dispose();
            physical.dispose();
          }
        }),
      );
    } finally {
      source.dispose();
    }
  },
  30000,
);
