import {
  applyPose,
  type LocalPose,
  type MotionDiagnostic,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import { euler, multiply, rest, scale, zero } from "./geometry";
import type { Prop, Target } from "./input";
import type { Skeleton } from "./skeleton";

/** The identity frame leaves absolute world inputs unchanged. */
const world: LocalPose = { position: zero, rotation: rest };

/** Resolve a directed graph of prop offsets against a snapshot of FK.
 * Repeat after a solve to move attachments with their solved bones. */
export class References {
  /** Only explicitly enabled display proxies participate in clearance. */
  readonly solids: readonly Prop[];
  /** Input descriptors by id. */
  readonly props: Map<string, Prop>;
  /** Frame-local memoization for shared handles. */
  readonly cache = new Map<string, LocalPose>();
  /** Current DFS stack. Cycles stop at the first back edge. */
  readonly active = new Set<string>();
  /** @param body - Current skeleton. @param actor - Travel frame without gait bob.
   * @param props - Visual inputs. @param diagnostics - Sample-local errors. */
  constructor(
    readonly body: Skeleton,
    readonly actor: LocalPose,
    props: readonly Prop[],
    readonly diagnostics: MotionDiagnostic[],
  ) {
    this.solids = props.filter((p) => p.solid);
    this.props = new Map(props.map((p) => [p.id, p]));
  }

  /** @param id - Prop key. @returns Resolved world frame or undefined for
   * unknown, cyclic or over-deep graphs. Invalid dependencies never bind to world. */
  prop(id: string): LocalPose | undefined {
    const cached = this.cache.get(id);
    if (cached) return cached;
    const spec = this.props.get(id);
    if (!spec || this.active.has(id) || this.active.size >= 128) return;
    this.active.add(id);
    const pin = this.target(spec.target, spec.turn);
    // A point p on the rigid body must satisfy centre + R p = pin.
    // Invert only that last offset, after composing the parent's rotation.
    // This keeps the body rigid even if its carrier is stature-relative.
    const frame =
      pin && spec.pivot
        ? { position: applyPose(scale(spec.pivot, -1), pin), rotation: pin.rotation }
        : pin;
    this.active.delete(id);
    if (frame) this.cache.set(id, frame);
    return frame;
  }

  /** @param target - Resolved offset and reference. @param turn - Euler XYZ radians
   * in the same local frame. @returns Full world transform or missing dependency. */
  target(target: Target, turn?: V): LocalPose | undefined {
    const id = target.id ?? "";
    const frame =
      target.space === "world"
        ? world
        : target.space === "actor"
          ? this.actor
          : target.space === "joint"
            ? this.body.byId.get(id)
            : this.prop(id);
    if (!frame) return;
    const at = target.relative ? scale(target.at, this.body.height) : target.at;
    return {
      position: applyPose(at, frame),
      rotation: turn ? multiply(frame.rotation, euler(turn)) : frame.rotation,
    };
  }

  /** @returns Valid display transforms in input order, evaluated after FK settles. */
  output() {
    this.cache.clear();
    return Array.from(this.props.keys()).flatMap((id) => {
      const p = this.prop(id);
      const spec = this.props.get(id);
      const end = spec?.end ? this.target(spec.end) : undefined;
      if (p && (!spec?.end || end))
        return [
          {
            id,
            at: p.position,
            rotation: p.rotation,
            ...(end && { end: end.position }),
            ...(spec?.opacity !== undefined && { opacity: spec.opacity }),
            ...(spec?.emission !== undefined && { emission: spec.emission }),
          },
        ];
      this.diagnostics.push({ code: "missing-frame", message: "Unresolved or cyclic prop " + id });
      return [];
    });
  }
}
