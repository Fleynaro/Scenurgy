import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { projectBuiltAsset } from "@scenurgy/asset-sdk/gallery-provider";
import { joinerySeatScenario as kit, joineryFinishes } from "@scenurgy/interior-pack/chair-rest";
import {
  PlayerRefusal,
  type PlayerControls,
  type PlayerSource,
  type PlayerView,
} from "@scenurgy/player-sdk";
import type { OperationObservation, Telemetry } from "@scenurgy/telemetry";
import { mountOccupants, supportSheet } from "../../../rendering/occupants";
import { inspect, receiveInspection } from "../inspection";
import { seatingMotion } from "./motion";
import { seatControls } from "./panel";

/** @param source - Fresh wire or a cold journal. @param signal - Player cancellation.
 * @param observe - Host-owned telemetry. @param trace - Optional generation trace.
 * @returns Verified chair surfaces, floor and participants, without a writer. */
export async function receiveSeat(
  source: PlayerSource,
  signal: AbortSignal,
  observe: (phase: string) => OperationObservation,
  trace?: PlayerControls["trace"],
) {
  signal.throwIfAborted();
  const { metadata } = await kit.installation();
  const journal = await receiveInspection(
    metadata.lock,
    kit.capability,
    source,
    signal,
    observe,
    trace,
  );
  const { head, view } = journal.snapshot();
  const verified = await kit.restore(journal, signal);
  signal.throwIfAborted();
  const near = verified?.levels[0];
  if (
    !verified ||
    !near ||
    journal.head() !== head ||
    journal.read() !== view ||
    verified.binding !== view.asset(verified.binding.owner) ||
    verified.binding.recipe.digest !== verified.runtime.port.recipe
  )
    throw new PlayerRefusal("Could not verify this seating arrangement.");
  const { binding, runtime, prepared, floor } = verified;
  // The current isolated installation guarantees an identity placement.
  // A future placed provider must project the chair in the same world
  // frame as the capsules; never silently draw it at the asset origin.
  if (
    binding.pose.position.some((v) => v !== 0) ||
    binding.pose.rotation.some((v, i) => v !== (i === 3 ? 1 : 0))
  )
    throw new PlayerRefusal("This seating frame is unavailable.");
  const model = projectBuiltAsset(prepared, near, joineryFinishes);
  // Keep the contact readable. Empty floor beyond the actor lanes is
  // context, not a subject, and should not shrink the participants.
  return { journal, head, binding, runtime, model, scope: runtime.travelBounds, floor };
}

/** @returns A single inspection, not a navigable surface or a character controller. */
export async function openSeating(
  source: PlayerSource,
  controls: PlayerControls,
  telemetry: Telemetry,
  signal: AbortSignal,
): Promise<PlayerView> {
  const span = telemetry.start("player.seating.open");
  const parent = telemetry.extract(telemetry.inject(span));
  let ready = false;
  try {
    const verified = await receiveSeat(
      source,
      signal,
      (phase) => telemetry.observe(phase, parent),
      controls.trace,
    );
    const { runtime, journal, floor } = verified;
    const result = await inspect<ReturnType<typeof runtime.sample>>(
      verified,
      source,
      controls,
      signal,
      "seating",
      "Articulated contact bodies · inspection only",
      (view, current) => {
        const motion = seatingMotion(journal, runtime, source, current, signal);
        const project = mountOccupants(view.scene, motion.read().actors);
        const sheet = supportSheet(view.scene, floor);
        // Real participants cast dynamic shadows on the verified support.
        // Reuse a small map until the next authoritative movement tick.
        // Put the key outside the complete actor envelope, not in front of
        // a waiting body. A near plane behind the subject loses its shadow.
        view.key.position.set(3.5, 5.2, 4.6);
        view.key.setDirectionToTarget(sheet.position);
        view.key.shadowMinZ = 0.1;
        view.key.shadowMaxZ = 14;
        const shadow = new ShadowGenerator(512, view.key);
        shadow.bias = 0.001;
        shadow.normalBias = 0.012;
        shadow.usePercentageCloserFiltering = true;
        shadow.filteringQuality = ShadowGenerator.QUALITY_LOW;
        for (const mesh of view.scene.meshes) if (mesh !== sheet) shadow.addShadowCaster(mesh);
        const map = shadow.getShadowMap();
        if (map) map.refreshRate = 0;
        let painted = motion.read();
        return {
          motion,
          project: (sample) => {
            if (sample === painted) return;
            project(sample.actors);
            map?.resetRefreshCounter();
            painted = sample;
          },
          attach: () => {
            map?.resetRefreshCounter();
            return seatControls(controls.canvas, motion);
          },
        };
      },
    );
    span.setAttribute("scenurgy.seating.actors", runtime.actors.length);
    ready = true;
    return result;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ready ? "ok" : "error");
  }
}
