import { projectBuiltAsset } from "@scenurgy/asset-sdk/gallery-provider";
import { receiveInspection, inspect } from "../inspection";
import { PlayerRefusal } from "@scenurgy/player-sdk";
import type { PlayerControls, PlayerSource, PlayerView } from "@scenurgy/player-sdk";
import type { OperationObservation, Telemetry } from "@scenurgy/telemetry";
import { mountInteractionPanel } from "../../interaction-panel";
import { worldMechanismMotion } from "../../mechanism-motion";
import type { FixtureRecipient, FixturePresentation } from "./editor";

/** @returns Verified rigid binding plus its own motion authority. */
export async function receiveFixture(
  kit: FixtureRecipient,
  source: PlayerSource,
  signal: AbortSignal,
  observe: (phase: string) => OperationObservation,
  trace?: PlayerControls["trace"],
) {
  signal.throwIfAborted();
  const install = await kit.installation();
  const journal = await receiveInspection(
    install.metadata.lock,
    () => kit.capability(),
    source,
    signal,
    observe,
    trace,
  );
  const { head, view } = journal.snapshot();
  const asset = await kit.restore(journal, signal);
  signal.throwIfAborted();
  if (!asset || journal.head() !== head || journal.read() !== view)
    throw new PlayerRefusal("Could not verify this saved object edition.");
  const { owner, prepared, built, palette } = asset;
  const binding = view.asset(owner);
  if (!binding || binding.recipe.digest !== prepared.digest)
    throw new PlayerRefusal("The verified object is no longer available.");
  const model = { ...projectBuiltAsset(prepared, built, palette), mechanisms: prepared.mechanisms };
  const motion = worldMechanismMotion(
    journal,
    owner,
    prepared.digest,
    prepared.digest,
    prepared.mechanisms,
    source.kind === "restored" ? source.simulation : undefined,
  );
  return { journal, head, binding, model, motion, provider: install.interaction };
}

/** Isolated object inspection grants only the reviewed controls, never an
 * independent walk lease or the ability to infer a room from the picture. */
export async function openFixture(
  kit: FixtureRecipient,
  source: PlayerSource,
  controls: PlayerControls,
  telemetry: Telemetry,
  signal: AbortSignal,
  presentation: FixturePresentation,
): Promise<PlayerView> {
  const span = telemetry.start("player." + presentation.view + ".open");
  const parent = telemetry.extract(telemetry.inject(span));
  let ready = false;
  try {
    const { journal, head, binding, model, motion, provider } = await receiveFixture(
      kit,
      source,
      signal,
      (phase) => telemetry.observe(phase, parent),
      controls.trace,
    );
    const { owner, recipe } = binding;
    const { canvas } = controls;
    const count = model.mechanisms.controls.length;
    const result = await inspect(
      { journal, head, binding, model },
      source,
      controls,
      signal,
      presentation.view,
      String(count) + " independent controls · inspection only",
      (view, current) => {
        view.project(motion.poses());
        return {
          motion,
          project: view.project,
          attach: () =>
            mountInteractionPanel(
              canvas,
              journal,
              owner,
              recipe.digest,
              model.mechanisms,
              provider,
              motion,
              source.kind === "fresh" || source.checkpointWritable === true,
              current,
              () => true,
              signal,
              presentation.section,
              presentation.scale,
            ),
        };
      },
    );
    span.setAttribute("scenurgy." + presentation.view + ".controls", count);
    ready = true;
    return result;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ready ? "ok" : "error");
  }
}
