import { levelsMechanismCapability, levelsScope } from "@scenurgy/levels-pack/world";
import type { PlayerControls, PlayerSource, SimulationBookmark } from "@scenurgy/player-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import { createGroundedView, groundedActorHalfExtents } from "../../grounded-view";
import { mountLevelOptics } from "./interaction-optics";
import { mountPassageClearance } from "./passage-clearance";
import { mountInteractionPanel } from "./interaction-panel";
import { levelMotion, levelStaticPins, mountLevelMovers, supportsMovingContact } from "./runtime";
import type { ReceivedLevels } from "./receive";
import type { createLevelView } from "./view";

/** Levels owns frame placement and the verified static stream. Reuse the
 * player controller, moving-contact capability and World journal as-is. */
export async function mountLiveLevel(
  read: ReceivedLevels,
  view: ReturnType<typeof createLevelView>,
  controls: PlayerControls,
  source: PlayerSource,
  signal: AbortSignal,
  observe: (phase: string) => OperationObservation,
) {
  const { head, journal, system } = read;
  const { construction, frame, owner, recipeDigest, witness, staticContacts, plan } = system;
  const binding = journal.read().asset(owner);
  const room = plan.rooms[0];
  if (!binding || !room || binding.recipe.digest !== recipeDigest)
    throw Error("Verified Levels binding is absent.");
  const current = () =>
    !signal.aborted &&
    !view.scene.isDisposed &&
    journal.read().asset(owner) === binding &&
    journal.read().entity(owner)?.status === "live";
  const manifest = system.model.mechanisms ?? ({ schemaVersion: 1, controls: [] } as const);
  const motion = levelMotion(
    journal,
    owner,
    recipeDigest,
    witness,
    manifest,
    source.kind === "restored" ? source.simulation : undefined,
  );
  const { status, canvas } = controls;
  const refresh = () => {
    status.dataset.worldRevision = String(journal.head().revision);
    status.dataset.simulationTick = String(motion.tick());
  };
  view.project(motion.poses());
  if (source.kind === "restored") status.dataset.resumedSimulationTick = String(motion.tick());
  let movers: ReturnType<typeof mountLevelMovers> | undefined;
  let grounded: ReturnType<typeof createGroundedView> | undefined;
  let panel: ReturnType<typeof mountInteractionPanel> | undefined;
  const provider = await levelsMechanismCapability();
  let disposeGround: (() => void) | undefined,
    disposeFallback: (() => void) | undefined,
    removeClearance: (() => void) | undefined,
    disposeOptics: (() => void) | undefined;
  const dispose = () => {
    disposeFallback?.();
    // Retire both observations before the walking lease or renderer they read.
    disposeOptics?.();
    removeClearance?.();
    disposeGround?.();
    panel?.dispose();
    delete status.dataset.simulationTick;
    delete status.dataset.resumedSimulationTick;
  };
  try {
    signal.throwIfAborted();
    if (supportsMovingContact(construction, manifest))
      try {
        const { candidates, pins } = await levelStaticPins(
          owner,
          frame,
          staticContacts,
          construction,
        );
        signal.throwIfAborted();
        // The retained Levels catalog publishes only this finite assembly.
        // Everything outside the verified room/connection construction is open
        // space, but a free-standing actor still has to find native floor support.
        const covered: AssetBounds = {
          min: levelsScope.min,
          max: levelsScope.max,
        };
        const yaw = room.ports[0]?.yaw ?? 0;
        grounded = createGroundedView(
          {
            grant: { frame, epoch: head.writerEpoch, tick: motion.tick(), covered, pins },
            candidates,
            witness,
            start: [room.at[0], room.at[1] + 0.93, room.at[2]],
            forward: [Math.cos(yaw), Math.sin(yaw)],
            current,
            ...(source.kind === "restored" && source.viewpoint && { saved: source.viewpoint }),
            inspectLabel: "Inspect level",
            allowWalkingInput: () => !!panel && !panel.pending() && !motion.moving(),
            // Native restore verifies the current pose. The additional swept
            // check also covers the remaining motion after a cold Continue.
            allowPlacement: (centre) =>
              manifest.controls.every(
                (control) =>
                  !motion.at(control).moving ||
                  movers?.clearForActor(control, centre, groundedActorHalfExtents) === true,
              ),
            attachMovers(scene) {
              movers = mountLevelMovers(
                scene,
                owner,
                construction,
                manifest,
                binding.pose,
                covered,
                motion,
                view.project,
              );
              return movers;
            },
            stepMovers() {
              if (!movers) throw Error("Native moving contacts are not installed.");
              movers.step();
              panel?.update();
              refresh();
            },
          },
          controls,
          signal,
          observe,
        );
        // Unsupported native coverage or larger contact budgets may still be
        // inspected; neither renders nor gate controls certify a walking route.
        disposeGround = await grounded.install(view.scene, view.camera);
        removeClearance = mountPassageClearance(
          canvas,
          view.scene,
          plan.links,
          grounded.contactDomain,
          motion.tick,
        );
      } catch (error) {
        signal.throwIfAborted();
        console.warn("Native Levels contact admission refused.", error);
      }
    // During native admission the controller has not yet established a safe
    // spawn. Do not admit a concurrent motion between that check and attachment.
    panel = mountInteractionPanel(
      canvas,
      journal,
      owner,
      recipeDigest,
      manifest,
      provider,
      motion,
      source.kind === "restored" && source.checkpointWritable === true,
      current,
      (control) => {
        const actor = grounded?.occupantCentre();
        return !actor || movers?.clearForActor(control, actor, groundedActorHalfExtents) === true;
      },
      signal,
    );
    if (status.dataset.collisionReady !== "true") {
      // Walk admission (e.g. an iris aperture or over-budget contacts) can
      // decline while the authoritative, saved visual projection still works.
      const interval = 1000 / 60;
      let previous = performance.now(),
        debt = 0;
      const token = view.scene.onBeforeRenderObservable.add(() => {
        if (!current()) return;
        const now = performance.now();
        debt = document.hidden ? 0 : Math.min(interval * 3, debt + Math.max(0, now - previous));
        previous = now;
        while (debt >= interval) {
          view.project(motion.advance());
          debt -= interval;
        }
        panel?.update();
        refresh();
      });
      disposeFallback = () => view.scene.onBeforeRenderObservable.remove(token);
      status.textContent =
        "Level available for inspection. Walking is unavailable for these contacts.";
    }
    refresh();
    disposeOptics = mountLevelOptics(read, view, canvas, motion, current, signal);
    return {
      dispose,
      viewpoint: () => grounded?.viewpoint(),
      simulation: (): SimulationBookmark | undefined => (current() ? motion.snapshot() : undefined),
      walking: status.dataset.collisionReady === "true",
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
