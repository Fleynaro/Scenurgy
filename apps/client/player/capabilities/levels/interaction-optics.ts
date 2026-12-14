import { levelsScope, restoreLevelsOpticalMembers } from "@scenurgy/levels-pack/world";
import type { LevelPlan } from "@scenurgy/levels-pack";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import { applyPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { prepareMechanismOptics } from "../../../perception/mechanism-rays";
import type { OpticalRayResult, OpticalStamp } from "../../../perception/static-rays";
import type { ReceivedLevels } from "./receive";
import type { LevelMotion } from "./runtime";
import type { createLevelView } from "./view";

interface Eye {
  readonly origin: Vec3;
  readonly forward: Vec3;
}

interface Probe {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly cell: AssetBounds;
}

const maxRange = 14;
const maxMembers = 16;
const maxTriangles = 50_000;
const insufficient = { kind: "Unknown", reason: "CoverageGap" } as const;

/** A real camera-to-target segment. Rebuild neither the camera nor the target
 * for a read. A socket outside the forward view or range is not observable.
 * Levels frames currently use their checked static identity assembly pose. */
export function levelApertureProbe(
  eye: Eye,
  aperture: LevelPlan["links"][number]["a"],
): Probe | undefined {
  const {
    at: [x, y, z],
    yaw,
    width,
    height,
  } = aperture;
  // NaN bypasses both ordered comparisons. Never issue a coverage cell
  // from an uninitialized camera or amplify the cone with a non-unit vector.
  const directionLength = Math.hypot(...eye.forward);
  if (
    ![...eye.origin, directionLength, x, y, z, width, height, yaw].every(Number.isFinite) ||
    directionLength < 1e-8 ||
    width <= 0 ||
    height <= 0
  )
    return;
  const nx = Math.cos(yaw),
    nz = Math.sin(yaw);
  const side = (eye.origin[0] - x) * nx + (eye.origin[2] - z) * nz;
  if (Math.abs(side) < 0.18) return;
  // Probe slightly off the panel seam, beyond the gate thickness and inside
  // the profile. Outer shutter tracks and jambs remain real optical surfaces.
  const offset = width * 0.13,
    depth = side > 0 ? -0.19 : 0.19;
  const to: Vec3 = [x + depth * nx - offset * nz, y + height * 0.43, z + depth * nz + offset * nx];
  const from = eye.origin;
  const delta: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const d = Math.hypot(...delta);
  if (
    d < 0.01 ||
    d > maxRange ||
    delta.reduce((sum, v, i) => sum + v * (eye.forward[i] ?? 0), 0) / (d * directionLength) < 0.5
  )
    return;
  // With every verified assembly member admitted, the bounded reference
  // backend can certify this segment cell. The editable World domain is not
  // an optical proof; never grant a partially projected level this box.
  // Choose the grant cell slightly wider than the ray: exact endpoint
  // slabs can otherwise round inward in the tracer's normalized coordinates.
  const margin = 0.001;
  const cell: AssetBounds = {
    min: [
      Math.min(from[0], to[0]) - margin,
      Math.min(from[1], to[1]) - margin,
      Math.min(from[2], to[2]) - margin,
    ],
    max: [
      Math.max(from[0], to[0]) + margin,
      Math.max(from[1], to[1]) + margin,
      Math.max(from[2], to[2]) + margin,
    ],
  };
  if (
    [0, 1, 2].some(
      (axis) =>
        (cell.min[axis] ?? -Infinity) < (levelsScope.min[axis] ?? Infinity) ||
        (cell.max[axis] ?? Infinity) > (levelsScope.max[axis] ?? -Infinity),
    )
  )
    return;
  return { from, to, cell };
}

function label(result: OpticalRayResult) {
  if (result.kind === "Blocked") return "Blocked";
  if (result.kind === "Clear")
    return result.transmission < 1 ? "Visible through a surface" : "Clear";
  if (result.reason === "CoverageGap") return "Unknown: aperture outside the covered view";
  return "Unknown: no current optical evidence";
}

/** On-demand mounted observer for the interactive Levels recipient only.
 * It does not recognize, label or identify hidden entities. Geometry is captured
 * lazily once per retained binding; only bounded mover triangles update per
 * deliberate probe, never on render or walking ticks. */
export function mountLevelOptics(
  read: ReceivedLevels,
  view: ReturnType<typeof createLevelView>,
  canvas: HTMLCanvasElement,
  motion: LevelMotion,
  live: () => boolean,
  signal: AbortSignal,
) {
  const { journal, system } = read;
  const { owner, witness, recipeDigest, frame } = system;
  const members = system.measurements.map(({ id }) => id);
  const triangles = system.measurements.reduce((n, measured) => n + measured.triangles, 0);
  const available = members.length <= maxMembers && triangles <= maxTriangles;
  const gates = new Map(
    system.plan.links.filter(({ door }) => door !== "none").map((link) => [link.id, link]),
  );
  if (!gates.size) return () => {};

  const panel = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = "Aperture visibility";
  const caption = document.createElement("label");
  caption.append("Aperture ");
  const select = document.createElement("select");
  for (const id of gates.keys()) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = id;
    select.append(option);
  }
  caption.append(select);
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Probe visibility";
  const aim = document.createElement("button");
  aim.type = "button";
  aim.textContent = "Look at aperture";
  const output = document.createElement("output");
  output.setAttribute("aria-label", "Aperture visibility result");
  output.setAttribute("aria-live", "polite");
  output.value = available ? "Aim toward an aperture to probe." : label(insufficient);
  const sample = document.createElement("small");
  sample.className = "aperture-visibility-sample";
  // A clear ray is an observation, not a live guarantee after the door,
  // player's eye, or revision changes. Keep the sampled tick visible
  // without rerendering the DOM every simulation frame.
  panel.append(legend, caption, aim, button, output, sample);
  canvas.before(panel);

  let cached: Awaited<ReturnType<typeof load>> | undefined;
  let closed = false;
  const capture = new AbortController();
  const invalidate = () => {
    capture.abort();
  };
  signal.addEventListener("abort", invalidate, { once: true });
  let serial = 0;
  const current = () => !closed && !capture.signal.aborted && live();
  function stamp(epoch: number): OpticalStamp | undefined {
    if (!current()) return;
    const { world, timeline, revision } = journal.head();
    return {
      world,
      timeline,
      frame,
      worldRevision: revision,
      tick: motion.tick(),
      snapshotEpoch: epoch,
    };
  }
  async function load() {
    if (!available) return undefined;
    const verified = await restoreLevelsOpticalMembers(journal, members, capture.signal);
    if (
      !verified ||
      verified.instances.length !== members.length ||
      verified.recipeDigest !== recipeDigest ||
      verified.witness !== witness ||
      verified.frame !== frame
    )
      return undefined;
    return {
      optics: prepareMechanismOptics(verified.instances),
      moves: verified.instances.flatMap(({ id, mechanisms }) => {
        const parts = new Set(
          mechanisms?.controls.flatMap((entry) => entry.outputs.map((part) => part.part)),
        );
        return parts.size ? [{ id, parts }] : [];
      }),
    };
  }
  const activeRay = (target: LevelPlan["links"][number]) => {
    const camera = view.scene.activeCamera;
    const binding = journal.read().asset(owner);
    if (!camera || !binding) return;
    const { origin: o, direction: f } = camera.getForwardRay();
    const p = binding.pose;
    const at = applyPose(target.a.at, p);
    // The current signed v2 Levels edition has an identity frame rotation.
    // Externally placed instances need an explicit socket orientation transform.
    if (p.rotation.some((v, i) => v !== (i === 3 ? 1 : 0))) return;
    return levelApertureProbe(
      {
        origin: [o.x, o.y, o.z],
        forward: [f.x, f.y, f.z],
      },
      { ...target.a, at },
    );
  };
  function show(result: OpticalRayResult, epoch?: OpticalStamp) {
    output.value = label(result);
    output.dataset.result = result.kind;
    sample.textContent = epoch
      ? `Snapshot: revision ${String(epoch.worldRevision)}, tick ${String(epoch.tick)}. Probe again after moving or changing a door.`
      : "";
    if (epoch) {
      output.dataset.worldRevision = String(epoch.worldRevision);
      output.dataset.tick = String(epoch.tick);
    } else {
      delete output.dataset.worldRevision;
      delete output.dataset.tick;
    }
  }
  async function request() {
    const target = gates.get(select.value);
    if (!target || !current()) return;
    if (!activeRay(target)) {
      show(insufficient);
      return;
    }
    const chosen = ++serial;
    button.disabled = aim.disabled = true;
    select.disabled = true;
    output.value = "Checking visibility…";
    sample.textContent = "";
    delete output.dataset.result;
    delete output.dataset.worldRevision;
    delete output.dataset.tick;
    try {
      cached ??= await load();
      if (!current() || chosen !== serial) return;
      const probe = activeRay(target);
      const sampled = stamp(chosen);
      if (!cached || !probe || !sampled) {
        show(insufficient);
        return;
      }
      // Sample the acknowledged clock and poses within this single synchronous
      // turn, after async geometry readback and after checking the live mount.
      const poses = new Map(motion.poses().map((pose) => [pose.part, pose]));
      const instances = cached.moves.map(({ id, parts }) => ({
        id,
        poses: [...parts].flatMap((part) => {
          const pose = poses.get(part);
          return pose ? [pose] : [];
        }),
      }));
      const optics = cached.optics.capture(
        { stamp: sampled, instances },
        [probe.cell],
        () => stamp(serial),
        { maxDistance: maxRange, maxVisits: 22_000, maxHits: 128 },
      );
      show(optics({ expected: sampled, from: probe.from, to: probe.to }), sampled);
    } catch {
      if (current() && chosen === serial) show({ kind: "Unknown", reason: "UnsupportedOptics" });
    } finally {
      if (current()) button.disabled = aim.disabled = select.disabled = false;
    }
  }
  const click = () => void request();
  const selectTarget = () => {
    ++serial;
    output.value = "Aim toward an aperture to probe.";
    sample.textContent = "";
    delete output.dataset.result;
    delete output.dataset.worldRevision;
    delete output.dataset.tick;
  };
  const aimHere = () => {
    const selected = gates.get(select.value);
    const binding = journal.read().asset(owner);
    if (!current() || !selected || !binding) return;
    selectTarget();
    if (view.scene.activeCamera !== view.camera) {
      output.value = "Aim manually while walking, or switch to inspection.";
      return;
    }
    // Only change the existing inspection eye's direction. A wall or an
    // out-of-range target still blocks/refuses the actual ray from this eye.
    const { x, y, z } = view.camera.position;
    const {
      at: [a, b, c],
      height,
    } = selected.a;
    view.set([x, y, z], applyPose([a, b + 0.43 * height, c], binding.pose));
  };
  aim.addEventListener("click", aimHere);
  select.addEventListener("change", selectTarget);
  button.addEventListener("click", click);
  return () => {
    closed = true;
    capture.abort();
    signal.removeEventListener("abort", invalidate);
    button.removeEventListener("click", click);
    aim.removeEventListener("click", aimHere);
    select.removeEventListener("change", selectTarget);
    panel.remove();
  };
}
