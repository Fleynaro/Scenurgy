import { count, metres, stock, stone, surface, timber, tint, toggle, type Spec } from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { register } from "../workshop/provider";

const controls = {
  lane: metres("Clear lane pitch", 1.18, 1.06, 1.35),
  length: metres("Queue length", 6.4, 5.4, 9.2, 0.1),
  deck: metres("Boarding height", 0.42, 0.28, 0.55),
  steps: count("Approach treads", 3, 2, 5),
  tread: metres("Step run", 0.34, 0.28, 0.42),
  switchback: toggle("Return lanes"),
  mirror: toggle("Ticket side reversed", false),
  rail: metres("Top rail height", 1.08, 0.92, 1.25),
  bays: count("Fence bays", 5, 4, 8),
  lower: toggle("Knee rail"),
  booth: toggle("Ticket kiosk"),
  depth: metres("Ticket bay length", 1.85, 1.6, 2.25),
  hatch: metres("Service counter height", 0.96, 0.84, 1.14),
  canopy: toggle("Extend ticket canopy over lane"),
  siding: stock("Ticket booth panels", "timber", "metal", "paint"),
  ...surface,
  timber,
  stone,
  metal: tint("Rail coat", 0x235864),
  paint: tint("Fascia and gate", 0xc57b2e),
  trim: tint("Brushed fittings", 0x9ba3a5),
  glass: tint("Counter glass", 0x75939e),
};
type Plan = Spec<typeof controls>;

/** @param p - Independent landing strip. Visitors enter at +Z. Mirroring
 * the complete rail graph leaves the boarding threshold in the same place. */
function plan(p: Plan) {
  const side = p.mirror ? -1 : 1, pitch = p.lane * side;
  const lanes = p.switchback ? 3 : 1;
  const entry = pitch * (lanes - 1);
  const pivot = [-pitch / 2 + side * 0.1, p.deck + p.rail * 0.8, 1.18] as const;
  return { side, pitch, entry, pivot, lanes };
}

/** @param f - Same fixture, not a second city building. @param p - Booth
 * selection. Counter faces the top of the stairs; a service opening, not an
 * opaque full wall, spans the passenger side. The rear sash is independent. */
function kiosk(f: Fixture, p: Plan) {
  const { side, entry, pitch } = plan(p);
  const front = entry + pitch / 2, x = front + side * 0.78;
  const z = p.length - p.depth / 2;
  const h = p.deck + p.hatch, top = p.deck + 2.38;
  f.foot("booth", [x, 0, z]);
  f.datum("counter", [front, h, z]);
  f.box("booth.pad", "footing", "stone", [x + side * 0.03, p.deck / 2, z], [1.5, p.deck, p.depth]);
  f.box("booth.base", "wall", p.siding, [x, (p.deck + h) / 2, z], [1.49, p.hatch, p.depth - 0.06]);
  const count = Math.floor(p.depth / 0.15);
  for (let j = 1; j < count; j++)
    f.box("booth.seam." + String(j), "lath", p.siding,
      [front + side * 0.032, (p.deck + h) / 2, z + p.depth * (j / count - 0.5)],
      [0.031, p.hatch, 0.027], { last: 0 });
  for (const end of [-1, 1]) {
    const b = z + end * (p.depth / 2 - 0.064), k = "booth." + String(end);
    for (const edge of [-1, 1])
      f.box(k + ".jamb." + String(edge), "post", "metal", [x + 0.73 * edge, (p.deck + top) / 2, b],
        [0.104, top - p.deck, 0.105]);
    f.box(k + ".side", "window", "glass", [x, (h + top) / 2, b], [1.45, top - h, 0.032]);
    const post = front + side * 0.045;
    f.bar(k + ".knee", "brace", "metal", [post, top - 0.45, b],
      [post - side * (p.canopy ? 0.84 : 0.24), top, b], [0.043, 0.043], { last: 1 });
  }
  f.box("booth.back", "wall", p.siding, [x + side * 0.73, (top + h) / 2, z],
    [0.072, top - h, p.depth - 0.12]);
  f.box("booth.upper", "window", "glass", [front + side * 0.05, (h + 0.44 + top) / 2, z],
    [0.03, top - h - 0.44, p.depth - 0.14]);
  f.box("booth.sash", "sill", "metal", [front + side * 0.05, h + 0.44, z],
    [0.072, 0.047, p.depth - 0.12], { last: 1 });
  f.box("booth.service", "counter", "trim", [front, h, z], [0.35, 0.067, p.depth - 0.28]);
  const overhang = p.canopy ? p.lane + 0.14 : 0.32;
  const mid = x + side * (0.15 - overhang) / 2, width = 1.71 + overhang;
  f.box("booth.eaves", "roof", "paint", [mid, top + 0.083, z], [width, 0.19, p.depth + 0.38]);
  f.box("booth.capping", "cap", "trim", [mid, top + 0.2, z], [width + 0.06, 0.059, p.depth + 0.44],
    { last: 1 });
  for (let i = -2; i <= 2; i++)
    f.box("booth.batten." + String(i), "rafter", "metal", [mid, top + 0.237, z + i * p.depth / 5],
      [width, 0.036, 0.044], { last: 0 });
}

/** @param f - Local queue construction. @param p - Rail appearance.
 * @param key - Unique row address. @param x - Row position. @param a -
 * Boarding-side stop. @param b - Street-side stop. Both end posts always
 * exist so shortened rows at switchbacks still carry the rails at Far. */
