import { projectBuiltAsset } from "@scenurgy/asset-sdk/gallery-provider";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { playerGenesis, PlayerRefusal } from "@scenurgy/player-sdk";
import type { PlayerControls, PlayerSource, PlayerView } from "@scenurgy/player-sdk";
import type { OperationObservation, Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { createMechanismStudio } from "../../../rendering/mechanism-studio";
import { mountInteractionPanel } from "../../interaction-panel";
import { mountInspectionClock, worldMechanismMotion } from "../../mechanism-motion";
import type { FixtureRecipient, FixturePresentation } from "./editor";

/** Re-admit exact reviewed World bytes at the fresh root. A recovered fork has
 * no draft, therefore no path back to generation. Both paths verify the actual
 * provider installation, birth receipt and event lineage before drawing. */
export async function receiveFixture(
  kit: FixtureRecipient,
  source: PlayerSource,
  signal: AbortSignal,
  observe: (phase: string) => OperationObservation,
  trace?: PlayerControls["trace"],
) {
  signal.throwIfAborted();
  const install = await kit.installation();
  let journal: WorldJournal;
  if (source.kind === "restored") {
    if (source.viewpoint) throw new PlayerRefusal("This object has no walking surface.");
    journal = source.journal;
  } else {
    const { request } = source;
    const registry = new InstalledLayoutRegistry([await kit.capability()], {
      observe,
      ...(trace && { trace }),
    });
    signal.throwIfAborted();
    journal = new WorldJournal(playerGenesis(request, install.metadata.lock), {
      instrumentation: { start: observe },
    });
    const result = await registry.handle(journal, request.command, signal, {
      ...journal.snapshot(),
      hash: request.hash,
    });
    if (result.kind !== "Committed")
      throw new PlayerRefusal("Object not committed. Check its dimensions and travel.");
  }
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
    signal.throwIfAborted();
    const { canvas, status } = controls;
    const { owner, recipe } = binding;
    const view = createMechanismStudio(canvas, model);
    let closed = false;
    const current = () =>
      !closed &&
      !signal.aborted &&
      !view.scene.isDisposed &&
      journal.read().entity(owner)?.status === "live" &&
      journal.read().asset(owner) === binding;
    let panel: ReturnType<typeof mountInteractionPanel> | undefined;
    let release: (() => void) | undefined;
    let interrupt: (() => void) | undefined;
    function dispose() {
      if (closed) return;
      closed = true;
      signal.removeEventListener("abort", dispose);
      interrupt?.();
      release?.();
      panel?.dispose();
      if (status.dataset.worldId === head.world && status.dataset.timeline === head.timeline) {
        delete status.dataset.simulationTick;
        delete status.dataset.resumedSimulationTick;
        delete status.dataset.recipe;
        delete canvas.dataset.ready;
      }
      view.dispose();
    }
    signal.addEventListener("abort", dispose, { once: true });
    try {
      // Render the bookmarked pose first, not the provider's initial pose
      // for one frame. Do not grant commands while shaders are still loading.
      view.project(motion.poses());
      view.scene.render();
      const retired = new Promise<never>((_, reject) => {
        interrupt = () => {
          reject(new DOMException("Retired inspection", "AbortError"));
        };
      });
      await Promise.race([view.scene.whenReadyAsync(), retired]);
      interrupt = undefined;
      if (!current() || journal.head() !== head)
        throw new PlayerRefusal("The World changed during display.");
      view.scene.render();
      panel = mountInteractionPanel(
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
      );
      const refresh = () => {
        panel?.update();
        status.dataset.worldRevision = String(journal.head().revision);
        status.dataset.simulationTick = String(motion.tick());
      };
      release = mountInspectionClock(view.scene, motion, current, view.project, refresh);
      view.engine.runRenderLoop(() => {
        if (current()) view.scene.render();
      });
      const count = model.mechanisms.controls.length;
      Object.assign(status.dataset, {
        view: presentation.view,
        worldId: head.world,
        timeline: head.timeline,
        worldSource: source.kind,
        worldSeed: head.seed,
        witness: recipe.digest,
        recipe: recipe.digest,
        triangles: String(model.meshes.reduce((total, m) => total + m.indices.length / 3, 0)),
        visualReady: "true",
        collisionReady: "false",
        walkMode: "unavailable",
      });
      refresh();
      if (source.kind === "restored") status.dataset.resumedSimulationTick = String(motion.tick());
      status.textContent = String(count) + " independent controls · inspection only";
      canvas.dataset.ready = "true";
      span.setAttribute("scenurgy." + presentation.view + ".controls", count);
      ready = true;
      return { journal, simulation: () => (current() ? motion.snapshot() : undefined), dispose };
    } catch (error) {
      dispose();
      throw error;
    }
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ready ? "ok" : "error");
  }
}
