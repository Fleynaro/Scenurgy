import { bindBroadcast } from "./broadcast/keys";
import { Director } from "./broadcast/director";
import { CameraRig } from "./broadcast/framing";
import { television } from "./broadcast/overlay";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { sampling } from "../../gallery/rendering/quality";
import { createStage } from "../../gallery/rendering/stage";
import { PresentationQueue } from "../../generation/pacing";
import { FixedClock } from "../clock";
import { impactResidue } from "../impact-residue";
import { RenderScale } from "../drive/render-scale";
import { sliced } from "../drive/stream";
import {
  SurfaceTravel,
  contactBudget,
  surfaceContact,
  worldContact,
  type ScreenContact,
} from "./surface-contact";
import type { CutResult } from "./damage-stock";
import { FlightCamera } from "./camera";
import { bindFlight, FlightInputs } from "./controls";
import { flightEffects, type ExhaustFrame } from "./effects";
import { flightDetails } from "./flight-detail";
import { failedDriveMask } from "./drive-smoke/policy";
import { fighterDriveSmoke } from "./drive-smoke/view";
import { DamageView, localScar } from "./damage-view";
import type { Fleet } from "./fleet.worker";
import type { SpaceHandle, SpaceOptions } from "./host";
import { mountFleet, type FlightMount } from "./mount";
import { battlePlanets } from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { fleetLabels } from "./battle-roster";
import { battleHud } from "./battle-hud";
import { deployment } from "./battle-fleet";
import { SpaceFlight, type SpaceEvent, type SpacePose } from "./physics";
import { Signals } from "./signals";
import { exhaustTarget, idleExhaust, runningExhaust, spoolExhaust } from "./propulsion-light";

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
  const { ships, battle } = fleet,
    lead = ships[0];
  const observing = battle?.observe;
  if (!lead) throw Error("Flight requires a ship.");
  const cues = new Signals(ships, !!battle);
  const formation = deployment(ships, request.seed, battle);
  const titles = ships.map((ship) => ship.profile.name);
  const names = battle ? fleetLabels(titles) : titles;
  let target = -1;
  let emissionIndex = 0;
  const allEmitters = observing ? [] : lead.groups ?? [];
  const currentEmitter = () => allEmitters[emissionIndex];
  const muzzle = new Vector3(),
    muzzleRotation = Quaternion.Identity();
  let damage: DamageView | undefined;
  let lastImpact: SpaceEvent | undefined;
  let smoke: ReturnType<typeof impactResidue> | undefined;
  const inFlight = new SurfaceTravel();
  const confirmed: {
    fixed?: boolean;
    index: number;
    site: Extract<CutResult, { status: "cut" }>["site"];
  }[] = [];
  let cast: ((eyeAxis: SpaceEvent["direction"]) => ScreenContact | undefined) | undefined;
  let mounts: FlightMount[] = [];
  const showImpact = (event: SpaceEvent, sample: readonly SpacePose[]) => {
    if (!event.exchange && event.id !== formation[0]?.id)
      target = formation.findIndex((body) => body.id === event.id);
    cues.accept(event);
    if (event.field) {
      const index = formation.findIndex((body) => body.id === event.id);
      const pose = sample[index],
        ship = ships[index];
      if (pose && ship) {
        const {
          point: [x, y, z],
        } = localScar(event, pose, ship.center);
        mounts[index]?.pulse?.({ x, y, z });
      }
      // No smoke, permanent cut or debris while a field absorbs this event.
      return;
    }
    if (event.kind === "bump") {
      const index = sample.findIndex((s) => s.id === event.id);
      damage?.accept(event, sample, mounts[index]?.lod);
    }
    if (event.kind === "hit" || event.kind === "disabled") {
      const i = formation.findIndex((body) => body.id === event.id);
      const hull = ships[i];
      const burst = event.kind === "disabled";
      // Capital flashes alone do not prove a hole. A real edited mount owns
      // its attached effects, while the terminal effect keeps its own cue.
      if (hull && (burst || hull.profile.lore?.role !== "capital"))
        smoke?.emit({
          position: event.position,
          direction: event.direction,
          ...(sample[i] && { velocity: sample[i].velocity }),
          size: Math.max(0.5, Math.max(...hull.half) * (burst ? 0.38 : 0.048)),
          burst,
        });
    }
  };
  const physics = new SpaceFlight(
    formation,
    (e) => {
      if (e.kind === "launch") {
        if (e.exchange) {
          const source = ships[e.exchange.from];
          if (source)
            cues.accept(e, {
              bolts: [{ start: e.position, end: e.end }],
              style: source.profile.emission,
            });
          return;
        }
        const emitter = currentEmitter();
        if (!emitter) return;
        const { rotation, position } = firstPose(physics.sample());
        const contact = emitter.directions?.every((n) => n[2] <= 0.5)
          ? undefined
          : cast?.(e.direction);
        if (contact && !inFlight.launch(contact, Math.max(0.7, emitter.emission.duration))) return;
        const end = contact?.end ?? e.end;
        muzzleRotation.set(rotation.x, rotation.y, rotation.z, rotation.w);
        const bolts = emitter.anchors.map(([x, y, z], index) => {
          muzzle.set(x - lead.center[0], y - lead.center[1], z - lead.center[2]);
          muzzle.rotateByQuaternionToRef(muzzleRotation, muzzle);
          const start = {
            x: muzzle.x + position.x,
            y: muzzle.y + position.y,
            z: muzzle.z + position.z,
          };
          const direction = emitter.directions?.[index];
          if (!direction || direction[2] > 0.5) return { start, end };
          // Side banks remain distinct on screen. These display-only vectors
          // do not create an extra hit or a gameplay targeting solution.
          const displayReach = Math.max(100, lead.half[2] * 2.5);
          muzzle.set(...direction).rotateByQuaternionToRef(muzzleRotation, muzzle);
          return {
            start,
            end: {
              x: start.x + muzzle.x * displayReach,
              y: start.y + muzzle.y * displayReach,
              z: start.z + muzzle.z * displayReach,
            },
          };
        });
        cues.accept({ ...e, end }, { bolts, style: emitter.emission });
      } else {
        const sample = physics.sample();
        const preceding = lastImpact?.id === e.id ? lastImpact.kind : undefined;
        if (e.kind === "hit" || e.kind === "bump") lastImpact = e;
        const shown =
          e.kind === "disabled" && preceding === "bump"
            ? { ...e, direction: { x: -e.direction.x, y: -e.direction.y, z: -e.direction.z } }
            : e;
        showImpact(shown, sample);
      }
    },
    "surfaces",
    battle,
  );
  signal.throwIfAborted();
  function firstPose(samples: ReturnType<typeof physics.sample>) {
    const p = samples[0];
    if (!p) throw Error("Empty session.");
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
    scale.select(request.resolution ?? "auto");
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
    const planet = battlePlanets.find((p) => p.id === request.planet);
    environment.environment(true, { profile: "orbit", floor: "none" }, quality, planet?.surface);
    environment.light("studio", battle ? 1.35 : 1.14);
    mounts = await sliced<FlightMount[]>(mountFleet(scene, quality, fleet), signal);
    signal.throwIfAborted();
    const engineLight = new Float64Array(ships.length).fill(idleExhaust);
    const detail = flightDetails(
      scene, quality, request, fleet, mounts, signal, undefined,
      (i) => engineLight[i] ?? idleExhaust,
    );
    damage = new DamageView(
      scene,
      quality,
      request,
      fleet,
      detail,
      (index, site) => {
        if (!battle) confirmed.push({ index, site });
        else canvas.dataset.cutPart = site.part;
      },
      (index, ray) => {
        if (battle) return;
        // Rigid drawings have no solver revision. Only the currently mounted
        // surface may show a flash, never decrease integrity or mint a cut.
        const site = mounts[index]?.surfaces.pick(ray.origin, ray.direction, ray.reach);
        if (site) confirmed.push({ index, site, fixed: true });
      },
      () => {
        options.onStatus("Hull damage unavailable · R to reset");
      },
    );
    const arrive = (contact: ScreenContact) => {
      if (!battle) {
        damage?.enqueue(contact);
        return;
      }
      const { index, ray } = contact;
      if (battle.parts[index]?.ally || physics.verdict) return;
      const sample = physics.sample()[index],
        ship = ships[index];
      if (!sample || sample.disabled || !ship) return;
      // The participant can move and a previous cut may open a hole in
      // transit. Check the surviving local geometry again on this exact tick.
      const site = mounts[index]?.surfaces.pick(ray.origin, ray.direction, ray.reach);
      if (!site) return;
      const { position, direction } = worldContact(sample, ship.center, site.point, site.normal);
      physics.confirm(index, position, direction, site.part);
      // The game score already settled on the visible surface. An optional
      // expensive visual revision can never cause a second health change.
      if (!sample.shield && damage?.free) damage.enqueue(contact);
    };
    // HUD projects this axis from the eye, not from the nose. Only check
    // indexed pages on accepted launch ticks, never every rendered frame.
    cast = (axis) => surfaceContact(physics.sample(), ships, mounts, camera.position, axis);
    const pilot = mounts[0]?.pilot;
    const reduceCameraMotion = canvas.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const eyes = new FlightCamera(camera, lead.half, lead.center, pilot?.eye, !reduceCameraMotion);
    let insidePilot = false;
    // Conservative extent of the additional side shot, not a contact body.
    const extraView = 5.2*Math.max(...lead.half, .5);
    const otherRadii = ships.map(ship => Math.hypot(...ship.half));
    const input = new FlightInputs(),
      clock = new FixedClock();
    const effects = flightEffects(scene, battle, ships.length);
    const director = battle?.observe && request.battle ? {
      edit: new Director(battle,ships.map(ship=>ship.profile.id)),
      rig: new CameraRig(camera,ships,mounts),
      screen: television(canvas,battle,request.battle,names,planet?.name??"Orbit"),
    } : undefined;
    const overlay = battle && !director ? battleHud(canvas, battle, ships, request, names) : undefined;
    scene.onDisposeObservable.addOnce(() => {
      overlay?.dispose();
      director?.screen.dispose();
    });
    // Each occurrence owns one envelope shared by hot materials and its
    // independent outlet plumes. A duplicate model can move at another speed.
    const engineFrames: ExhaustFrame[] = [];
    const fighterSmoke = fighterDriveSmoke(scene);
    smoke = impactResidue(scene);
    const sightPoint = new Vector3(),
      sightRotation = Quaternion.Identity();
    const sightDistance = Math.max(500, lead.half[2] * 6);
    const queue = new PresentationQueue(
      engine.webGLVersion >= 2 ? canvas.getContext("webgl2") : null,
    );
    const data = canvas.dataset;
    data.seat = String(!!pilot);
    data.player = observing ? "" : lead.profile.id;
    data.mode = observing ? "observe" : battle ? "battle" : "practice";
    data.planet = planet?.id ?? "default";
    data.era = request.battle?.era ?? "practice";
    data.faction = observing ? "" : request.battle?.side ?? "";
    data.cast = ships.map((s) => s.profile.id).join(",");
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
        pose = firstPose(samples);
      function resetTime() {
        clock.reset();
        last = visualDt = epoch = count = skipped = 0;
      }
      function hud(at: number, force = false) {
        if (!force && at - hudAt < 100) return;
        hudAt = at;
        data.events = String(cues.events);
        if (battle) {
          data.npcTurns = String(cues.npcTurns);
          data.fields = String(cues.fieldHits);
          data.queued = String(physics.pending);
          data.cues = String(cues.active.length);
          data.verdict = physics.verdict ?? "";
          data.shields = samples
            .flatMap((s) => (s.shield === undefined ? [] : [s.shield.toFixed(3)]))
            .join(",");
          data.hulls = samples.map((s) => s.integrity.toFixed(3)).join(",");
        }
        data.launches = String(cues.launches);
        data.hits = String(cues.hits);
        data.disabled = String(cues.disabled);
        data.displayLods = detail.labels();
        data.cuts = String(damage?.cuts ?? 0);
        data.cutStatus = damage?.status ?? "";
        data.fragments = String(damage?.fragments ?? 0);
        data.breachVents = String(damage?.vents ?? 0);
        data.breachClouds = String(damage?.breachClouds ?? 0);
        data.fps = fps.toFixed(1);
        data.paused = String(paused);
        if (director) {
          const shot = director.edit.shot;
          data.camera = shot?.angle ?? "Fleet";
          data.subject = String(shot?.subject ?? -1);
          data.shotAt = (shot?.at ?? 0).toFixed(3);
          data.elapsed = physics.elapsed.toFixed(3);
          // Same read-only HUD diagnostics as camera/elapsed; participants
          // and presentation clocks let a capture distinguish missed edits.
          data.observePasses = JSON.stringify(director.edit.passReceipts);
          director.screen.frame(shot, samples, physics.elapsed, paused, physics.verdict);
          options.onObservePause?.(paused);
          return;
        }
        if (!pose.drive) throw Error("Missing player drive.");
        data.view = eyes.view;
        const { x, y, z } = pose.position;
        data.position = [x, y, z].map((v) => v.toFixed(3)).join(",");
        data.speedMps = pose.speed.toFixed(3);
        data.velocity = [pose.velocity.x, pose.velocity.y, pose.velocity.z]
          .map((v) => v.toFixed(3)).join(",");
        data.throttle = pose.drive.throttle.toFixed(4);
        data.boostCharge = pose.drive.charge.toFixed(4);
        data.driveMode = pose.disabled ? "disabled" : pose.drive.mode;
        data.autoRoll = String(pose.drive.autoRoll);
        data.trick = pose.trick?.kind ?? "";
        data.trickPhase = (pose.trick?.phase ?? 0).toFixed(4);
        data.maneuverCamera = eyes.cinematicMix.toFixed(4);
        data.cameraOffset = [camera.position.x, camera.position.y, camera.position.z]
          .map((n) => n.toFixed(4)).join(",");
        data.hullBank = (pose.bank ?? 0).toFixed(5);
        data.screenBank = eyes.screenBank.toFixed(5);
        data.integrity = pose.integrity.toFixed(3);
        data.camera = eyes.name;
        data.attitude = [pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w]
          .map((n) => n.toFixed(5))
          .join(",");
        const targetName = names[target],
          contact = samples[target];
        const targetHealth = contact ? Math.max(0, Math.min(1, contact.integrity)) : undefined;
        if (targetHealth === undefined) delete data.contactIntegrity;
        else data.contactIntegrity = targetHealth.toFixed(3);
        // The sight is a projection of the fictional craft's own heading,
        // not a lock-on, predicted lead or change to the simulation.
        sightRotation.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
        sightPoint.set(0, 0, sightDistance).rotateByQuaternionToRef(sightRotation, sightPoint);
        sightPoint.addInPlace(camera.position);
        Vector3.TransformCoordinatesToRef(sightPoint, scene.getTransformMatrix(), sightPoint);
        const sx = 0.5 + 0.5 * sightPoint.x,
          sy = 0.5 - 0.5 * sightPoint.y;
        const sight =
          sx > 0 && sx < 1 && sy > 0 && sy < 1 && sightPoint.z >= 0 && sightPoint.z <= 1
            ? { x: sx, y: sy }
            : undefined;
        const active = currentEmitter();
        const count = allEmitters.length;
        data.bolts = String(cues.active.reduce((n, cue) => n + (cue.bolts?.length ?? 0), 0));
        data.emitter = active?.id ?? "";
        options.onFrame({
          emitter: {
            label: active?.label ?? "No emitter",
            tint: active ? "#ff1726" : "#7f8489",
            count,
          },
          ...(sight && { sight }),
          ...(targetName && targetHealth !== undefined && { targetName, targetHealth }),
          speed: pose.speed,
          drive: pose.drive,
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
          physics.clearSteering();
          resetTime();
          gestures.paused(value);
          overlay?.frame(samples, scene.getTransformMatrix(), paused, physics.verdict);
          hud(performance.now(), true);
        },
        cycleEmitter() {
          if (!enabled() || allEmitters.length < 2) return;
          emissionIndex = (emissionIndex + 1) % allEmitters.length;
          hud(performance.now(), true);
        },
        cycleCamera() {
          if (!enabled()) return;
          if (director) { director.edit.next();return; }
          eyes.cycle();
          insidePilot = eyes.inCockpit;
          pilot?.cockpit(insidePilot);
          hud(performance.now(), true);
        },
        press(action, held) {
          if (!director && (enabled() || !held)) input.press(action, held);
        },
        reset() {
          if (disposed) return;
          gestures.reset();
          cues.clear();
          inFlight.clear();
          confirmed.length = 0;
          delete data.cutPart;
          lastImpact = undefined;
          smoke?.reset();
          fighterSmoke.reset();
          damage?.reset();
          detail.reset();
          physics.reset();
          for (const mount of mounts) mount.clearField?.();
          engineLight.fill(idleExhaust);
          director?.rig.clear();
          director?.edit.reset();
          director?.screen.reset();
          eyes.reset();
          resetTime();
          target = -1;
          options.onStatus("");
          samples = physics.sample();
          pose = firstPose(samples);
          dirty = true;
          hud(performance.now(), true);
        },
      };
      const gestures = director ? bindBroadcast(handle,enabled) : bindFlight(canvas, input, eyes, handle, enabled);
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
        director?.rig.clear();
        queue.dispose();
        effects.dispose();
        fighterSmoke.dispose();
        smoke?.dispose();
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
          if (enabled()) {
            const seconds = last ? Math.max(0, (at - last) / 1000) : 0;
            last = at;
            // Presentation throttling must not change simulation step size.
            visualDt +=
              clock.advance(seconds, (dt) => {
                cues.tick(dt);
                inFlight.tick(dt, arrive);
                // GPU and worker replies may arrive while paused. Apply
                // their once-only effects at the next simulation boundary.
                if (confirmed.length) {
                  const current = physics.sample();
                  for (const { index, site, fixed } of confirmed.splice(0)) {
                    const body = current[index],
                      ship = ships[index];
                    if (!body || body.disabled || !ship) continue;
                    const { position, direction } = worldContact(
                      body,
                      ship.center,
                      site.point,
                      site.normal,
                    );
                    if (fixed) {
                      showImpact(
                        { kind: "hit", id: body.id, position, direction, end: position },
                        current,
                      );
                      continue;
                    }
                    data.cutPart = site.part;
                    physics.confirm(index, position, direction);
                  }
                }
                const sample = input.sample(dt, lead.profile.turnRate);
                const group = currentEmitter();
                physics.step(
                  dt,
                  !sample.fire
                    ? sample
                    : !group || inFlight.length >= (battle ? contactBudget : (damage?.free ?? 0))
                      ? { ...sample, fire: false }
                      : group.directions && group.directions.every((n) => n[2] <= 0.5)
                        ? { ...sample, visualOnly: true }
                        : sample,
                );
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
          const next = firstPose(samples);
          if (!battle && next.disabled && !pose.disabled)
            options.onStatus("Hull disabled · R to reset");
          pose = next;
          engineFrames.length = 0;
          let litMoving = 0;
          const failedCraft: string[] = [];
          const darkLensCraft: string[] = [];
          for (let i = 0; i < mounts.length; i++) {
            const sample = samples[i], ship = ships[i], mount = mounts[i];
            if (!sample || !ship || !mount) continue;
            const moving = runningExhaust(sample.speed, ship.profile.speedLimit);
            // Display accepted thrust, not a held or already exhausted button.
            const boost = sample.drive?.mode === "boost";
            const target = sample.drive
              ? Math.max(moving, exhaustTarget(boost ? 1 : sample.drive.throttle, boost, sample.drive.mode === "braking"))
              : moving;
            const power = sample.disabled ? 0
              : spoolExhaust(engineLight[i] ?? idleExhaust, target, visualDt);
            engineLight[i] = power;
            const failed = failedDriveMask(ship.profile, sample, mount.exhausts, request.seed, battle?.parts[i]?.capital);
            mount.frame(sample, pose.position, power, visualDt, failed);
            // The mount may retire a named outlet on this very frame.
            const outlets = mount.exhausts;
            if (!sample.disabled && outlets?.length) {
              engineFrames.push({ outlets, pose: sample, centre: ship.center, power, ...(failed && { failed }) });
              if (failed) failedCraft.push(i + ":" + failed);
              if (mount.darkLensMask) darkLensCraft.push(i + ":" + mount.darkLensMask);
              if (sample.speed > 0.035 && power > idleExhaust) litMoving++;
            }
          }
          data.exhaustPower = (engineLight[0] ?? idleExhaust).toFixed(4);
          data.engineCraft = String(engineFrames.length);
          data.litMovingCraft = String(litMoving);
          if (battle)
            data.capitalOffsets = samples
              .flatMap((s) => s.shield === undefined ? [] : [s.position.x.toFixed(3)])
              .join(",");
          damage?.frame(samples, pose.position, visualDt);
          if (director) {
            const shot = director.edit.frame(physics.elapsed, samples, cues.active, director.rig.cabin, !!physics.verdict, director.rig.twoShot);
            director.rig.frame(shot, physics.elapsed, samples, pose.position);
          } else {
            // Like the existing chase view, the shot is not a physical
            // object. Skip its wider excursion near an actual large hull.
            const clearView = !pose.disabled && (!pose.trick || samples.every((body, i) =>
              body.id === pose.id || body.disabled || Math.hypot(body.position.x-pose.position.x,
                body.position.y-pose.position.y,body.position.z-pose.position.z) >
                (otherRadii[i] ?? 0)+extraView));
            eyes.frame(pose, visualDt, clearView);
            if (pilot && insidePilot !== eyes.inCockpit) {
              insidePilot = eyes.inCockpit;
              pilot.cockpit(insidePilot);
            }
          }
          detail.frame(samples, pose.position, camera);
          smoke?.frame(camera, pose.position, visualDt);
          fighterSmoke.frame(engineFrames, camera, pose.position, visualDt);
          data.fighterSmoke = String(fighterSmoke.active);
          data.fighterVaporVisible = String(fighterSmoke.visible);
          data.fighterSparks = String(fighterSmoke.sparks);
          data.failedOutlets = failedCraft.join(",");
          data.darkLensOutlets = darkLensCraft.join(",");
          visualDt = 0;
          data.exhausts = String(mounts[0]?.exhausts?.length ?? 0);
          data.residue = String(smoke?.active ?? 0);
          effects.frame(cues, camera, pose.position, engineFrames, samples);
          environment.visibility(camera.position, camera.maxZ, true, false);
          scene.render();
          overlay?.frame(samples, scene.getTransformMatrix(), paused, physics.verdict);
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
