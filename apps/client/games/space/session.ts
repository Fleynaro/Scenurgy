import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { sampling } from "../../gallery/rendering/quality";
import { createStage } from "../../gallery/rendering/stage";
import { PresentationQueue } from "../../generation/pacing";
import { FixedClock } from "../clock";
import { RenderScale } from "../drive/render-scale";
import { sliced } from "../drive/stream";
import { FlightCamera } from "./camera";
import { bindFlight, FlightInputs } from "./controls";
import { flightEffects } from "./effects";
import { flightDetails } from "./flight-detail";
import { DamageView } from "./damage-view";
import type { Fleet } from "./fleet.worker";
import type { SpaceHandle, SpaceOptions } from "./host";
import { mountFleet, type FlightMount } from "./mount";
import { flightFormation, SpaceFlight } from "./physics";
import { occurrence, Signals } from "./signals";

/** @param canvas - The flight viewport. Its GL context belongs to this session.
 * @param options - Abortable UI lifetime, render budgets and HUD sink.
 * @param fleet - Worker-built flight assets; no Gallery inspection/World objects.
 * @returns Session controls after a real warm frame, never during assembly. */
export async function fly(
  canvas: HTMLCanvasElement,
  options: SpaceOptions,
  fleet: Fleet,
): Promise<SpaceHandle> {
  const { request, signal } = options;
  const { ships } = fleet,
    player = ships[0];
  if (!player) throw Error("Flight requires a player.");
  const cues = new Signals(ships);
  const formation = flightFormation(
    ships.map(({ profile, center, half, hits }, i) => ({
      id: occurrence(i),
      profile,
      center,
      half,
      hits,
    })),
    request.seed,
  );
  const names = ships.map((ship) => ship.profile.name);
  let target = -1;
  let damage: DamageView | undefined;
  const physics = new SpaceFlight(formation, (e) => {
    if (e.kind !== "launch" && e.id !== formation[0]?.id)
      target = formation.findIndex((body) => body.id === e.id);
    cues.accept(e);
    if (e.kind === "hit" || e.kind === "bump") damage?.accept(e, physics.sample());
  });
  signal.throwIfAborted();
  function playerPose(samples: ReturnType<typeof physics.sample>) {
    const p = samples[0];
    if (!p) throw Error("Missing player pose.");
    return p;
  }
  const engine = new Engine(canvas, false, { stencil: false, preserveDrawingBuffer: false });
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.skipPointerMovePicking = scene.skipPointerDownPicking = scene.skipPointerUpPicking = true;
    const camera = new TargetCamera("Flight", Vector3.Zero(), scene);
    scene.activeCamera = camera;
    const scale = new RenderScale();
    const limits = () =>
      sampling(
        request.materials,
        engine.getCaps(),
        canvas.clientWidth,
        canvas.clientHeight,
        Math.min(1, devicePixelRatio),
      );
    const quality = limits();
    const environment = createStage(scene);
    environment.environment(true, { profile: "orbit", floor: "none" }, quality);
    environment.light("studio", 1.14);
    const mounts = await sliced<FlightMount[]>(mountFleet(scene, quality, fleet), signal);
    signal.throwIfAborted();
    const detail = flightDetails(scene, quality, request, fleet, mounts, signal);
    damage = new DamageView(scene, quality, request, fleet, detail);
    const pilot = mounts[0]?.pilot;
    const eyes = new FlightCamera(camera, player.half, player.center, pilot?.eye);
    const input = new FlightInputs(),
      clock = new FixedClock();
    const effects = flightEffects(scene);
    const sightPoint = new Vector3(),
      sightRotation = Quaternion.Identity();
    const sightDistance = Math.max(500, player.half[2] * 6);
    const emission = player.profile.emission;
    const emitter = {
      label:
        emission.shape === "streak"
          ? "Laser bolt"
          : emission.shape === "halo"
            ? "Energy pulse"
            : "Blaster burst",
      tint: "#" + emission.rgb.toString(16).padStart(6, "0"),
    };
    const queue = new PresentationQueue(
      engine.webGLVersion >= 2 ? canvas.getContext("webgl2") : null,
    );
    const data = canvas.dataset;
    data.seat = String(!!pilot);
    data.player = player.profile.id;
    data.bodies = String(ships.length);
    data.ready = "false";
    return await new Promise<SpaceHandle>((resolve, reject) => {
      let ready = false,
        paused = false,
        disposed = false,
        resize = true,
        dirty = true;
      let last = 0,
        visualDt = 0,
        hudAt = 0,
        epoch = 0,
        count = 0,
        skipped = 0,
        fps = 0;
      let samples = physics.sample(),
        pose = playerPose(samples);
      function resetTime() {
        clock.reset();
        last = visualDt = epoch = count = skipped = 0;
      }
      function hud(at: number, force = false) {
        if (!force && at - hudAt < 100) return;
        hudAt = at;
        const { x, y, z } = pose.position;
        data.position = [x, y, z].map((v) => v.toFixed(3)).join(",");
        data.speedMps = pose.speed.toFixed(3);
        data.integrity = pose.integrity.toFixed(3);
        data.events = String(cues.events);
        data.launches = String(cues.launches);
        data.hits = String(cues.hits);
        data.disabled = String(cues.disabled);
        data.camera = eyes.name;
        data.attitude = [pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w]
          .map((n) => n.toFixed(5))
          .join(",");
        data.displayLods = detail.labels();
        data.cuts = String(damage?.cuts ?? 0);
        data.cutStatus = damage?.status ?? "";
        data.fragments = String(damage?.fragments ?? 0);
        data.view = eyes.view;
        data.fps = fps.toFixed(1);
        data.paused = String(paused);
        const targetName = names[target],
          contact = samples[target];
        const targetHealth = contact ? Math.max(0, Math.min(1, contact.integrity)) : undefined;
        if (targetHealth === undefined) delete data.contactIntegrity;
        else data.contactIntegrity = targetHealth.toFixed(3);
        // The sight is a projection of the fictional craft's own heading,
        // not a lock-on, predicted lead or change to the simulation.
        sightRotation.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
        sightPoint.set(0, 0, sightDistance).rotateByQuaternionToRef(sightRotation, sightPoint);
        Vector3.TransformCoordinatesToRef(sightPoint, scene.getTransformMatrix(), sightPoint);
        const sx = 0.5 + 0.5 * sightPoint.x,
          sy = 0.5 - 0.5 * sightPoint.y;
        const sight =
          sx > 0 && sx < 1 && sy > 0 && sy < 1 && sightPoint.z >= 0 && sightPoint.z <= 1
            ? { x: sx, y: sy }
            : undefined;
        options.onFrame({
          emitter,
          ...(sight && { sight }),
          ...(targetName && targetHealth !== undefined && { targetName, targetHealth }),
          speed: pose.speed,
          health: pose.integrity,
          camera: eyes.name,
          paused,
          fps,
        });
      }
      const enabled = () => ready && !disposed && !paused;
      const handle: SpaceHandle = {
        dispose,
        pause(value) {
          if (disposed || !ready || paused === value) return;
          paused = value;
          gestures.reset();
          resetTime();
          gestures.paused(value);
          hud(performance.now(), true);
        },
        cycleCamera() {
          if (!enabled()) return;
          eyes.cycle();
          pilot?.cockpit(eyes.name === "Cockpit");
          hud(performance.now(), true);
        },
        press(action, held) {
          if (enabled() || !held) input.press(action, held);
        },
        reset() {
          if (disposed) return;
          gestures.reset();
          cues.clear();
          damage?.reset();
          detail.reset();
          physics.reset();
          eyes.reset();
          resetTime();
          target = -1;
          options.onStatus("");
          samples = physics.sample();
          pose = playerPose(samples);
          dirty = true;
          hud(performance.now(), true);
        },
      };
      const gestures = bindFlight(canvas, input, eyes, handle, enabled);
      const timer = setTimeout(() => {
        fail(Error("The flight view did not become ready."));
      }, 60000);
      function changed() {
        resize = dirty = true;
      }
      function lost() {
        fail(Error("The flight display was lost. Return to setup and launch again."));
      }
      function dispose() {
        if (disposed) return;
        disposed = true;
        clearTimeout(timer);
        engine.stopRenderLoop();
        signal.removeEventListener("abort", abort);
        window.removeEventListener("resize", changed);
        canvas.removeEventListener("webglcontextlost", lost);
        gestures.dispose();
        queue.dispose();
        effects.dispose();
        damage?.dispose();
        detail.dispose();
        for (const binding of mounts) binding.dispose();
        scene.dispose();
        engine.dispose();
        data.ready = "false";
      }
      function fail(error: unknown) {
        if (disposed) return;
        const reason = error instanceof Error ? error : Error(String(error));
        if (ready) {
          handle.pause(true);
          options.onStatus(reason.message);
        } else reject(reason);
        dispose();
      }
      function abort() {
        if (!ready) reject(new DOMException("Flight cancelled.", "AbortError"));
        dispose();
      }
      signal.addEventListener("abort", abort, { once: true });
      window.addEventListener("resize", changed);
      canvas.addEventListener("webglcontextlost", lost);
      engine.runRenderLoop(() => {
        if (disposed) return;
        try {
          const at = performance.now();
          queue.poll(at);
          const controls = input.sample();
          if (enabled()) {
            const seconds = last ? Math.max(0, (at - last) / 1000) : 0;
            last = at;
            // Presentation throttling must not change simulation step size.
            visualDt +=
              clock.advance(seconds, (dt) => {
                cues.tick(dt);
                physics.step(dt, input.sample(dt, player.profile.turnRate));
              }) * clock.stepSeconds;
          }
          if (paused && !dirty) return;
          if (!queue.available) {
            skipped++;
            return;
          }
          if (resize) {
            resize = false;
            engine.setHardwareScalingLevel(1 / (limits().scale * scale.value));
            engine.resize();
            data.pixelScale = scale.value.toFixed(2);
          }
          dirty = false;
          samples = physics.sample(enabled() ? Math.max(0, Math.min(1, clock.alpha)) : 1);
          const next = playerPose(samples);
          if (next.disabled && !pose.disabled) options.onStatus("Hull disabled · R to reset");
          pose = next;
          for (let i = 0; i < mounts.length; i++) {
            const sample = samples[i];
            if (sample)
              mounts[i]?.frame(sample, pose.position, i === 0 ? controls.throttle : 0, visualDt);
          }
          damage?.frame(samples, pose.position, visualDt);
          eyes.frame(pose, visualDt);
          detail.frame(samples, pose.position, camera);
          visualDt = 0;
          effects.frame(cues, camera, pose.position);
          environment.visibility(camera.position, camera.maxZ, true, false);
          scene.render();
          queue.submit(at);
          if (!ready) {
            if (!scene.isReady()) return;
            clearTimeout(timer);
            ready = true;
            data.ready = "true";
            resetTime();
            gestures.start();
            hud(at, true);
            resolve(handle);
          } else {
            if (!epoch) epoch = at;
            count++;
            if (at - epoch >= 600) {
              fps = (count * 1000) / (at - epoch);
              resize = scale.observe(fps, skipped > 0 || fps < 15);
              data.triangles = String(Math.floor(scene.getActiveIndices() / 3));
              count = skipped = 0;
              epoch = at;
            }
            hud(at);
          }
        } catch (e) {
          fail(e);
        }
      });
    });
  } catch (e) {
    if (!engine.isDisposed) engine.dispose();
    throw e;
  }
}
