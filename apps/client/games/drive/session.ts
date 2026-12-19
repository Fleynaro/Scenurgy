import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { FixedClock } from "../clock";
import type { DriveHandle, DriveOptions } from "../host";
import type { VectorGateway, WindowRequest } from "../../generation/gateway";
import type { WindowLease } from "../../generation/residency";
import { requestDriveLock, releaseDriveLock, pauseOnUnlock } from "./lock";
import { bindLook } from "./look";
import { DeckPassage } from "./passage";
import { DriveCamera } from "./camera";
import { bindControls, Pedals } from "./controls";
import type { ResidentGround } from "./ground";
import { Knockdowns } from "./impacts";
import { mountDriveVehicle } from "./mount";
import type { DriveImpact } from "./physics";
import type { createDriveStage } from "./stage";
import { rollingWindow } from "./stream";
import { launcher } from "../city/launcher";
import { streetPlay, type FleetCar, type MountedDrive } from "../city/runtime";
import type { WalkPose } from "../city/walk";

interface Session {
  canvas: HTMLCanvasElement;
  runtime: Awaited<ReturnType<typeof createDriveStage>>["runtime"];
  signal: AbortSignal;
  request: WindowRequest;
  ground: ResidentGround;
  fleet: readonly FleetCar[];
  walker?: WalkPose;
  events: { deliver(hit: DriveImpact): void };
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
  const { runtime, ground, gateway, canvas, signal, notify, own } = session;
  const { scene, engine, camera, queue, stream } = runtime;
  const fleet: readonly MountedDrive[] = session.fleet.map((entry, i) => {
    const body = new TransformNode("Drive rig " + String(i), scene);
    body.rotationQuaternion = Quaternion.Identity();
    const car = mountDriveVehicle(scene, body, entry.vehicle);
    own(() => {
      car.dispose();
      body.dispose();
    });
    const eyes = new DriveCamera(camera, entry.vehicle.rig, car.eye);
    return { ...entry, body, car, eyes };
  });
  if (!fleet.length) throw Error("No vehicle available.");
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
  const city = session.walker
    ? streetPlay(scene, camera, ground, fleet, session.walker, pedals, notify)
    : undefined;
  if (city) own(city.dispose);
  const current = () => {
    const active = fleet[city?.active ?? 0];
    if (!active) throw Error("No active vehicle");
    return active;
  };
  const port = !city && current().vehicle.rig.passage;
  const passage = port ? new DeckPassage(port) : undefined;
  const view = () => city?.eye() ?? current().eyes;
  const position = () => city?.position() ?? current().physics.sample();
  if (city) canvas.dataset.parkedCars = String(fleet.length);
  let paused = false,
    started = false,
    dirty = true,
    held = false;
  let pauseRefreshUntil = 0;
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
  const look = bindLook(
    canvas,
    {
      hold: (active) => {
        view().hold(active);
      },
      turn: (x, y) => {
        view().turn(x, y);
      },
      zoom: (delta) => {
        view().zoom(delta);
      },
      reset: () => {
        view().reset();
      },
    },
    () => started && !paused && !signal.aborted,
  );
  own(() => {
    look.dispose();
  });
  const rpg =
    city &&
    launcher({
      canvas,
      camera,
      region,
      signal,
      notify,
      ground: city.presentation(),
      frame: () => runtime.frame,
      enabled: () => started && !paused && !signal.aborted,
      walking: () => city.mode === "walking",
    });
  if (rpg)
    own(() => {
      rpg.dispose();
    });
  let damageHits = 0;
  let lastCar = current();
  const damageByCar = new Map<MountedDrive, number>();
  // The station map changes only on collision. Do not stringify it per
  // frame or sample a deformed mesh to infer mechanical state.
  function reportDamage(lastHit: string) {
    const { physics, car } = current();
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
      const { car } = current();
      const stamp = hit.vehicle;
      ++damageHits;
      damageByCar.set(current(), damageHits);
      car.dent(stamp);
      reportDamage([stamp.x, stamp.y, stamp.z, stamp.severity].map((n) => n.toFixed(5)).join(","));
    }
    view().bump(hit.speed);
    if (hit.broken) {
      ground.release(hit.id);
      props.hit(hit);
    }
  };
  function hud(at: number, force = false) {
    if (signal.aborted || !started || (!force && at - lastHUD < 100)) return;
    lastHUD = at;
    const p = position(),
      eyes = view(),
      data = canvas.dataset,
      speedKmh = Math.abs(p.speed) * 3.6;
    data.speedKmh = speedKmh.toFixed(2);
    data.position = [p.x, p.y, p.z].map((v) => v.toFixed(4)).join(",");
    data.heading = p.yaw.toFixed(5);
    data.camera = city && city.mode !== "driving" ? "On foot" : eyes.name;
    if (rpg) {
      data.rpg = rpg.state;
      if (rpg.armed()) data.camera = "RPG";
    }
    data.view = eyes.view;
    data.follow = held ? "hold" : region.status;
    data.fps = fps.toFixed(1);
    data.frameMs = frameMs.toFixed(2);
    data.driveMs = driveMs.toFixed(2);
    data.droppedSeconds = clock.droppedSeconds.toFixed(3);
    data.impacts = String(impacts);
    data.fallen = String(props.count);
    if (passage) {
      data.camera = passage.active ? "Deck" : data.camera;
      data.boardingDoor = passage.fraction.toFixed(4);
      data.deckMetres = passage.distance.toFixed(3);
    }
    const prompt = city?.prompt() ?? passage?.prompt(p.speed);
    if (city) {
      data.cityMode = city.mode;
      data.cityFooting = city.footing;
      data.cityCar = String(city.mode === "walking" ? (city.nearDoor ?? -1) : city.active);
      data.occupants = String(city.occupancy);
      data.boardingDoor = city.door.toFixed(4);
    }
    session.onFrame({
      speedKmh,
      camera: data.camera,
      paused,
      ...(city && { mode: city.mode }),
      ...(prompt && { prompt }),
    });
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
    ...(rpg && { toggleRpg: rpg.toggle, fireRpg: rpg.fire }),
    getGraphics: () => region.graphics.getGraphics(),
    setGraphics(settings, progress) {
      if (!paused) return Promise.reject(Error("Pause before changing graphics."));
      return region.graphics.setGraphics(settings, progress).then(() => {
        // New lighting variants may compile after the first submitted draw.
        pauseRefreshUntil = performance.now() + 1400;
        dirty = true;
      });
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
      if (passage?.active || (city && city.mode !== "driving")) return;
      look.cancel();
      const { eyes, car } = current();
      eyes.cycle();
      car.cockpit(eyes.name === "Cockpit");
      dirty = true;
      hud(performance.now(), true);
    },
    reset() {
      if (signal.aborted) return;
      if (city) {
        rpg?.reset();
        city.reset();
        damageHits = 0;
        damageByCar.clear();
        reportDamage("");
        stopTime();
        held = false;
        notify("");
        hud(performance.now(), true);
        return;
      }
      const { vehicle, physics, eyes, car } = current();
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
      if (passage?.active) {
        passage.reset();
        car.setDoor(0);
        eyes.walkDeck(undefined);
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
    ...((city || passage) && {
      interact() {
        if (!started || paused || region.updating || signal.aborted) return;
        if (passage?.interact(position().speed)) {
          pedals.clear();
          look.cancel();
          current().car.cockpit(false);
          current().eyes.walkDeck(passage);
          dirty = true;
          hud(performance.now(), true);
        } else if (city?.interact()) {
          look.cancel();
          dirty = true;
          hud(performance.now(), true);
        }
      },
    }),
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
    // The chassis stays parked while W/S belongs to the deck visitor.
    // Opening and closing are timed physical strokes, not camera cuts.
    if (passage?.active) {
      const stillVisiting = passage.step(dt, pedals.read().throttle);
      current().car.setDoor(passage.fraction);
      if (!stillVisiting) {
        current().eyes.walkDeck(undefined);
        pedals.clear();
      }
      tick.blocked = false;
      return true;
    }
    rpg?.step(dt);
    tick.blocked = !(city ? city.step(dt) : current().physics.step(dt, pedals.read(), ground));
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
          city?.advanceAnimation(elapsed);
          const { blocked } = tick;
          tick.blocked = false;
          driveMs = performance.now() - begin;
          visualElapsed += count * clock.stepSeconds;
          if (held !== blocked && count + Number(blocked) > 0) {
            held = blocked;
            notify(held ? "Waiting for safe ground · R to reset" : "");
          }
          const selected = current();
          if (city && selected !== lastCar) {
            lastCar = selected;
            damageHits = damageByCar.get(selected) ?? 0;
            reportDamage("");
          }
          region.follow(position(), submit);
          hud(at);
        }
        if (!submit) {
          if (started && !paused && !queue.available) skipped++;
          return;
        }
        if (started && paused && !dirty && at >= pauseRefreshUntil) return;
        if (adapt) {
          runtime.updateResolution();
          adapt = false;
        }
        dirty = false;
        const alpha = held || paused ? 1 : Math.max(0, Math.min(1, clock.alpha));
        const origin = region.origin;
        const [ox, oz] = origin;
        const selected = current();
        const riding = !city || city.mode === "driving";
        const focus = riding ? selected.physics.sample(passage?.active ? 1 : alpha) : position();
        for (const item of fleet) {
          const p = riding && item === selected ? focus : item.physics.sample();
          item.body.position.set(p.x - ox, p.y, p.z - oz);
          if (!item.body.rotationQuaternion) throw Error("Missing drive rig orientation");
          Quaternion.RotationYawPitchRollToRef(
            p.yaw,
            p.pitch,
            p.roll,
            item.body.rotationQuaternion,
          );
          item.car.sample(p);
          // Advance debris in the same committed origin as the car and ground.
          item.car.frameDamage(ox, oz, visualElapsed, ground);
        }
        city?.draw(origin, rpg?.armed());
        props.tick(visualElapsed);
        view().frame(
          city?.viewPose(focus) ?? focus,
          origin,
          city?.presentation() ?? ground,
          visualElapsed,
          rpg?.armed(),
        );
        rpg?.draw(visualElapsed);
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
