import type { PlayerControls, PlayerSource, PlayerView } from "@scenurgy/player-sdk";
import type { Telemetry } from "@scenurgy/telemetry";
import { station } from "@scenurgy/levels-pack";
import type { LevelPlan } from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { GallerySession } from "../../../gallery/session";
import { projectionPort } from "./projection";
import { receiveLevels } from "./receive";
import type { ReceivedLevels } from "./receive";

interface Frame {
  readonly id: string;
  readonly eye: Vec3;
  readonly target: Vec3;
}
/** @param plan - Fitted graph, not a camera list embedded in a preset.
 * @returns First an inhabited-height hub view, then a view down each
 * passage and into the remaining rooms. A closed gate can be inspected
 * from the far side; this is survey flight, not a pathfinding claim. */
function frames(plan: LevelPlan) {
  const rooms: Frame[] = plan.rooms.map((c) => {
    // Aim between the closest two adjacent portal normals, even across
    // the signed angle wrap. For opposite ports prefer a direct view.
    const angles = c.ports.map((p) => p.yaw).sort((a, b) => a - b);
    let yaw = angles[0] ?? 0,
      minimum = Math.PI * 0.72;
    for (const [i, a] of angles.entries()) {
      const b = angles[(i + 1) % angles.length];
      if (b === undefined || a === b) continue;
      const gap = (b - a + 8 * Math.PI) % (2 * Math.PI);
      if (gap < minimum) {
        minimum = gap;
        yaw = a + gap * 0.5;
      }
    }
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw),
      [x, y, z] = c.at;
    // Ray against convex edge half-planes. Fit the eye even in a clipped
    // oblique corner; the centre is guaranteed to lie inside all edges.
    let distance = 0.34 * Math.min(c.width, c.depth);
    for (const [i, [ax, az]] of c.outline.entries()) {
      const q = c.outline[(i + 1) % c.outline.length];
      if (!q) continue;
      const dx = q[0] - ax,
        dz = q[1] - az,
        divisor = dx * sin - dz * cos;
      if (divisor > 1e-7)
        distance = Math.min(distance, (0.72 * (dx * (z - az) - dz * (x - ax))) / divisor);
    }
    return {
      id: "cell." + c.id,
      eye: [x - cos * distance, y + 1.64, z - sin * distance],
      target: [x + cos * 2, y + 1.77, z + sin * 2],
    };
  });
  const links: Frame[] = plan.links.map((run) => {
    const a = station(run, 0.065),
      b = station(run, Math.min(0.62, 0.065 + 8 / run.length));
    const raised = (p: Vec3, h: number): Vec3 => [p[0], p[1] + h, p[2]];
    return { id: "link." + run.id, eye: raised(a.at, 1.5), target: raised(b.at, 1.62) };
  });
  return [...rooms.slice(0, 1), ...links, ...rooms.slice(1)];
}

/** @param read - Exact restored recipe plus its surveyed buffers.
 * @param controls - Player-owned lifecycle ports. @param source - Fresh
 * or Continue. @param signal - Current launch. @returns A saveable
 * projection only after a real shader-ready draw. */
