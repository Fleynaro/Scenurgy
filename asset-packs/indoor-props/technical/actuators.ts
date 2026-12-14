import type { Workshop } from "./plan";
import type { Level, Point } from "./mesh";

/** An article's motion lives in the same authoring coordinates as the
 * corresponding stock. Scale and the change of floor datum are applied by
 * Workshop when the final projection is known. No running timers here. */
export function rotation(
  g: Workshop,
  part: string,
  label: string,
  pivot: Point,
  axis: Point,
  through: Level = 2,
  roots: readonly string[] = [part],
) {
  g.joint(
    {
      path: [part],
      id: "turn",
      label,
      initial: 0,
      durationTicks: 60,
      endpointLabels: ["0°", "360°"],
      motions: roots.map((root) => ({ root, kind: "hinge", pivot, axis, radians: Math.PI * 2 })),
    },
    through,
  );
}

/** A spring-return click is a real cap stroke, not a claim that this
 * model implements a calculator, operating system or appliance programme. */
export function push(g: Workshop, part: string, label: string, delta: Point, through: Level = 1) {
  g.joint(
    {
      path: [part],
      id: "press",
      label,
      initial: 0,
      durationTicks: 7,
      pulse: true,
      motions: [{ root: part, kind: "translate", delta }],
    },
    through,
  );
}

/** Add a physical pointer to an otherwise rotationally symmetric knob.
 * The pointer and its carrier must be in the same rigid group. When
 * the pointer disappears so does the unobservable control. */
export function selector(
  g: Workshop,
  part: string,
  label: string,
  pivot: Point,
  radius: number,
  through: Level = 1,
) {
  if (!g.interactive) return;
  const [x, y, z] = pivot;
  const mark = part + "Index";
  const thickness = Math.min(1.25, radius * 0.08);
  g.box(
    mark,
    "ink",
    [x, y + radius * 0.52, z + thickness * 0.43],
    [radius * 0.16, radius * 0.68, thickness],
    0,
    through,
  );
  g.joint(
    {
      path: [part],
      id: "set",
      label,
      initial: 0,
      durationTicks: 32,
      endpointLabels: ["0°", "270°"],
      motions: [part, mark].map((root) => ({
        root,
        kind: "hinge",
        pivot,
        axis: [0, 0, 1],
        radians: -Math.PI * 1.5,
      })),
    },
    through,
  );
}
