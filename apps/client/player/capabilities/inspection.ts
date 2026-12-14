import type { AssetBounds, GalleryModel } from "@scenurgy/asset-sdk";
import type { PlayerView, SimulationBookmark } from "@scenurgy/player-sdk";
import type { AssetBinding, WorldHead } from "@scenurgy/world";
import { createMechanismStudio } from "../../rendering/mechanism-studio";
import { mountInspectionClock } from "../mechanism-motion";
import { InstalledLayoutRegistry, type InstalledLayoutCapability } from "@scenurgy/generation";
import {
  playerGenesis,
  PlayerRefusal,
  type PlayerControls,
  type PlayerSource,
} from "@scenurgy/player-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";

/** Re-admit exact reviewed World bytes at the fresh root. A recovered fork has
 * no draft, therefore no path back to generation. Both paths verify the actual
 * provider installation, birth receipt and event lineage before drawing. */
export async function receiveInspection(
  catalog: string,
  capability: () => Promise<InstalledLayoutCapability>,
  source: PlayerSource,
  signal: AbortSignal,
  observe: (phase: string) => OperationObservation,
  trace?: PlayerControls["trace"],
) {
  signal.throwIfAborted();
  let journal: WorldJournal;
  if (source.kind === "restored") {
    if (source.viewpoint) throw new PlayerRefusal("This object has no walking surface.");
    journal = source.journal;
  } else {
    const { request } = source;
    const registry = new InstalledLayoutRegistry([await capability()], {
      observe,
      ...(trace && { trace }),
    });
    signal.throwIfAborted();
    journal = new WorldJournal(playerGenesis(request, catalog), {
      instrumentation: { start: observe },
    });
    const result = await registry.handle(journal, request.command, signal, {
      ...journal.snapshot(),
      hash: request.hash,
    });
    if (result.kind !== "Committed")
      throw new PlayerRefusal("Object not committed. Check its dimensions and travel.");
  }
  return journal;
}

interface InspectionPanel {
  update(): void;
  dispose(): void;
}
interface InspectionSource {
  readonly journal: WorldJournal;
  readonly head: WorldHead;
  readonly binding: AssetBinding;
  readonly model: GalleryModel;
  readonly scope?: AssetBounds;
}

/** One bounded viewport for both a rigid joint and measured body contact.
 * @param accepted - Verified provider, geometry and current head.
 * @param source - New world or cold replay. @param controls - Owned canvas.
 * @param signal - Cancels both shader startup and live input.
 * @param name - Local display identifier. @param message - Honest scope.
 * @param present - Paint the recovered frame first. Attach action grants
 * only after shader readiness. The shared clock never writes on its own. */
export async function inspect<Frame>(
  accepted: InspectionSource,
  source: PlayerSource,
  controls: PlayerControls,
  signal: AbortSignal,
  name: string,
  message: string,
  present: (
    view: ReturnType<typeof createMechanismStudio>,
    current: () => boolean,
  ) => {
    readonly motion: { advance(): Frame; tick(): number; snapshot(): SimulationBookmark };
    readonly project: (frame: Frame) => void;
    readonly attach: () => InspectionPanel;
  },
): Promise<PlayerView> {
  const { journal, head, binding, model } = accepted;
  signal.throwIfAborted();
  const { canvas, status } = controls;
  const { owner, recipe } = binding;
  const view = createMechanismStudio(canvas, model, accepted.scope);
  let closed = false;
  const current = () =>
    !closed &&
    !signal.aborted &&
    !view.scene.isDisposed &&
    journal.read().entity(owner)?.status === "live" &&
    journal.read().asset(owner) === binding;
  let panel: InspectionPanel | undefined;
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
    const { motion, project, attach } = present(view, current);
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
    panel = attach();
    const refresh = () => {
      panel?.update();
      const revision = String(journal.head().revision),
        tick = String(motion.tick());
      if (status.dataset.worldRevision !== revision) status.dataset.worldRevision = revision;
      if (status.dataset.simulationTick !== tick) status.dataset.simulationTick = tick;
    };
    release = mountInspectionClock(view.scene, motion, current, project, refresh);
    view.engine.runRenderLoop(() => {
      if (current()) view.scene.render();
    });
    Object.assign(status.dataset, {
      view: name,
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
    status.textContent = message;
    canvas.dataset.ready = "true";

    return { journal, simulation: () => (current() ? motion.snapshot() : undefined), dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
