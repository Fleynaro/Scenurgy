import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { SiteGeometry, SitePartRange, SitePlan, SitePoint } from "@scenurgy/settlement-pack";
import { enableNativePhysics } from "../../physics/native-scene";
import type { WalkWindow, RoadPhase } from "./walk-window";
import { groundSamples } from "../../diagnostics/ground-samples";
import { bindWalkingInput } from "../../player/walking-input";
import { readSiteSurfaces } from "./physical-surfaces";
import type { SiteSurfaces } from "./physical-surfaces";
import { enterSiteGround, installSiteGround } from "./native-ground";
import type { SiteGround } from "./native-ground";

/** Inspection camera lease; World mutation, historical effects and action events belong elsewhere. */
export interface RoadWalking {
  phase(): RoadPhase;
  prepare(listener: (phase: RoadPhase, reason?: string) => void): boolean;
  depart(): boolean;
  leave(): boolean;
}
interface Extension {
  walk(local: SiteGround, yaw: number, pitch: number): WalkWindow | undefined;
  inspect(eye: SitePoint, direction: SitePoint, limit: number): SitePartRange | null;
}
export interface SiteTraversal {
  readonly road?: RoadWalking;
  enter(): Promise<boolean>;
  exit(): void;
  active(): boolean;
  inspect(): SitePartRange | null;
  dispose(): void;
}

/** Attach lazy native exploration to a committed site. No keyboard controls, Havok bodies
 * or synthetic observer are acquired until the player elects to walk.
 * @param scene - Right-handed viewport world. @param geometry - Full near-detail recipe.
 * @param plan - Independently retained World plan. @param orbit - Existing inspection camera.
 * @param canvas - Focus-scoped viewport; the existing input adapter supplies keyboard/touch look and movement.
 * @param extension - Optional signed road owner and visible packet inspector.
 * @returns Modes, an explicit metre-bounded sight ray and idempotent teardown. */
