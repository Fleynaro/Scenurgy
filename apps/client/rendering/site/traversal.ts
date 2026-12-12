import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { SiteGeometry, SitePartRange, SitePlan, SitePoint } from "@scenurgy/settlement-pack";
import { enableNativePhysics } from "../../physics/native-scene";
import { groundSamples } from "../../diagnostics/ground-samples";
import { bindWalkingInput } from "../../player/walking-input";
import { readSiteSurfaces } from "./physical-surfaces";
import type { SiteSurfaces } from "./physical-surfaces";
import { enterSiteGround, installSiteGround } from "./native-ground";
import type { SiteGround } from "./native-ground";

/** Inspection camera lease; World mutation, historical effects and action events belong elsewhere. */
export interface SiteTraversal {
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
 * @returns Modes, an explicit metre-bounded sight ray and idempotent teardown. */
export function mountSiteTraversal(
  scene: Scene,
  geometry: SiteGeometry,
  plan: SitePlan,
  orbit: ArcRotateCamera,
  canvas: HTMLCanvasElement,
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
  const direction = (): SitePoint => [
    Math.cos(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.sin(yaw) * Math.cos(pitch),
  ];
  const project = () => {
    const pose = ground?.controller.snapshot();
    if (!pose || !camera) return;
    const [x, y, z] = pose.centre;
    camera.position.set(x, y + 0.62, z);
    camera.setTarget(camera.position.add(new Vector3(...direction())));
  };
  const exit = () => {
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
      if (!active || !ground || scene.activeCamera !== camera || !live()) return;
      const state = ground.current();
      samples.submit(state.tick, ground.controller.snapshot(), state.covered !== undefined);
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
      ground.advance();
      const move = input.sample();
      yaw += move.turn * 0.055 + move.lookX;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      pitch = Math.max(-1.35, Math.min(1.35, pitch + move.lookY));
      if (move.forward || move.right) {
        const len = Math.max(1, Math.hypot(move.forward, move.right));
        const x = (move.forward * Math.cos(yaw) - move.right * Math.sin(yaw)) / len,
          z = (move.forward * Math.sin(yaw) + move.right * Math.cos(yaw)) / len;
        const axes = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, z))] as const;
        const stamp = ground.current();
        const result = ground.controller.step(stamp, axes);
        samples?.step(stamp.tick, axes, result, ground.controller.snapshot());
      }
      project();
    }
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
  return {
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
      return surfaces.inspect(eye, direction(), Math.min(48, plan.cellSize * plan.size));
    },
    dispose() {
      if (signal.aborted) return;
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
