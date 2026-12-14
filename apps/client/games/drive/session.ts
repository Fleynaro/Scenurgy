import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { FixedClock } from "../clock";
import type { DriveHandle, DriveOptions } from "../host";
import type { VectorGateway, WindowRequest } from "../../generation/gateway";
import type { WindowLease } from "../../generation/residency";
import { requestDriveLock, releaseDriveLock, pauseOnUnlock } from "./lock";
import { bindLook } from "./look";
import { DriveCamera } from "./camera";
import { bindControls, Pedals } from "./controls";
import type { ResidentGround } from "./ground";
import { Knockdowns } from "./impacts";
import { mountDriveVehicle } from "./mount";
import type { DriveImpact, DrivePhysics } from "./physics";
import type { createDriveStage } from "./stage";
import { rollingWindow } from "./stream";
import type { DriveVehicle } from "./vehicle";

interface Session {
  canvas: HTMLCanvasElement;
  runtime: Awaited<ReturnType<typeof createDriveStage>>["runtime"];
  signal: AbortSignal;
  request: WindowRequest;
  ground: ResidentGround;
  physics: DrivePhysics;
  events: { deliver(hit: DriveImpact): void };
  vehicle: DriveVehicle;
  gateway: VectorGateway;
  notify: (message: string) => void;
  onFrame: DriveOptions["onFrame"];
  own: (release: () => void) => void;
  dispose: () => void;
}

/** @param session - All resources belong to exactly one visit.
 * @param initial - Handed to residency, never held as a reset destination.
 * @returns The controls on first successful presentation. */
