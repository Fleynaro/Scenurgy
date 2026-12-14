import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { DurableId, Vec2, Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { SolidRayDomain } from "../physics/physical-ray";
import { enableNativePhysics } from "../physics/native-scene";
import { activateStaticContacts } from "../physics/static-contacts";
import type {
  AttachedContacts,
  StaticContactGrant,
  StaticContactPayload,
} from "../physics/static-contacts";
import { createGroundedTraversal } from "../physics/traversal";
import type { GroundedTraversal, GroundPose, StairFlight } from "../physics/traversal";
import type { GroundViewpoint } from "../world/checkpoint-slot";
import { bindSightControl } from "./perception/control";
import type { ObserveSight } from "./perception/control";
import { bindWalkingInput } from "./walking-input";

/** Host-certified coverage, pin membership and suggested spawn in one right-handed local frame.
 * The eye never supplies a collider and the proposed spawn still needs native support and clearance. */
export interface WalkingWorld {
  readonly grant: StaticContactGrant;
  readonly candidates: readonly StaticContactPayload[];
  /** Original independently reconstructed geometry witness, used only to qualify a saved viewpoint. */
  readonly witness: string;
  /** Proposed capsule centre in metres and forward X/Z vector, before native admission. */
  readonly start: Vec3;
  /** Restrict a fresh spawn to this measured contributor, not another nearby face. */
  readonly startOwner?: DurableId;
  /** Optional, host-verified connections. Reset rehearses every native segment. */
  readonly stairs?: readonly StairFlight[];
  readonly forward: Vec2;
  /** @returns Whether this exact World head still authorizes every pinned solid in scope. */
  current(): boolean;
  readonly saved?: GroundViewpoint;
  /** Optional authorized observer query, never an orbit or physics pick. */
  readonly observeSight?: ObserveSight;
  /** Optional coherent moving body projection. Installs only after the static
   * pin set is verified. The caller retires this whole walking grant if it faults. */
  attachMovers?(scene: Scene): AttachedContacts;
  /** Update and validate the combined domain before querying the player capsule. */
  stepMovers?(actor: Vec3): void;
  /** Hold movement outside an active swept contact envelope, never move the actor as a side effect. */
  allowWalkingInput?(): boolean;
  /** Reject even a currently clear pose when an already committed stroke will
   * cross it. A rejected saved preference falls back to the normal checked spawn. */
  allowPlacement?(centre: Vec3): boolean;
  /** Label for non-walking mode; may be an interior survey camera. */
  readonly inspectLabel?: string;
}

interface GroundedControls {
  readonly canvas: HTMLCanvasElement;
  readonly status: HTMLElement;
  readonly step: HTMLButtonElement;
}

export const groundedCapsuleProfile = Object.freeze({
  radius: 0.35,
  height: 1.8,
  stepMetres: 0.1,
  maxGrade: 0.5,
  skinMetres: 0.02,
  groundSearchMetres: 0.3,
  endpointError: 1e-5,
});
/** Bounding box of the grounded capsule; conservative for transition admission. */
export const groundedActorHalfExtents: Vec3 = [
  groundedCapsuleProfile.radius,
  groundedCapsuleProfile.height / 2,
  groundedCapsuleProfile.radius,
];
const tickMs = 1000 / 30;
// Page-local activation counter for diagnostics. Not a grant, native handle,
// World stamp or bookmark; cold runs and different tabs are incomparable.
let activated = 0;

/** @param world - Bounded host snapshot with independently surveyed coverage and collision resources.
 * @param controls - The existing local viewport, status and optional action button.
 * @param signal - Owning player attempt, including pagehide and user cancellation.
 * @param observe - Realm-local OTel facade, used once per install/controller lifetime.
 * @returns An interaction installer and an optional save-barrier observer bookmark. */
export function createGroundedView(
  world: WalkingWorld,
  controls: GroundedControls,
  signal: AbortSignal,
  observe: (phase: string) => Pick<OperationObservation, "finish">,
) {
  const { canvas, step, status } = controls;
  let bookmark: GroundViewpoint | undefined;
  let occupant: GroundedTraversal | undefined;
  let contactDomain: (() => SolidRayDomain) | undefined;
  return {
    // A temporary camera handoff drops the save preference, not the already
    // placed capsule. Re-entering walk resumes that same physical location.
    occupantCentre: () =>
      !signal.aborted && world.current() ? occupant?.snapshot()?.centre : undefined,
    viewpoint: () => (!signal.aborted && world.current() ? bookmark : undefined),
    contactDomain: () => (!signal.aborted && world.current() ? contactDomain?.() : undefined),
    /** @param scene - Renderer-owned scene attached to the player canvas.
     * @param orbit - Existing inspection camera, retained when walking is unavailable.
     * @returns Cleanup before scene retirement, including controls, query shape and contact lease. */
    install: async (scene: Scene, orbit: ArcRotateCamera | FreeCamera): Promise<() => void> => {
      const live = () => !signal.aborted && !scene.isDisposed && world.current();
      let tick = world.grant.tick;
      const latest = () =>
        live() ? { frame: world.grant.frame, epoch: world.grant.epoch, tick } : undefined;
      status.dataset.collisionReady = "false";
      status.dataset.walkMode = "unavailable";
      if (!(await enableNativePhysics(scene, live))) return () => {};
      signal.throwIfAborted();
      const attachMovers = world.attachMovers?.bind(world);
      const contacts = await activateStaticContacts(scene, world.grant, world.candidates, latest, {
        signal,
        ...(attachMovers && { attach: () => attachMovers(scene) }),
        observation: observe("physics.static-contacts.activate"),
      });
      if (contacts.kind !== "Activated") return () => {};
      let revision: string | undefined;
      const clearRevision = () => {
        if (revision && status.dataset.contactRevision === revision)
          delete status.dataset.contactRevision;
      };
      let walk: GroundedTraversal | undefined;
      let unbind: (() => void) | undefined;
      let closed = false;
      const dispose = (): void => {
        if (closed) return;
        closed = true;
        unbind?.();
        if (occupant === walk) occupant = undefined;
        walk?.dispose();
        contacts.dispose();
        if (contactDomain === contacts.current) contactDomain = undefined;
        clearRevision();
        bookmark = undefined;
        // A retired async installer may finish after a new attempt has claimed these shared controls.
        if (!signal.aborted) {
          status.dataset.collisionReady = "false";
          status.dataset.walkMode = "unavailable";
          step.hidden = step.disabled = true;
        }
      };
      try {
        signal.throwIfAborted();
        const controller = createGroundedTraversal(
          scene,
          contacts.current,
          groundedCapsuleProfile,
          observe("physics.grounded-traversal"),
          world.stairs,
        );
        walk = controller;
        const stamp = contacts.current();
        const saved = world.saved;
        // A malformed or obsolete viewpoint is just an unusable preference. Even a correctly
        // paired bookmark needs native revalidation against this continuation's new lease.
        const candidate =
          saved?.witness === world.witness &&
          saved.frame === stamp.frame &&
          saved.centre.every(
            (v, i) =>
              v >= Number(world.grant.covered.min[i]) && v <= Number(world.grant.covered.max[i]),
          )
            ? controller.restore(stamp, saved)
            : undefined;
        const restored =
          candidate?.kind === "Placed" && world.allowPlacement?.(candidate.pose.centre) !== false
            ? candidate
            : undefined;
        const initial =
          restored?.kind === "Placed" ? restored : controller.reset(stamp, world.start);
        if (
          initial.kind !== "Placed" ||
          (!restored && world.allowPlacement?.(initial.pose.centre) === false) ||
          (restored?.kind !== "Placed" &&
            world.startOwner !== undefined &&
            initial.pose.support !== world.startOwner)
        ) {
          dispose();
          return () => {};
        }
        occupant = controller;
        contactDomain = contacts.current;
        revision = String(++activated);
        status.dataset.contactRevision = revision;
        status.dataset.collisionReady = "true";
        status.dataset.contactBodies = String(contacts.bodies);
        status.dataset.contactTriangles = String(contacts.triangles);
        let pose: GroundPose = initial.pose;
        let yaw =
          restored?.kind === "Placed" && saved
            ? saved.yaw
            : Math.atan2(world.forward[1], world.forward[0]);
        let pitch = restored?.kind === "Placed" && saved ? saved.pitch : 0;
        const camera = new TargetCamera("grounded-observer", Vector3.Zero(), scene);
        // Use the synthetic eye's vertical 60° angle on a portrait display as
        // well. Aspect ratio controls the horizontal field without cropping height.
        camera.fov = Math.PI / 3;
        camera.minZ = 0.04;
        camera.maxZ = orbit.maxZ;
        const pad = document.createElement("div");
        pad.className = "walk-pad";
        pad.setAttribute("role", "group");
        pad.setAttribute("aria-label", "Walking controls");
        pad.hidden = true;
        canvas.after(pad);
        const input = bindWalkingInput(canvas, pad);
        const sight = world.observeSight && bindSightControl(pad, canvas, world.observeSight);
        const priorTab = canvas.getAttribute("tabindex");
        canvas.tabIndex = 0;
        let active = false,
          previous = performance.now(),
          debt = 0;
        /** Camera eyes remain inside the mechanical capsule and face its local heading. */
        const project = (): void => {
          const { centre } = pose,
            eye = camera.position,
            eyeY = centre[1] + 0.62;
          eye.set(centre[0], eyeY, centre[2]);
          camera.setTarget(
            eye.add(
              new Vector3(
                Math.cos(yaw) * Math.cos(pitch),
                Math.sin(pitch),
                Math.sin(yaw) * Math.cos(pitch),
              ),
            ),
          );
          // TargetCamera.setTarget can mutate camera.position.z by a rendering
          // epsilon on an X heading. Sight belongs to the accepted actor pose,
          // not to that implementation detail (or an orbit camera).
          sight?.aim({ eye: [centre[0], eyeY, centre[2]], yaw, pitch });
          bookmark = { witness: world.witness, frame: pose.frame, centre, yaw, pitch };
          status.dataset.walkCentre = centre.join(",");
          status.dataset.walkYaw = String(yaw);
          status.dataset.walkPitch = String(pitch);
        };
        /** @param on - Enter first person only with a live domain. Orbit always remains available. */
        function mode(on: boolean): void {
          input.clear();
          previous = performance.now();
          debt = 0;
          active = on && contacts.kind === "Activated" && contacts.current().covered !== undefined;
          pad.hidden = !active;
          step.textContent = active
            ? (world.inspectLabel ?? "Inspect from outside")
            : "Walk on ground";
          step.hidden = step.disabled = false;
          if (active) {
            orbit.detachControl();
            project();
            scene.activeCamera = camera;
            canvas.focus({ preventScroll: true });
          } else {
            sight?.aim();
            bookmark = undefined;
            scene.activeCamera = orbit;
            orbit.attachControl(canvas, true);
          }
          status.dataset.walkMode = active ? "walking" : "orbit";
          delete status.dataset.walkResult;
          status.textContent = active ? "Walking on checked ground." : "Inspecting the terrain.";
        }
        const toggle = (): void => {
          if (!active && world.allowWalkingInput?.() === false) return;
          if (scene.activeCamera !== camera && scene.activeCamera !== orbit) return;
          mode(!active);
        };
        step.addEventListener("click", toggle);
        mode(restored?.kind === "Placed");
        // Free flight owns its own controls. Keep this bookmark at the grounded pose while
        // the camera is borrowed, and release held keys and touch input on each handoff.
        const handoff = scene.onActiveCameraChanged.add(() => {
          input.clear();
          previous = performance.now();
          debt = 0;
          pad.hidden = !active || scene.activeCamera !== camera;
        });
        const update = scene.onBeforeRenderObservable.add(() => {
          // Borrowing the camera suppresses walk input, not World motion.
          const walking = active && scene.activeCamera === camera;
          if (active && !walking && !world.stepMovers) return;
          if (!live() || !contacts.current().covered) {
            // A changed head, native membership or ownership invalidates the complete local domain.
            // Stop projecting walkability and discard the optional bookmark before accepting another input.
            if (active) mode(false);
            clearRevision();
            status.dataset.collisionReady = "false";
            status.dataset.walkMode = "unavailable";
            step.hidden = step.disabled = true;
            return;
          }
          const now = performance.now(),
            delta = now - previous;
          previous = now;
          if ((!active && !world.stepMovers) || document.hidden) {
            debt = 0;
            return;
          }
          // Cap overdue work at three ticks. Background time and GPU stalls cannot cause a jump.
          debt = Math.min(tickMs * 3, debt + Math.max(0, delta));
          while (debt >= tickMs) {
            debt -= tickMs;
            tick++;
            try {
              world.stepMovers?.(pose.centre);
            } catch {
              // Do not query against a partly updated moving/static native domain.
              mode(false);
              dispose();
              status.textContent = "Walking unavailable: moving contacts could not be verified.";
              return;
            }
            if (!walking) continue;
            const move = input.sample();
            const admitted = world.allowWalkingInput?.() !== false;
            yaw += move.turn * 0.055 + move.lookX;
            yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
            pitch = Math.max(-1.35, Math.min(1.35, pitch + move.lookY));
            if (admitted && (move.forward !== 0 || move.right !== 0)) {
              // In a right-handed frame forward × up is screen-right. Normalize diagonal input
              // before rotating; otherwise the rotated axes could exceed the native [-1,1] contract.
              const scale = Math.max(1, Math.hypot(move.forward, move.right));
              const x = (move.forward * Math.cos(yaw) - move.right * Math.sin(yaw)) / scale;
              const z = (move.forward * Math.sin(yaw) + move.right * Math.cos(yaw)) / scale;
              const result = controller.step(contacts.current(), [
                Math.max(-1, Math.min(1, x)),
                Math.max(-1, Math.min(1, z)),
              ]);
              if (result.kind !== status.dataset.walkResult) {
                if (result.kind === "Blocked") status.textContent = "Movement blocked here.";
                else if (result.kind === "Incomplete")
                  status.textContent = "Waiting for checked ground.";
                else status.textContent = "Walking on checked ground.";
              }
              status.dataset.walkResult = result.kind;
              if (result.kind === "Moved") pose = result.pose;
            }
            if (move.forward || move.right || move.turn || move.lookX || move.lookY) project();
          }
        });
        unbind = () => {
          scene.onActiveCameraChanged.remove(handoff);
          scene.onBeforeRenderObservable.remove(update);
          step.removeEventListener("click", toggle);
          sight?.dispose();
          input.dispose();
          if (priorTab === null) canvas.removeAttribute("tabindex");
          else canvas.setAttribute("tabindex", priorTab);
          scene.activeCamera = orbit;
          camera.dispose();
        };
        return dispose;
      } catch (error) {
        dispose();
        throw error;
      }
    },
  };
}
