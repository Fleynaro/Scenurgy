import type { Vec2, Vec3 } from "@scenurgy/contracts";
import type { SitePlan } from "../../site/model";
import { sitePedestrian } from "../../site/model";
import { roadSurface, type RoadSectionProfile } from "../../site/road-profile";
import { cell } from "../../site/lattice";
import { ensure } from "../site/survey";
import { panels } from "./panels";

interface Stamp {
  readonly frame: string;
  readonly epoch: number;
  readonly tick: number;
}
interface Support extends Stamp {
  readonly centre: Vec3;
  readonly support: string;
}

/** Live isolated host capabilities. No success flag, branch decision or worker
 * certificate is a substitute for the actual positions returned by the owner. */
export interface PassagePhysics {
  /** Cooperative handoff; stamps are checked again on every subsequent query. */
  readonly pause: () => Promise<void>;
  readonly cast: (
    a: Vec3,
    b: Vec3,
  ) =>
    | {
        readonly stamp: Stamp;
        readonly owner: string;
        readonly position: Vec3;
        readonly normal: Vec3;
      }
    | undefined;
  readonly reset: (centre: Vec3) => Support | undefined;
  readonly move: (axes: Vec2) => Support | undefined;
}

/** @param plan - Checked recipe. @param route - Non-repeating dry-to-dry course.
 * @param physics - Current isolated inspection frame. @param signal - Owner lifetime.
 * @param profile - The same stock profile whose indexed faces were checked.
 * @returns Actual one-way tick and cooked face counts. These are telemetry, not a grant. */
export async function measurePassage(
  plan: SitePlan,
  route: readonly number[],
  physics: PassagePhysics,
  signal: AbortSignal,
  profile: RoadSectionProfile | undefined,
) {
  const owner = "survey:land";
  const current = (s: Stamp, n: number) =>
    s.frame === "site:inspection" && s.epoch === 1 && s.tick === n;
  const targets: Vec3[] = [];
  let faces = 0;
  // Exact indexed support is checked separately. These queries check native
  // cooking, transform, epoch and owner for every mandatory upward face. The
  // 3 cm segments cannot be satisfied by the ordinary 45 mm lower path bed.
  panels(plan, route, profile, (p) => {
    const first = p.corners[0];
    ensure(first);
    for (let j = 2; j < p.corners.length; j++) {
      signal.throwIfAborted();
      const b = p.corners[j - 1],
        c = p.corners[j];
      ensure(b && c);
      const mean = (i: 0 | 1 | 2) =>
        (Math.fround(first[i]) + Math.fround(b[i]) + Math.fround(c[i])) / 3;
      targets.push([mean(0), mean(1), mean(2)]);
    }
  });
  // Each arm has eight triangles and each hub at most six. The caller has
  // already capped the full path to 2,048 fixed 105 mm controller ticks.
  const probe = ([x, y, z]: Vec3, tick: number) => {
    signal.throwIfAborted();
    const hit = physics.cast([x, y + 0.03, z], [x, y - 0.03, z]);
    // Same 4 mm physical quantization envelope as signed contact probes.
    // It never changes the exact binary32 display or index comparison.
    ensure(
      hit &&
        current(hit.stamp, tick) &&
        hit.owner === owner &&
        hit.normal[1] >= 0.85 &&
        Math.hypot(hit.position[0] - x, hit.position[1] - y, hit.position[2] - z) <= 0.004,
      "RejectedAssignment",
    );
  };
  for (const target of targets) {
    if (faces && faces % 64 === 0) await physics.pause();
    probe(target, 0);
    faces++;
  }
  // A chain of supports is not proof of clearance. Spawn once, then require
  // actual incremental strides and a fresh support owner on every input tick.
  const pitch = plan.cellSize;
  const metres = (i: number) => (i + 0.5 - plan.size / 2) * pitch;
  let steps = 0;
  let pose: Support | undefined;
  for (const id of route) {
    const [column, row] = cell(id, plan.size);
    const x = metres(column),
      z = metres(row),
      t = plan.tiles[id];
    ensure(t);
    if (!pose) pose = physics.reset([x, t.y + 1.15, z]);
    else {
      const dx = x - pose.centre[0],
        dz = z - pose.centre[2];
      const n = Math.ceil(Math.hypot(dx, dz) / sitePedestrian.stepMetres);
      const travel = n * sitePedestrian.stepMetres;
      const a = pose.centre;
      ensure(steps + n <= 2048, "BudgetExceeded");
      for (let k = 1; k <= n; k++) {
        if (steps && steps % 24 === 0) await physics.pause();
        signal.throwIfAborted();
        pose = physics.move([dx / travel, dz / travel]);
        ensure(
          pose &&
            current(pose, ++steps) &&
            pose.support === owner &&
            Number.isFinite(pose.centre[1]) &&
            Math.hypot(
              pose.centre[0] - a[0] - (dx * k) / n,
              pose.centre[2] - a[2] - (dz * k) / n,
            ) <= 1e-5,
          "RejectedAssignment",
        );
      }
    }
    const y = roadSurface(t.y, t.bridge) + sitePedestrian.height / 2 + sitePedestrian.skinMetres;
    ensure(
      pose &&
        current(pose, steps) &&
        pose.support === owner &&
        Math.hypot(pose.centre[0] - x, pose.centre[2] - z) <= 1e-5 &&
        Math.abs(pose.centre[1] - y) <= 0.004,
      "RejectedAssignment",
    );
  }
  // Re-read one terminal face after all asynchronous buffer checks. A
  // retired, moved or replaced native scene cannot complete the operation.
  const last = targets.at(-1);
  ensure(last);
  return {
    faces,
    steps,
    confirm: () => {
      probe(last, steps);
    },
  };
}