export function drive(session: Session, initial: WindowLease): Promise<DriveHandle> {
  const { runtime, ground, physics, vehicle, gateway, canvas, signal, notify, own } = session;
  const { scene, engine, camera, queue, stream } = runtime;
  const body = new TransformNode("Drive rig", scene);
  const rotation = Quaternion.Identity();
  body.rotationQuaternion = rotation;
  const car = mountDriveVehicle(scene, body, vehicle);
  own(() => {
    car.dispose();
  });
  const eyes = new DriveCamera(camera, vehicle.rig, car.eye);
  const props = new Knockdowns(initial, runtime.shadow);
  const region = rollingWindow(
    {
      request: session.request,
      graphics: runtime.graphics,
      invalidate: () => {
        dirty = true;
      },
      ground,
      stream,
      gateway,
      notify,
      publish(frame, next) {
        runtime.publish(frame, next);
        props.commit(next);
      },
    },
    initial,
  );
  own(() => {
    region.dispose();
  });
  const clock = new FixedClock();
  const pedals = new Pedals();
  let paused = false,
    started = false,
    dirty = true,
    held = false;
  let last = 0,
    lastHUD = -Infinity,
    lastPresented = 0;
  let impacts = 0,
    visualElapsed = 0,
    frames = 0,
    draws = 0,
    triangles = 0,
    skipped = 0,
    adapt = false,
    fps = 0,
    frameMs = 0,
    driveMs = 0,
    epoch = 0;
  const look = bindLook(canvas, eyes, () => started && !paused && !signal.aborted);
  own(() => {
    look.dispose();
  });
  let damageHits = 0;
  // The station map changes only on collision. Do not stringify it per
  // frame or sample a deformed mesh to infer mechanical state.
  function reportDamage(lastHit: string) {
    const d = physics.sample().damage;
    const data = canvas.dataset;
    data.vehicleDamage = (d?.total ?? 0).toFixed(5);
    data.driveLoss = (d?.driveLoss ?? 0).toFixed(5);
    data.steeringPull = (d?.steeringPull ?? 0).toFixed(5);
    data.wheelDamage = JSON.stringify(d?.wheels ?? {});
    data.damageHits = String(damageHits);
    data.lastHit = lastHit;
    data.paintDamage = String(car.parts.paint);
    data.brokenLamps = String(car.parts.lamps);
    data.detachedBumpers = String(car.parts.bumpers);
  }
  reportDamage("");
  session.events.deliver = (hit) => {
    ++impacts;
    if (hit.vehicle) {
      const stamp = hit.vehicle;
      ++damageHits;
      car.dent(stamp);
      reportDamage([stamp.x, stamp.y, stamp.z, stamp.severity].map((n) => n.toFixed(5)).join(","));
    }
    eyes.bump(hit.speed);
    if (hit.broken) {
      ground.release(hit.id);
      props.hit(hit);
    }
  };
  function hud(at: number, force = false) {
    if (signal.aborted || !started || (!force && at - lastHUD < 100)) return;
    lastHUD = at;
    const p = physics.sample(),
      data = canvas.dataset,
      speedKmh = Math.abs(p.speed) * 3.6;
    data.speedKmh = speedKmh.toFixed(2);
    data.position = [p.x, p.y, p.z].map((v) => v.toFixed(4)).join(",");
    data.heading = p.yaw.toFixed(5);
    data.camera = eyes.name;
    data.view = eyes.view;
    data.follow = held ? "hold" : region.status;
    data.fps = fps.toFixed(1);
    data.frameMs = frameMs.toFixed(2);
    data.driveMs = driveMs.toFixed(2);
    data.droppedSeconds = clock.droppedSeconds.toFixed(3);
    data.impacts = String(impacts);
    data.fallen = String(props.count);
    session.onFrame({ speedKmh, camera: eyes.name, paused });
  }
  function stopTime() {
    look.cancel();
    pedals.clear();
    clock.reset();
    last = lastPresented = visualElapsed = frames = draws = triangles = skipped = 0;
    epoch = performance.now();
    dirty = true;
  }
  const handle: DriveHandle = {
    getGraphics: () => region.graphics.getGraphics(),
    setGraphics(settings, progress) {
      if (!paused) return Promise.reject(Error("Pause before changing graphics."));
      return region.graphics.setGraphics(settings, progress);
    },
    pause(value) {
      if (!value && region.updating) return;
      if (signal.aborted || paused === value) return;
      paused = value;
      if (value) releaseDriveLock(canvas);
      else {
        requestDriveLock(canvas);
        pauseOnUnlock(canvas, pause);
      }
      stopTime();
      hud(performance.now(), true);
    },
    cycleCamera() {
      if (signal.aborted) return;
      look.cancel();
      eyes.cycle();
      car.cockpit(eyes.name === "Cockpit");
      dirty = true;
      hud(performance.now(), true);
    },
    reset() {
      if (signal.aborted) return;
      const spawn = ground.spawn(
        vehicle.rig.halfWidth,
        vehicle.rig.halfLength,
        undefined,
        vehicle.rig.height,
      );
      if (!spawn) {
        notify("No clear reset point in the active pages.");
        return;
      }
      physics.reset(spawn);
      damageHits = 0;
      car.repair();
      reportDamage("");
      eyes.reset();
      stopTime();
      held = false;
      notify("");
      hud(performance.now(), true);
    },
    press(input, down) {
      if (!signal.aborted && (!paused || !down)) pedals.press(input, down);
    },
    dispose: session.dispose,
  };
  function pause() {
    handle.pause(true);
  }
  pauseOnUnlock(canvas, pause);
  own(() => {
    releaseDriveLock(canvas);
  });
  own(bindControls(canvas, pedals, { ...handle, paused: () => paused }));
  const tick = { blocked: false };
  const step = (dt: number) => {
    tick.blocked = !physics.step(dt, pedals.read(), ground);
    return !tick.blocked;
  };
  return new Promise<DriveHandle>((resolve, reject) => {
    const abort = () => {
      reject(new DOMException("Drive session closed.", "AbortError"));
    };
    const deadline = setTimeout(() => {
      reject(Error("The driving view did not finish compiling."));
    }, 60000);
    signal.addEventListener("abort", abort, { once: true });
    const clear = () => {
      signal.removeEventListener("abort", abort);
      clearTimeout(deadline);
    };
    own(clear);
    engine.runRenderLoop(() => {
      if (signal.aborted || document.hidden || !canvas.clientWidth || !canvas.clientHeight) return;
      try {
        const at = performance.now();
        const elapsed = last ? Math.max(0, (at - last) / 1000) : 0;
        last = at;
        queue.poll(at);
        stream.pump(paused, queue.clear);
        const submit = queue.available && !stream.needsDrain;
        // Poll controls/contacts every tick even if the previous GPU draw
        // has not finished. Do not build a backlog of obsolete render jobs.
        if (started && !paused) {
          const begin = performance.now();
          const count = clock.advance(elapsed, step);
          const { blocked } = tick;
          tick.blocked = false;
          driveMs = performance.now() - begin;
          visualElapsed += count * clock.stepSeconds;
          if (held !== blocked && count + Number(blocked) > 0) {
            held = blocked;
            notify(held ? "Waiting for safe ground · R to reset" : "");
          }
          region.follow(physics.sample(), submit);
          hud(at);
        }
        if (!submit) {
          if (started && !paused && !queue.available) skipped++;
          return;
        }
        if (started && paused && !dirty) return;
        if (adapt) {
          runtime.updateResolution();
          adapt = false;
        }
        dirty = false;
        const p = physics.sample(held || paused ? 1 : Math.max(0, Math.min(1, clock.alpha)));
        const [ox, oz] = region.origin;
        body.position.set(p.x - ox, p.y, p.z - oz);
        Quaternion.RotationYawPitchRollToRef(p.yaw, p.pitch, p.roll, rotation);
        car.sample(p);
        // Advance debris in the same committed origin as the car and ground.
        // Loading holds and pauses do not advance its age off-screen.
        car.frameDamage(ox, oz, visualElapsed, ground);
        props.tick(visualElapsed);
        eyes.frame(p, region.origin, ground, visualElapsed);
        visualElapsed = 0;
        runtime.draw();
        queue.submit(at);
        if (!started && scene.isReady()) {
          clear();
          started = true;
          canvas.dataset.ready = "true";
          stopTime();
          notify("");
          hud(at, true);
          resolve(handle);
        } else if (started) {
          frameMs = lastPresented ? at - lastPresented : 0;
          lastPresented = at;
          frames++;
          draws += runtime.instrumentation.drawCallsCounter.current;
          triangles += scene.getActiveIndices() / 3;
          if (at - epoch >= 500) {
            fps = (frames * 1000) / (at - epoch);
            canvas.dataset.draws = String(Math.round(draws / frames));
            canvas.dataset.triangles = String(Math.round(triangles / frames));
            canvas.dataset.pixelScale = runtime.resolution.value.toFixed(2);
            adapt = runtime.resolution.observe(fps, skipped > 0 || fps < 15);
            epoch = at;
            frames = draws = triangles = skipped = 0;
          }
        }
      } catch (e) {
        engine.stopRenderLoop();
        if (!started) reject(e instanceof Error ? e : new Error(String(e)));
        else {
          notify(e instanceof Error ? e.message : "Driving view failed. Return to setup.");
          session.dispose();
        }
      }
    });
    own(() => {
      engine.stopRenderLoop();
    });
  });
}
