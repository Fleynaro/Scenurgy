import type { Control, Target } from "./input";
import type { References } from "./references";
import type { Goal } from "./solver";
import type { Joint } from "./skeleton";

/** Gaze and reach both consume spatial targets and can become drivers for
 * another bone's target. A gait foot consumes its own predetermined waypoint. */
type Task = Goal | Extract<Control, { kind: "gaze" }>;

/** @param refs - Available frames. @param target - Requested local reference.
 * @returns The carrying bone behind any number of nested object frames.
 * Prop-only cycles and missing frames are diagnosed by the resolver itself. */
function carrier(refs: References, target: Target) {
  for (let i = 0; i <= refs.props.size; i++) {
    if (target.space === "joint") return refs.body.byId.get(target.id ?? "");
    if (target.space !== "prop") break;
    const prop = refs.props.get(target.id ?? "");
    if (!prop) break;
    target = prop.target;
  }
  return;
}

/** @param refs - Current FK workspace. @param tracks - Ordered source controls.
 * @param goals - All resolved limb targets in precedence order.
 * @returns A stable topological ordering. Entries absent from the result
 * are unsatisfied spatial dependencies and must not report active contact.
 *
 * A stationary tool held in one hand and followed by the other has a driver
 * and a follower, independent of track order. A mutual follower loop instead
 * has no independent reference and cannot be solved as this directed graph.
 * Do not silently take one of its pivots from bind or a previous sample.
 */
export function dependencies(refs: References, tracks: readonly Control[], goals: readonly Goal[]) {
  const tasks: Task[] = [];
  for (const t of tracks) if (t.kind === "gaze") tasks.push(t);
  tasks.push(...goals);
  const reads = new Map<Task, Joint>();
  for (const t of tasks) {
    const source = "kind" in t ? t : t.source;
    if (source.kind !== "reach" && source.kind !== "gaze") continue;
    const joint = carrier(refs, source.target);
    if (joint) reads.set(t, joint);
  }
  // Fast path for the common case of independent world and actor anchors.
  if (!reads.size) return { tasks, reads };
  const writers = new Map<Joint, Task>(),
    previous = new Map<Task, Task>();
  for (const t of tasks) {
    const end = "kind" in t ? refs.body.byId.get("head") : t.end;
    if (!end) continue;
    const prior = writers.get(end);
    if (prior) previous.set(t, prior);
    writers.set(end, t);
    if ("kind" in t) {
      for (const id of ["neck", "cervical"]) {
        const j = refs.body.byId.get(id);
        if (j) writers.set(j, t);
      }
    } else if (end.parent) {
      writers.set(end.parent, t);
      if (end.parent.parent) writers.set(end.parent.parent, t);
    }
  }
  const visiting = new Set<Task>(),
    completed = new Map<Task, boolean>(),
    ordered: Task[] = [];
  /** @param task - Active target. @returns Whether every predecessor has an
   * independent anchor. Recursion is bounded by the admitted control count. */
  function visit(task: Task): boolean {
    const known = completed.get(task);
    if (known !== undefined) return known;
    if (visiting.has(task)) return false;
    visiting.add(task);
    const prior = previous.get(task);
    let valid = !prior || visit(prior);
    // A named finger also follows its wrist. Check ancestors to capture
    // that dependency even when no control names the finger itself.
    for (let j = reads.get(task); j && valid; j = j.parent) {
      const driver = writers.get(j);
      if (driver) valid = visit(driver);
    }
    visiting.delete(task);
    completed.set(task, valid);
    if (valid) ordered.push(task);
    else
      refs.diagnostics.push({
        code: "dependency-cycle",
        track: task.id,
        message: "No independent anchor for this spatial dependency",
      });
    return valid;
  }
  for (const t of tasks) visit(t);
  return { tasks: ordered, reads };
}
