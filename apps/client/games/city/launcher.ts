import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { FrameData } from "../../generation/gateway";
import type { DriveGround } from "../drive/contact";
import type { rollingWindow } from "../drive/stream";
import { flyRocket, localImpact, type Rocket, type Impact } from "./projectile";
import { launcherView } from "./launcher-view";

/** @param host - Borrowed resources belonging to one mounted city session.
 * @returns Pedestrian controls and one bounded simulation task. Only one
 * rocket or structural transaction can be in flight. All mutations go
 * through the window coordinator, including after an origin shift. */
export function launcher(host: {
  canvas: HTMLCanvasElement;
  camera: TargetCamera;
  ground: DriveGround;
  region: ReturnType<typeof rollingWindow>;
  frame(): FrameData;
  enabled(): boolean;
  walking(): boolean;
  notify(message: string): void;
  signal: AbortSignal;
}) {
  const { camera, canvas, region, ground, signal } = host;
  const data = canvas.dataset;
  let view: ReturnType<typeof launcherView> | undefined;
  let equipped = false,
    ready = false,
    pending = false,
    reload = 0,
    shots = 0,
    hits = 0,
    panes = 0;
  let rocket: Rocket | undefined;
  const forward = new Vector3(0, 0, -1);
  const armed = () => equipped && host.walking();
  /** @returns Nothing. Keep the latest presented sight ray authoritative, even
   * when the player issued a turn after the most recent GPU submission. */
  function fire() {
    if (!host.enabled() || !armed() || !ready || pending || reload > 0 || rocket || region.updating)
      return;
    const [ox, oz] = region.origin,
      eye = camera.position;
    const v = camera.getDirection(forward).normalize().scaleInPlace(61);
    rocket = { point: [eye.x + ox, eye.y, eye.z + oz], velocity: [v.x, v.y, v.z], life: 2.6 };
    reload = 1.15;
    data.rockets = String(++shots);
    host.notify("");
  }
  /** @param hit - Closest contact from a fixed game tick. @returns After the
   * prepared replacement and debris have been accepted or explicitly rejected. */
  async function impact(hit: Impact) {
    const frame = host.frame();
    const target = hit.building && frame.instances.find((i) => i.id === hit.building);
    data.rocketContact = hit.building ?? "scenery";
    if (!target) {
      view?.burst(hit.point, 0);
      return;
    }
    // A cold GPU can require several readiness slices. Give feedback on
    // contact immediately, while only the committed cut releases shards.
    view?.burst(hit.point, 0);
    pending = true;
    const started = performance.now();
    try {
      const delta = await region.breach(frame, target, {
        point: localImpact(target, hit.point),
        radius: 2.12,
      });
      if (signal.aborted) return;
      if (delta.panes) view?.burst(hit.point, delta.panes);
      if (delta.span) {
        view?.falling.admit(target, delta);
        const counter = delta.span.upright ? "collapsedColumns" : "collapsedBays";
        data[counter] = String(Number(data[counter] ?? 0) + 1);
        data.fallingMembers = String(delta.debris.length);
      }
      if (delta.changed) {
        data.buildingHits = String(++hits);
        panes += delta.panes;
        data.brokenPanes = String(panes);
        data.breachMs = (performance.now() - started).toFixed(1);
        if (region.lastBreach) data.breachStages = JSON.stringify(region.lastBreach);
      }
    } catch (error) {
      if (!signal.aborted)
        host.notify(error instanceof Error ? error.message : "Building update failed");
    } finally {
      pending = false;
    }
  }
  /** Toggle only on foot. Allocate resources lazily for players who choose the launcher. */
  function toggle() {
    if (!host.enabled() || !host.walking()) return;
    view ??= launcherView(camera, ground);
    equipped = !equipped;
    ready = false;
  }
  // A free drag or touch gesture belongs exclusively to look controls.
  const down = (e: PointerEvent) => {
    if (
      e.button === 0 &&
      e.pointerType === "mouse" &&
      document.pointerLockElement === canvas &&
      !e.ctrlKey
    )
      fire();
  };
  const key = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (e.code === "KeyQ") toggle();
    else if (e.code === "KeyV") fire();
    else return;
    e.preventDefault();
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("keydown", key);
  return {
    toggle,
    fire,
    armed,
    get state() {
      return !armed()
        ? "off"
        : pending
          ? "updating"
          : !ready || reload > 0 || rocket
            ? "loading"
            : "ready";
    },
    /** @param dt - One fixed step in seconds. @returns Nothing. A fired rocket
     * continues moving when the pedestrian puts the launcher away. */
    step(dt: number) {
      if (!host.walking()) equipped = false;
      reload = Math.max(0, reload - dt);
      const landed = view?.falling.step(dt);
      if (landed) data.toppledColumns = String(Number(data.toppledColumns ?? 0) + landed);
      if (!rocket) return;
      const hit = flyRocket(ground, rocket, dt);
      if (rocket.life <= 0) rocket = undefined;
      if (hit) void impact(hit);
    },
    /** @param dt - Consumed simulation time. @returns Nothing. */
    draw(dt: number) {
      const visible = armed();
      view?.draw(region.origin, dt, visible, reload, rocket);
      ready = visible && (ready || !!view?.ready());
    },
    /** Reset input and flight only. Committed building history belongs to the lease. */
    reset() {
      equipped = ready = false;
      rocket = undefined;
      reload = 0;
    },
    dispose() {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("keydown", key);
      view?.dispose();
      for (const name of [
        "rpg",
        "rockets",
        "rocketContact",
        "buildingHits",
        "brokenPanes",
        "breachMs",
        "breachStages",
        "toppledColumns",
        "collapsedColumns",
        "collapsedBays",
        "fallingMembers",
      ])
        Reflect.deleteProperty(data, name);
    },
  };
}