function railing(f: Fixture, p: Plan, key: string, x: number, a: number, b: number) {
  const top = p.deck + p.rail;
  const n = Math.max(2, Math.round((p.bays * (b - a)) / p.length));
  for (let j = 0; j <= n; j++) {
    const z = a + (b - a) * (j / n);
    const root = key + "." + String(j);
    f.bar(root + ".post", "post", "metal", [x, p.deck - 0.018, z], [x, top, z], 0.039);
    f.bar(root + ".shoe", "collar", "trim", [x, p.deck, z], [x, p.deck + 0.081, z],
      0.076, { last: 1 });
    if (j !== n) {
      for (let m = 1; m <= 3; m++) {
        const at = z + (b - a) * m / (4 * n);
        f.bar(root + ".split." + String(m), "lath", "metal",
          [x, p.deck + (p.lower ? 0.24 : 0), at], [x, top, at], 0.014, { last: 0 });
      }
    }
  }
  f.bar(key + ".top", "handrail", "trim", [x, top, a], [x, top, b], 0.044);
  if (p.lower)
    f.bar(key + ".low", "handrail", "metal", [x, p.deck + 0.24, a], [x, p.deck + 0.24, b],
      0.028, { last: 1 });
}

class RideEntry {
  readonly controls = controls;

  /** @param p - A positive turn sends the arm toward the landing; invert
   * the axis for the mirrored queue. The guide sleeve remains stationary. */
  preview(p: Plan) {
    const { pivot, side } = plan(p);
    return { joints: [{
      id: "admission", label: "Admission gate", initial: 0, durationTicks: 70,
      stops: [{ id: "closed", label: "Closed", value: 0 }, { id: "open", label: "Open", value: 1 }],
      motions: [{
        root: "group.gate", kind: "hinge" as const, pivot,
        axis: [0, side, 0] as const, radians: Math.PI / 2,
      }],
    }] };
  }

  /** @param f - One boarding module. @param p - Authored dimensions. The
   * front and rear buffers are the only turns, not random gaps in a rail. */
  compose(f: Fixture, p: Plan) {
    const { entry, pitch, side, lanes, pivot } = plan(p);
    const center = entry / 2;
    f.foot("landing", [center, 0, p.length / 2]);
    f.datum("boarding", [0, p.deck, 0]);
    f.datum("entry", [entry, 0, p.length + p.tread * p.steps]);
    f.box("deck.slab", "deck", "stone", [center, p.deck / 2, p.length / 2],
      [lanes * p.lane + 0.12, p.deck, p.length]);
    for (let j = 0; j < p.steps; j++) {
      const height = p.deck * (p.steps - j) / (p.steps + 1), z = p.length + p.tread * (j + 0.5);
      const k = "stairs." + String(j);
      f.foot(k, [entry, 0, z]);
      f.box(k + ".block", "step", "stone", [entry, height / 2, z], [p.lane, height, p.tread]);
      f.box(k + ".edge", "marking", "paint", [entry, height, z + p.tread / 2 - 0.045],
        [p.lane - 0.06, 0.012, 0.064], { last: 1 });
    }
    for (let i = 0; i <= lanes; i++) {
      const a = i === 2 ? p.lane + 0.16 : 0.1;
      const b = p.length - (i === 1 && p.switchback ? p.lane + 0.16 :
        i === lanes && p.booth ? p.depth + 0.06 : 0.1);
      railing(f, p, "row" + String(i), pitch * (i - 0.5), a, b);
    }
    if (p.switchback) {
      // Close only the unused two lanes at each end. The incoming stairs
      // and the actual single-file threshold are opposite, unblocked ports.
      for (const end of [-1, 1]) {
        const z = end === -1 ? 0.1 : p.length - 0.1;
        const a = end === -1 ? 0.5 : -0.5;
        for (const offset of p.lower ? [0.24, p.rail] : [p.rail])
          f.bar("return." + String(end) + "." + (offset === p.rail ? "top" : "low"),
            "handrail", "metal", [a * pitch, p.deck + offset, z], [(a + 2) * pitch, p.deck + offset, z],
            0.036, { last: offset === p.rail ? 2 : 1 });
      }
    }
    const [x, y, z] = pivot;
    f.bar("stop.pivot", "post", "trim", [x, p.deck, z], [x, y + 0.14, z], 0.064);
    f.bar("gate.arm", "gate", "paint", pivot, [x + side * (p.lane - 0.19), y, z], [0.068, 0.042],
      { solid: false });
    f.bar("gate.socket", "joint", "paint", [x, y - 0.104, z], [x, y + 0.104, z], 0.084,
      { solid: false });
    if (p.booth) kiosk(f, p);
  }
}

export default register(new RideEntry(), {
  id: "ride-entry",
  name: "Ride admission and boarding",
  category: "Amusement rides",
  kg: 1600,
  description: "Modular landing with a reversible ticket window, single or returning queue, stair approach and opening gate.",
  examples: [
    ["Garden kiosk", "Short ticket canopy and a three-run queue.", { canopy: false }],
    ["Pier queue", "Long sheltered ticket window, enamel wall and mirrored waiting area.",
      { length: 8.4, bays: 7, siding: "metal", mirror: true, depth: 2.2, paint: 0x286ba5 }],
    ["Day pass", "For a pre-ticketed ride: no local booth and no return lanes.",
      { booth: false, switchback: false, length: 5.5, steps: 2, lower: false }],
    ["Single row", "Painted service bay on a shorter frontage.",
      { siding: "paint", switchback: false, lane: 1.35, length: 6.1, hatch: 1.12, steps: 4 }],
  ],
});
