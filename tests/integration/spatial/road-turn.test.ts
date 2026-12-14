import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import HavokPhysics from "@babylonjs/havok";
import type { Cell, SiteMaterial } from "@scenurgy/settlement-pack";
import { buildFrontierBlock, frontierOrigin } from "@scenurgy/settlement-pack/frontier";
import { SolarLight } from "../../../apps/client/rendering/atmosphere/solar-light";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { openRoadTurns } from "../../../apps/client/rendering/site/transport/custody";
import { RoadTurnMesh, RoadTurnScene } from "../../../apps/client/rendering/site/transport/turn";
import type { RoadDisplayHost } from "../../../apps/client/rendering/site/transport/display";
import { read } from "./frontier-road-source";
import { faceProbe } from "./road-bank-probes";
import { withPairedScene } from "./road-frame-pages";
import { roadHost } from "./road-stage-fixture";

const trials = [
  { seed: 614207931, yaw: 1, alternate: true, tangent: 1, retirement: "interrupted" },
  { seed: 92735481, yaw: 2, alternate: false, tangent: -1, retirement: "clean" },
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

type Source = Awaited<ReturnType<typeof roadHost>>;

/** @param scene - Same engine as the real native survey.
 * @param source - Restored finite geometry. @returns An actual scene,
 * ortho camera and depth target; NullEngine is not a pixel oracle. */
function optics(scene: RoadTurnScene, source: Source) {
  const eye = new TargetCamera("above", new Vector3(0, 400, 0.01), scene);
  eye.setTarget(Vector3.Zero());
  eye.mode = Camera.ORTHOGRAPHIC_CAMERA;
  eye.orthoTop = eye.orthoRight = 260;
  eye.orthoBottom = eye.orthoLeft = -260;
  eye.maxZ = 850;
  scene.activeCamera = eye;
  const sun = new SolarLight("daylight", new Vector3(0.12, -0.95, 0.1).normalize(), scene);
  sun.shadowFrustumSize = 600;
  sun.project({ center: Vector3.Zero(), span: 540 });
  const map = new ShadowGenerator(128, sun).getShadowMap();
  if (!map) throw Error("Missing depth map");
  const finishes = new Map(slots.map((s) => [s, new PBRMaterial("site-" + s, scene)] as const));
  const batches = new Map(
    source.original.batches.map((b) => {
      const mat = finishes.get(b.material);
      if (!mat) throw Error("No survey finish");
      const m = new RoadTurnMesh("finite:" + b.material, scene);
      upload(m, b, mat);
      return [m, b] as const;
    }),
  );
  return { map, batches, finishes };
}

/** @param source - True signed field. @param tangent - Cell shift.
 * @param out - Directed mouth. @returns Two rays in opposite exclusive
 * strips, well away from any common page and based on independently
 * generated ground triangles, not the view's list or its ownership mask. */
function edgeRays(source: Source, tangent: Cell, out: Cell) {
  const {
    anchor: { field, cell },
    plan,
  } = source;
  const [x, z] = frontierOrigin(plan, cell);
  return [-2, 3].map((n) => {
    const at: Cell = [cell[0] + n * tangent[0] + 2 * out[0], cell[1] + n * tangent[1] + 2 * out[1]];
    const [u, v] = frontierOrigin(plan, at);
    const geom = buildFrontierBlock(field, at).geometry;
    if (!geom) throw Error("Missing exterior proof");
    const probe = faceProbe(geom.batches, false, [u - x, v - z]);
    return new Ray(probe.point.add(probe.n.scale(0.03)), probe.n.scale(-1), 0.06);
  });
}

it.each(trials)(
  "elects native and optical membership once at yaw $yaw, $retirement retirement",
  async (sample) => {
    const source = await roadHost(sample, true),
      engine = new NullEngine(),
      scene = new RoadTurnScene(engine);
    try {
      const { anchor, plan, group, journal, kit, original, request, owner, worker, log, trace } =
        source;
      const { cell } = anchor;
      const survey = await read(journal, sample, 0.125, kit),
        { out } = survey.mouth;
      const [dx, dz] = out;
      const tangent: Cell = [-sample.tangent * dz, sample.tangent * dx];
      const target: Cell = [cell[0] + tangent[0], cell[1] + tangent[1]];
      const [x, , z] = survey.at(0, 0.125, 0);
      const [u, v] = frontierOrigin(plan, cell);
      const edges = edgeRays(source, tangent, out);
      const entering = edges[1];
      if (!entering) throw Error("Missing entering strip");
      const bytes = await readFile(
        join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
      );
      scene.useRightHandedSystem = true;
      expect(
        scene.enablePhysics(
          Vector3.Zero(),
          new HavokPlugin(false, await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer })),
        ),
      ).toBe(true);
      const { finishes, batches, map } = optics(scene, source);
      await withPairedScene(source, scene, async (regional, local, physics) => {
        const host: RoadDisplayHost = {
          scene,
          native: regional,
          journal,
          kit,
          local,
          original,
          request,
          plan,
          stock: kit.stock,
          catalog: kit.metadata.lock,
          pool: worker.pool,
          telemetry: log,
          trace,
          finishes,
          batches,
          current: () => !owner.signal.aborted,
        };
        const start = local.controller.snapshot();
        if (!start) throw Error("No survey pose");
        const distance = (x + u - start.centre[0]) * dx + (z + v - start.centre[2]) * dz;
        const steps = Math.round(distance / siteWalker.stepMetres) - 60;
        expect(steps).toBeGreaterThan(0);
        for (let i = 0; i < steps; i++) {
          local.advance();
          expect(local.controller.step(local.current(), out).kind).toBe("Moved");
        }
        const pose = local.controller.snapshot();
        if (!pose) throw Error("No carrier");

        // A distinct, legitimately issued cold pin with the SAME public fields
        // cannot install its own rows into this owner's view.
        const stranger = await roadHost(sample, true);
        try {
          expect(stranger.anchor.witness).toEqual(anchor.witness);
          const sent = worker.sent.length;
          await expect(
            openRoadTurns(host, stranger.anchor, target, owner.signal, map),
          ).rejects.toThrow();
          expect(worker.sent).toHaveLength(sent);
          expect(physics.getBodies()).toHaveLength(0);
          expect(local.controller.snapshot()).toBe(pose);
        } finally {
          stranger.dispose();
        }
        const view = await openRoadTurns(host, anchor, target, owner.signal, map);
        try {
          scene.render();
          const first = await view.request(owner.signal);
          expect(first.elect()).toBe(true);
          expect(view.sample()).toMatchObject({
            turn: 1,
            tick: pose.tick,
            logical: pose.centre,
            painted: false,
          });
          expect(view.advance(out)).toBeUndefined();
          scene.render();
          expect(view.sample()?.painted).toBe(true);
          for (let j = 0; j < 60; j++) expect(view.advance(out)?.kind).toBe("Moved");
          const crossing = view.sample();
          expect(crossing).toMatchObject({
            turn: 1,
            tick: pose.tick + 60,
            support: group.source.landId,
          });
          const old = [...physics.getBodies()];
          const oldVisible = new Set(scene.meshes.filter((m) => m.isEnabled()));
          const oldRows = new Set(scene.meshes);
          const failed = await view.request(owner.signal);
          const newRow = scene.meshes.find((m) => !oldRows.has(m));
          if (!(newRow instanceof RoadTurnMesh)) throw Error("No new upload");
          expect(view.stats()).toMatchObject({ leases: 2, units: 30 });
          function check(turn: 1 | 2) {
            const s = view.sample();
            expect(s).toMatchObject({
              turn,
              tick: crossing?.tick,
              support: group.source.landId,
              logical: crossing?.logical,
              local: crossing?.local,
            });
            for (const [y, id] of [
              [0.125, group.source.landId],
              [6.25, "quarry:terrace"],
            ] as const)
              expect(view.ray([x, y + 0.04, z], [x, y - 0.04, z])).toMatchObject({
                kind: "Hit",
                owner: id,
                stamp: { epoch: turn },
              });
            expect(view.inspect([x, 6.31, z], [0, -1, 0], 0.12)?.owner).toBe("quarry:terrace");
            for (const [n, r] of edges.entries()) {
              for (const filter of [
                undefined,
                scene.pointerDownPredicate,
                scene.pointerUpPredicate,
                scene.pointerMovePredicate,
                view.accepts,
              ]) {
                const hit = scene.pickWithRay(r, filter);
                expect(hit?.hit).toBe(n + 1 === turn);
              }
            }
          }

          // Leave the first incoming raw bit enabled. Neither ordinary
          // Babylon default picks nor render-pass consumers can observe it.
          let withheld = false;
          const enabled = newRow.onEnabledStateChangedObservable.add(() => {
            withheld =
              newRow.armed() &&
              !newRow.isEnabled() &&
              !view.accepts(newRow) &&
              view.sample()?.turn === 1 &&
              !failed.elect() &&
              !scene.pickWithRay(entering)?.hit;
            throw Error("Injected after local enable");
          });
          try {
            expect(failed.elect()).toBe(false);
          } finally {
            newRow.onEnabledStateChangedObservable.remove(enabled);
          }
          expect(withheld).toBe(true);
          expect(newRow.armed()).toBe(true);
          expect(view.sample()).toEqual(crossing);
          expect(scene.meshes.every((m) => m.isEnabled() === oldVisible.has(m))).toBe(true);
          expect(physics.getBodies().every((b, i) => b === old[i])).toBe(true);
          check(1);

          const withdrawn = new AbortController();
          const abandoned = await view.request(withdrawn.signal);
          withdrawn.abort();
          expect(abandoned.elect()).toBe(false);
          const invalid = await view.request(owner.signal);
          scene.renderingManager.maintainStateBetweenFrames = true;
          try {
            expect(invalid.elect()).toBe(false);
          } finally {
            scene.renderingManager.maintainStateBetweenFrames = false;
          }
          const stale = await view.request(owner.signal);
          const operation = new AbortController();
          const actual = await view.request(operation.signal);
          expect(stale.elect()).toBe(false);
          expect(failed.elect()).toBe(false);
          expect(() => {
            map.render();
          }).toThrow(/Off-turn/);

          // Exercise actual Babylon callbacks, including the points BEFORE
          // the new active set is evaluated and AFTER depth target binding.
          // A nested selection request must fail even in the last observer.
          let expected: 1 | 2 = 1;
          const seen: string[] = [];
          const observe = (name: string) => {
            seen.push(name);
            expect(view.sample()?.turn).toBe(expected);
            expect(actual.elect()).toBe(false);
            expect(view.advance(out)).toBeUndefined();
            if (expected === 2) expect(old.every((b) => !b.isDisposed)).toBe(true);
            const list = scene.getActiveMeshes();
            const armed = list.data.slice(0, list.length);
            expect(armed.every((m) => view.accepts(m))).toBe(true);
            if (name === "camera") {
              expect(armed.length).toBeGreaterThan(0);
              expect(armed.some((m) => !oldRows.has(m))).toBe(expected === 2);
              expect(armed.some((m) => oldVisible.has(m) && !view.accepts(m))).toBe(false);
            }
            check(expected);
          };
          scene.onBeforeRenderObservable.add(
            () => {
              observe("early");
            },
            -1,
            true,
          );
          scene.onAfterActiveMeshesEvaluationObservable.add(() => {
            observe("camera");
          });
          map.onBeforeBindObservable.add(() => {
            observe("bind");
          });
          map.onAfterUnbindObservable.add(() => {
            observe("depth");
            const cast = map.getCustomRenderList?.(0, null, 0) ?? [];
            expect(cast.length).toBeGreaterThan(0);
            expect(cast.every((m) => view.accepts(m))).toBe(true);
            expect(cast.some((m) => !oldRows.has(m))).toBe(expected === 2);
          });
          scene.onAfterRenderObservable.add(() => {
            observe("late");
          });
          scene.render();
          expect(seen).toEqual(
            expect.arrayContaining(["early", "camera", "bind", "depth", "late"]),
          );
          expect(view.sample()).toEqual(crossing);
          seen.length = 0;
          expect(actual.elect()).toBe(true);
          expect(actual.elect()).toBe(false);
          operation.abort();
          expect(view.sample()).toMatchObject({ turn: 2, painted: false });
          expect(physics.getBodies().length).toBeGreaterThan(old.length);
          check(2);
          const bodySet = new Set(old);
          const plugin = physics.getPhysicsPlugin();
          const remove = plugin.removeBody.bind(plugin);
          const interrupted = sample.retirement === "interrupted";
          let ghost: PhysicsBody | undefined;
          let heldThroughFrame = false;
          const failure = vi.spyOn(plugin, "removeBody").mockImplementation((body) => {
            if (bodySet.has(body) && !physics.getBodies().some((b) => bodySet.has(b))) {
              heldThroughFrame = seen.includes("late") && view.sample()?.turn === 2;
              if (interrupted) {
                ghost = body;
                throw Error("Last native removal interrupted");
              }
            }
            remove(body);
          });
          expected = 2;
          try {
            scene.render();
          } finally {
            failure.mockRestore();
          }
          expect(seen).toEqual(
            expect.arrayContaining(["early", "camera", "bind", "depth", "late"]),
          );
          expect(heldThroughFrame).toBe(true);
          expect(view.sample()).toMatchObject({ turn: 2, painted: true, frozen: interrupted });
          expect(physics.getBodies().some((b) => bodySet.has(b))).toBe(false);
          check(2);
          await expect(view.request(owner.signal)).rejects.toThrow();
          if (interrupted) {
            expect(view.advance(out)).toBeUndefined();
            expect(ghost?.isDisposed).toBe(false);
            expect(view.stats()).toMatchObject({ units: 30, pendingTeardown: 26 });
            expect(await view.close()).toBe(false);
            expect(view.stats().units).toBe(30);
            ghost?.dispose();
            regional.dispose();
          } else {
            expect(view.advance(out)?.kind).toBe("Moved");
            expect(old.every((b) => b.isDisposed)).toBe(true);
          }
          expect(await view.close()).toBe(true);
          expect(view.stats()).toMatchObject({ chargedBytes: 0, units: 0, pendingTeardown: 0 });
          expect(local.controller.snapshot()).toBe(pose);
        } finally {
          await view.close();
        }
      });
    } finally {
      scene.dispose();
      engine.dispose();
      source.dispose();
    }
  },
  30000,
);
