import type { PlayerControls, PlayerSource, PlayerView } from "@scenurgy/player-sdk";
import type { Telemetry } from "@scenurgy/telemetry";
import { GallerySession } from "../../../gallery/session";
import { projectionPort, measureProjection } from "./projection";
import { receiveCosmos } from "./receive";
import type { ReceivedCosmos } from "./receive";

/** @param read - Pinned historical read and lifetime guard.
 * @param result - One complete worker transfer; no per-child partial paints.
 * @param controls - Shared host ports, restored on close.
 * @param source - Diagnostic origin of the launch.
 * @param signal - Abort also retires pending shader compilation.
 * @returns A saveable World view only after a shader-ready frame. */
async function display(
  read: ReceivedCosmos,
  result: Parameters<typeof measureProjection>[1],
  controls: PlayerControls,
  source: PlayerSource["kind"],
  signal: AbortSignal,
): Promise<PlayerView> {
  const { head, system, current, journal } = read;
  const { canvas, status, step } = controls;
  const { createViewer } = await import("../../../gallery/rendering");
  current();
  const { stats, owners } = measureProjection(system, result);
  const scale = system.layout.atlas ? "Atlas: sizes and distances rescaled." : "Linear scale.";
  const count = system.placements.length;
  const ready =
    (count === 1 ? "1 celestial body. " : String(count) + " celestial bodies. ") + scale;
  let closed = false;
  const viewer = createViewer(canvas, (index) => {
    if (closed || signal.aborted || journal.head() !== head) return;
    const body = index === null ? undefined : owners[index];
    status.textContent = body
      ? body.id + " · " + body.builder + " · radius " + String(body.radiusM) + " m. " + scale
      : ready;
  });
  const views = ["top", "front", "perspective"] as const;
  const originalLabel = step.textContent;
  let angle = 0;
  const label = () => {
    step.textContent = "View from " + (views[angle] ?? "perspective");
  };
  const cycle = () => {
    if (closed || signal.aborted || journal.head() !== head) return;
    const view = views[angle] ?? "perspective";
    viewer.camera(view);
    status.dataset.angle = view;
    angle = (angle + 1) % views.length;
    label();
  };
  const dispose = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", dispose);
    step.removeEventListener("click", cycle);
    if (status.dataset.worldId === head.world && status.dataset.timeline === head.timeline) {
      step.textContent = originalLabel;
      delete status.dataset.spaceProjection;
      delete status.dataset.sourceTimeline;
      delete status.dataset.recipe;
      delete status.dataset.bodies;
    }
    viewer.dispose();
  };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    // The shared transport can also return gallery framing and lighting.
    // Do not allocate a presentation sky, probe or practicals in the Player:
    // this scene already owns the complete verified space projection.
    viewer.setOptions({
      context: false,
      light: "studio",
      grid: false,
      isolate: false,
      rotate: false,
      wireframe: false,
      intensity: 1,
    });
    viewer.setModel(result.model, true);
    const painted = await viewer.draw();
    current();
    if (painted !== canvas || canvas.dataset.ready !== "true")
      throw Error("Space frame unavailable");
    label();
    step.hidden = step.disabled = false;
    step.addEventListener("click", cycle);
    // Publish only after a real paint. Render streams are not World evidence.
    // Continue regenerates them from the re-verified recipe and installation.
    Object.assign(status.dataset, {
      view: "cosmos",
      worldId: head.world,
      timeline: head.timeline,
      sourceTimeline: system.provenance.timeline,
      worldRevision: String(head.revision),
      worldSource: source,
      worldSeed: head.seed,
      witness: system.witness,
      recipe: system.recipeDigest,
      triangles: String(stats.triangles),
      bodies: String(system.placements.length),
      visualReady: "true",
      collisionReady: "false",
      walkMode: "unavailable",
      spaceProjection: system.layout.atlas ? "atlas" : "physical",
      angle: "perspective",
    });
    status.textContent = ready;
    return { journal, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

/** @param source - Reviewed World.Generate or verified continuation.
 * @param controls - Current player viewport and diagnostics.
 * @param telemetry - Host instrumentation, never a source of geometry.
 * @param signal - Retires all resources belonging to this attempt.
 * @returns An ordinary saveable journal with a static, terrain-free view. */
export async function openCosmos(
  source: PlayerSource,
  controls: PlayerControls,
  telemetry: Telemetry,
  signal: AbortSignal,
): Promise<PlayerView> {
  const span = telemetry.start("player.cosmos.open");
  const parent = telemetry.extract(telemetry.inject(span));
  let shown = false;
  try {
    signal.throwIfAborted();
    const worker = new GallerySession();
    const port = projectionPort(worker);
    // No build queue survives first paint. Candidate preparation and cold
    // reconstruction are sequential and share the same Gallery transport.
    const { read, result } = await (async () => {
      try {
        const read = await receiveCosmos(
          source,
          signal,
          (phase) => telemetry.observe(phase, parent),
          port.prepare,
          controls.trace,
        );
        const result = await port.compose(read.system, signal);
        read.current();
        return { read, result };
      } finally {
        worker.dispose();
      }
    })();
    const view = await display(read, result, controls, source.kind, signal);
    shown = true;
    span.setAttribute("scenurgy.cosmos.bodies", read.system.placements.length);
    return view;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : shown ? "ok" : "error");
  }
}
