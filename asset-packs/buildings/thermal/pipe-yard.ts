import type { Draft, Finish, V } from "../houses/draft";
import { pipe } from "../industrial/roundStock";
import type { Thermal, thermalPlan } from "./parameters";
import { cabinetBack, cabinetShoulder } from "./apron";

type Plan = ReturnType<typeof thermalPlan>;

/** Site-local decorative equipment cell. Along is the pipe axis; across is
 * its orthogonal horizontal axis. Each full span is in metres. */
interface Bay {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly left: number;
  readonly right: number;
  readonly axis: 0 | 2;
}

/** @param plan - Cold, non-overlapping reservations. @param p - Lane width
 * and stack counts. @returns Bounded bays strictly outside stock and paving.
 * Each neighbouring pair reserves its own intervening slot, regardless of
 * the site width. The side slots are behind the cabinet backs; the narrow
 * one-stack slots instead use the apron writer's 1.5 m shoulder. */
function bays(plan: Plan, p: Thermal): Bay[] {
  const stacks = plan.children.filter((c) => c.role === "stack");
  const first = stacks[0];
  if (!first) return [];
  const clearance = 0.64;
  const start = first.z - first.depth / 2 + clearance,
    end = first.z + first.depth / 2 - clearance;
  const slots: Bay[] = [];
  for (const [i, a] of stacks.entries()) {
    const b = stacks[i + 1];
    if (!b) break;
    const left = a.x + a.width / 2 + clearance,
      right = b.x - b.width / 2 - clearance;
    // Leave room for adjacent skids and dense stock at any distance.
    if (right - left >= 2.6)
      slots.push({ id: a.id + "To" + b.id, axis: 2, start, end, left, right });
  }
  const edge = plan.width / 2 - p.lane - 2;
  const foot = Math.max(...stacks.map((c) => Math.abs(c.x) + c.width / 2));
  // The apron cabinets are ≤5.2 m deep. Allow another 0.16 m for trim and
  // 0.34 m gap. On narrow campuses prefer one branch beside the single pad.
  for (const sign of [-1, 1]) {
    const id = sign < 0 ? "west" : "east";
    const inner = foot + clearance,
      outer = Math.min(edge - clearance, inner + 18);
    const behind = first.z - cabinetBack(first.depth) - 0.5;
    if (outer - inner >= 4.5 && behind - start >= 2.6) {
      slots.push({
        id,
        axis: 0,
        start: sign > 0 ? inner : -outer,
        end: sign > 0 ? outer : -inner,
        left: start,
        right: behind,
      });
    } else if (stacks.length === 1 && edge - foot >= cabinetShoulder + 0.3) {
      const verge = cabinetShoulder - 0.14;
      slots.push({
        id,
        axis: 2,
        start,
        end,
        left: sign > 0 ? foot + 0.2 : -foot - verge,
        right: sign > 0 ? foot + verge : -foot - 0.2,
      });
    }
  }
  return slots;
}

/** @param axis - X or Z running direction. @param along - Horizontal run.
 * @param up - Height above grade. @param across - Lateral offset.
 * @returns Position/direction in site coordinates. For an X run the cross
 * datum goes to Z, for a Z run it goes to X. */
const at = (axis: 0 | 2, along: number, up: number, across: number): V =>
  axis === 0 ? [along, up, across] : [across, up, along];

/** @param d - Current visible survey. @param id - Feature address.
 * @param parent - Pipe-line owner. @param finish - Shared metal finish.
 * @param axis - Ground direction. @param a - Along datum where a
 * straight becomes a curve; @param y - Its lower centreline elevation;
 * @param cross - Its lateral coordinate; @param r - Tube outer radius;
 * @param turn - Radius of the centreline curve in the vertical plane.
 *
 * Curve centre travels (R sin t, R (1−cos t)), turning 90 degrees.
 * The cross-section follows the frame (−sin t, cos t) in that plane.
 * Both terminal rings coincide with the native straight writer up to
 * angular permutation. Chords are meshes only, not fluid simulation. */
function elbow(
  d: Draft,
  id: string,
  parent: string,
  finish: Finish,
  axis: 0 | 2,
  a: number,
  y: number,
  cross: number,
  r: number,
  turn: number,
) {
  const sides = d.level === 0 ? 12 : d.level === 1 ? 8 : 4;
  const steps = d.level === 0 ? 6 : d.level === 1 ? 4 : 2;
  for (let j = 0; j < steps; j++) {
    const t0 = (Math.PI * j) / (2 * steps),
      t1 = (Math.PI * (j + 1)) / (2 * steps);
    const ring = (i: number, t: number) => {
      const angle = (2 * Math.PI * i) / sides;
      const v = r * Math.cos(angle);
      return at(
        axis,
        a + (turn - v) * Math.sin(t),
        y + turn - (turn - v) * Math.cos(t),
        cross + r * Math.sin(angle),
      );
    };
    const middle = (t0 + t1) * 0.5;
    for (let i = 0; i < sides; i++) {
      const angle = (2 * Math.PI * (i + 0.5)) / sides;
      const v = Math.cos(angle);
      d.face(
        id,
        "PipeRun",
        finish,
        at(axis, -v * Math.sin(middle), v * Math.cos(middle), Math.sin(angle)),
        [ring(i, t0), ring(i + 1, t0), ring(i + 1, t1), ring(i, t1)],
        { parent },
      );
    }
  }
}