async function display(
  read: ReceivedLevels,
  controls: PlayerControls,
  source: PlayerSource,
  edition: "static" | "interactive",
  telemetry: Telemetry,
  signal: AbortSignal,
): Promise<PlayerView> {
  const { head, journal, current, system } = read;
  const { canvas, status, step } = controls;
  const { createLevelView } = await import("./view");
  current();
  const camera = frames(system.plan),
    prior = step.textContent;
  const view = createLevelView(canvas, system.model);
  let index = 0,
    closed = false;
  const move = () => {
    const next = camera[index];
    if (
      !next ||
      closed ||
      signal.aborted ||
      (edition === "static"
        ? journal.head() !== head
        : journal.read().asset(system.owner)?.recipe.digest !== system.recipeDigest)
    )
      return;
    view.set(next.eye, next.target);
    status.dataset.angle = next.id;
    status.textContent =
      String(system.plan.rooms.length) +
      " rooms · " +
      String(system.plan.links.length) +
      " passages · " +
      next.id;
    index = (index + 1) % camera.length;
  };
  let interrupt: (() => void) | undefined;
  let runtime: Awaited<ReturnType<typeof import("./live-view").mountLiveLevel>> | undefined;
  const dispose = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", dispose);
    interrupt?.();
    step.removeEventListener("click", move);
    runtime?.dispose();
    if (status.dataset.worldId === head.world && status.dataset.timeline === head.timeline) {
      step.textContent = prior;
      delete status.dataset.recipe;
      delete status.dataset.sourceTimeline;
      delete status.dataset.rooms;
      delete status.dataset.passages;
      delete status.dataset.contactFaces;
      delete canvas.dataset.ready;
    }
    view.dispose();
  };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    move();
    view.scene.render();
    const cancelled = new Promise<never>((_, reject) => {
      interrupt = () => {
        reject(new DOMException("Retired level", "AbortError"));
      };
    });
    await Promise.race([view.scene.whenReadyAsync(), cancelled]);
    interrupt = undefined;
    current();
    view.scene.render();
    view.engine.runRenderLoop(() => {
      if (!closed) view.scene.render();
    });
    canvas.dataset.ready = "true";
    step.textContent = "Next viewpoint";
    step.disabled = step.hidden = camera.length < 2;
    step.addEventListener("click", move);
    Object.assign(status.dataset, {
      view: "levels",
      worldId: head.world,
      timeline: head.timeline,
      sourceTimeline: system.provenance.timeline,
      worldRevision: String(head.revision),
      worldSource: source.kind,
      worldSeed: head.seed,
      witness: system.witness,
      recipe: system.recipeDigest,
      triangles: String(system.measurements.reduce((n, m) => n + m.triangles, 0)),
      rooms: String(system.plan.rooms.length),
      passages: String(system.plan.links.length),
      contactFaces: String(system.measurements.reduce((n, m) => n + m.contactFaces, 0)),
      visualReady: "true",
      collisionReady: "false",
      walkMode: "unavailable",
    });
    if (edition === "interactive") {
      const { mountLiveLevel } = await import("./live-view");
      runtime = await mountLiveLevel(read, view, controls, source, signal, (phase) =>
        telemetry.observe(phase),
      );
      if (runtime.walking) step.removeEventListener("click", move);
      else {
        step.textContent = "Next viewpoint";
        step.hidden = step.disabled = camera.length < 2;
      }
    }
    return {
      journal,
      dispose,
      ...(runtime && { viewpoint: runtime.viewpoint, simulation: runtime.simulation }),
    };
  } catch (e) {
    dispose();
    throw e;
  }
}

/** @param source - Host-approved command or immutable historical prefix.
 * @param controls - Shared viewport. @param telemetry - Existing trace.
 * @param signal - Host lifetime. @returns Verified interior. Release the
 * only worker on success, cancellation and all negative paths. */
export async function openLevels(
  source: PlayerSource,
  controls: PlayerControls,
  telemetry: Telemetry,
  signal: AbortSignal,
  edition: "static" | "interactive" = "static",
): Promise<PlayerView> {
  const span = telemetry.start("player.levels.open"),
    parent = telemetry.extract(telemetry.inject(span));
  let shown = false;
  try {
    signal.throwIfAborted();
    const worker = new GallerySession();
    let read: ReceivedLevels;
    try {
      read = await receiveLevels(
        source,
        signal,
        (phase) => telemetry.observe(phase, parent),
        projectionPort(worker),
        controls.trace,
        edition,
      );
    } finally {
      worker.dispose();
    }
    const displayed = await display(read, controls, source, edition, telemetry, signal);
    shown = true;
    span.setAttribute("scenurgy.levels.modules", read.system.measurements.length);
    return displayed;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : shown ? "ok" : "error");
  }
}