export function mountSiteTraversal(
  scene: Scene,
  geometry: SiteGeometry,
  plan: SitePlan,
  orbit: ArcRotateCamera,
  canvas: HTMLCanvasElement,
  extension?: Extension,
): SiteTraversal {
  const life = new AbortController(),
    signal = life.signal,
    live = () => !signal.aborted && !scene.isDisposed,
    pause = () => new Promise<void>((r) => setTimeout(r, 0));
  let ground: SiteGround | undefined,
    surfaces: SiteSurfaces | undefined,
    input: ReturnType<typeof bindWalkingInput> | undefined,
    camera: TargetCamera | undefined,
    pad: HTMLDivElement | undefined,
    pending: Promise<boolean> | undefined,
    active = false,
    requested = false,
    yaw = 0,
    pitch = 0,
    debt = 0,
    last = 0,
    originalTab: string | null = null;
  let road: WalkWindow | undefined;
  let changed: ((phase: RoadPhase, reason?: string) => void) | undefined;
  let phase: RoadPhase = "survey",
    tick = 0;
  const report = () => {
    const next = road?.stage() ?? "survey";
    if (next === phase) return;
    phase = next;
    changed?.(phase, road?.reason());
  };
  const direction = (): SitePoint => [
    Math.cos(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.sin(yaw) * Math.cos(pitch),
  ];
  const project = () => {
    const centre = road ? road.sample()?.local : ground?.controller.snapshot()?.centre;
    if (!centre || !camera) return;
    const [x, y, z] = centre;
    camera.position.set(x, y + 0.62, z);
    // Babylon setTarget nudges position.z when the look vector lies on
    // +/-X. A walking eye must never inherit this displacement. Use
    // the same pitch/heading convention as the existing flight camera.
    camera.rotation.set(-pitch, Math.PI / 2 - yaw, 0);
  };
  const resume = () => {
    debt = 0;
    last = performance.now();
    input?.clear();
    project();
    report();
    canvas.focus({ preventScroll: true });
  };
  const leave = () => {
    if (!road?.leave()) return false;
    road = undefined;
    resume();
    changed = undefined;
    return true;
  };
  const exit = () => {
    if (road && !leave()) return;
    requested = false;
    if (!active) return;
    active = false;
    if (pad) pad.hidden = true;
    input?.clear();
    debt = 0;
    if (!scene.isDisposed) {
      scene.activeCamera = orbit;
      orbit.attachControl(canvas, false);
    }
  };
  // A free camera may borrow this canvas while the walker stays at its admitted pose.
  // Revoke touch and held keys in both directions, including presses from before the handoff.
  const handoff = scene.onActiveCameraChanged.add(() => {
    // A complete flight can begin and end before the lazy native installer resolves. That
    // superseded request must never take the orbit back from the returning user.
    if (!active && scene.activeCamera !== orbit && scene.activeCamera !== camera) requested = false;
    input?.clear();
    if (pad) pad.hidden = !active || scene.activeCamera !== camera;
    last = performance.now();
    debt = 0;
  });
  const samples = groundSamples(canvas);
  const submitted =
    samples &&
    scene.onAfterRenderObservable.add(() => {
      if (!active || !ground || !camera || scene.activeCamera !== camera || !live()) return;
      const measured = road?.sample();
      const pose = road ? measured?.logical : ground.controller.snapshot();
      const eye = camera.position;
      samples.submit(tick, pose, !!pose && ground.current().covered !== undefined, {
        origin: measured?.origin ?? [0, 0],
        local: measured?.local ?? pose?.centre ?? [0, 0, 0],
        eye: [eye.x, eye.y, eye.z],
        phase,
      });
    });
  const update = scene.onBeforeRenderObservable.add(() => {
    if (!active || !ground || !input || scene.activeCamera !== camera) return;
    if (!live() || !ground.current().covered) {
      exit();
      return;
    }
    const now = performance.now();
    const elapsed = Math.max(0, now - last);
    last = now;
    if (document.hidden) {
      debt = 0;
      return;
    }
    const interval = 1000 / 30;
    debt = Math.min(3 * interval, debt + elapsed);
    while (debt >= interval) {
      debt -= interval;
      tick++;
      if (!road) ground.advance();
      const move = input.sample();
      yaw += move.turn * 0.055 + move.lookX;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      pitch = Math.max(-1.35, Math.min(1.35, pitch + move.lookY));
      if (move.forward || move.right) {
        const len = Math.max(1, Math.hypot(move.forward, move.right));
        const x = (move.forward * Math.cos(yaw) - move.right * Math.sin(yaw)) / len,
          z = (move.forward * Math.sin(yaw) + move.right * Math.cos(yaw)) / len;
        const axes = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, z))] as const;
        const result = road ? road.advance(axes) : ground.controller.step(ground.current(), axes);
        if (result)
          samples?.step(
            tick,
            axes,
            result,
            road ? road.sample()?.logical : ground.controller.snapshot(),
          );
      } else road?.advance();
    }
    // A published display can rebase even at rest or before the next fixed tick.
    project();
    report();
  });
  const prepare = async () => {
    if (!surfaces) surfaces = await readSiteSurfaces(geometry, plan, signal, pause);
    if (!surfaces || !live()) return false;
    if (!scene.getPhysicsEngine() && !(await enableNativePhysics(scene, live))) return false;
    if (!live()) return false;
    if (!ground) ground = await installSiteGround(scene, plan, surfaces, signal, pause);
    if (!ground || !live()) return false;
    if (!camera) {
      const spawn = enterSiteGround(plan, ground);
      if (!spawn) return false;
      yaw = spawn.yaw;
      camera = new TargetCamera("grounded site observer", Vector3.Zero(), scene);
      camera.fov = Math.PI / 3;
      camera.minZ = 0.04;
      camera.maxZ = orbit.maxZ;
      originalTab = canvas.getAttribute("tabindex");
      canvas.tabIndex = 0;
      pad = document.createElement("div");
      pad.className = "walk-pad";
      pad.hidden = true;
      pad.setAttribute("role", "group");
      pad.setAttribute("aria-label", "Walking controls");
      canvas.after(pad);
      input = bindWalkingInput(canvas, pad);
    }
    // Preparing the native coverage is asynchronous. A newer camera may own the display even
    // though its user started walking from orbit. Retain the prepared contacts for another try.
    if (!requested || !pad || !ground.current().covered || scene.activeCamera !== orbit)
      return false;
    orbit.detachControl();
    scene.activeCamera = camera;
    project();
    active = true;
    pad.hidden = false;
    last = performance.now();
    debt = 0;
    canvas.focus({ preventScroll: true });
    return true;
  };
  const control: RoadWalking = {
    phase: () => phase,
    prepare(listener) {
      if (!extension || road || !ground || !active || !live() || scene.activeCamera !== camera)
        return false;
      road = extension.walk(ground, yaw, pitch);
      if (!road) return false;
      changed = listener;
      resume();
      return true;
    },
    depart() {
      if (!active || !live() || scene.activeCamera !== camera || !road?.depart()) return false;
      resume();
      return true;
    },
    leave,
  };
  return {
    ...(extension && { road: control }),
    enter() {
      if (!live()) return Promise.resolve(false);
      requested = true;
      if (active) return Promise.resolve(true);
      pending ??= prepare()
        .catch(() => false)
        .finally(() => {
          pending = undefined;
        });
      return pending;
    },
    exit,
    active: () => active,
    inspect() {
      if (!active || !live() || !camera || !surfaces) return null;
      const eye: SitePoint = [camera.position.x, camera.position.y, camera.position.z];
      const limit = Math.min(48, plan.cellSize * plan.size);
      return road?.installed() && extension
        ? extension.inspect(eye, direction(), limit)
        : surfaces.inspect(eye, direction(), limit);
    },
    dispose() {
      if (signal.aborted) return;
      changed = undefined;
      road?.dispose();
      road = undefined;
      exit();
      life.abort();
      scene.onActiveCameraChanged.remove(handoff);
      scene.onBeforeRenderObservable.remove(update);
      if (submitted) scene.onAfterRenderObservable.remove(submitted);
      input?.dispose();
      pad?.remove();
      if (camera) {
        if (originalTab === null) canvas.removeAttribute("tabindex");
        else canvas.setAttribute("tabindex", originalTab);
        camera.dispose();
      }
      ground?.dispose();
    },
  };
}