/** @param d - Destination survey. @param plan - Cold reserve rectangles.
 * @param p - Ground pipe coverage, independent of overhead and smoke.
 * Each station has ≤3 lines and two saddles per line. Vary size, spacing and
 * finish by address; Far keeps one stout riser on each installed station.
 * Neither detail nor a new station rerolls sibling stock. */
export function pipeYard(d: Draft, plan: Plan, p: Thermal) {
  if (!p.pipework) return;
  for (const b of bays(plan, p)) {
    const id = "yard.servicePipe." + b.id;
    if (d.random(id + ".cover") >= p.pipework) continue;
    const length = b.end - b.start,
      width = Math.min(4.7, b.right - b.left),
      centre = (b.left + b.right) / 2,
      middle = (b.start + b.end) / 2;
    const n = width < 2 ? 1 : width < 3.6 || d.random(id + ".pair") < 0.48 ? 2 : 3;
    const pitch = Math.min(1, width / (n + 0.4));
    const point = (a: number, y: number, c: number) => at(b.axis, a, y, c);
    // The base stays put even if fine tubes, fasteners and paint bands
    // disappear at Far. Leave a small margin around its survey slot.
    const halfRun = Math.min(7.5, length / 2) - 0.14;
    const bedWidth = width - 0.12;
    d.group(id, "PipeRack", point(middle, 0, centre), "yard");
    d.box(
      id + ".pad",
      "Foundation",
      "floor",
      point(middle, 0.1, centre),
      point(2 * halfRun, 0.2, bedWidth),
      {
        parent: id,
        solid: true,
      },
    );
    for (const sign of [-1, 1]) {
      const support = id + (sign < 0 ? ".first" : ".last"),
        a = middle + sign * (halfRun - 1.14);
      d.box(
        support,
        "PipeBent",
        "rail",
        point(a, 0.52, centre),
        point(0.32, 0.66, bedWidth - 0.15),
        {
          parent: id,
        },
      );
    }
    for (let i = 0; i < (d.level === 2 ? 1 : n); i++) {
      const line = id + ".line" + String(i),
        c = centre + (i - (n - 1) * 0.5) * pitch,
        roll = d.random(line + ".stock");
      // The principal pipe is thicker than its companions. Clamp radius
      // to pitch to leave a gap between skins, including external collars.
      const radius = Math.min(0.38 * pitch, i ? 0.14 + 0.11 * roll : 0.27 + 0.12 * roll),
        y = 1.03 + radius + 0.16 * roll,
        turn = radius + 0.51,
        bend = middle + halfRun - turn - 0.24,
        low = middle - halfRun + 0.18,
        height = i === 0 ? 0.56 + 1.65 * d.random(line + ".rise") : 0.24 + 0.7 * roll;
      const coat: Finish = i === 0 ? "metal" : roll < 0.34 ? "worn" : "rail";
      d.group(line, "PipeRun", point(low, y, c), id);
      pipe(d, line, ".run", coat, point(low, y, c), bend - low, radius, b.axis);
      elbow(d, line + ".elbow", line, coat, b.axis, bend, y, c, radius, turn);
      pipe(d, line, ".rise", coat, point(bend + turn, y + turn, c), height, radius, 1);
      for (const sign of [-1, 1]) {
        const a = middle + sign * (halfRun - 1.14);
        const h = y - radius - 0.82;
        d.box(
          line + (sign < 0 ? ".firstSaddle" : ".lastSaddle"),
          "PipeBent",
          "metal",
          point(a, 0.83 + h / 2, c),
          point(0.24, h, 2.28 * radius),
          { parent: line },
        );
      }
      if (d.level === 2) continue;
      const pos = low + Math.min(0.7 + 0.37 * i, (bend - low) * 0.33);
      pipe(d, line, ".jointRun", "dark", point(pos, y, c), 0.16, radius + 0.045, b.axis);
      const tip = point(bend + turn, y + turn + height - 0.12, c);
      pipe(d, line, ".jointCap", "trim", tip, 0.13, radius + 0.035, 1);
    }
  }
}
