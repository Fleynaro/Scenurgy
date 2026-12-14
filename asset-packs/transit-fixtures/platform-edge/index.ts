import {
  cement,
  choice,
  count,
  dial,
  finish,
  flag,
  m,
  markings,
  paint,
  type Assignment,
} from "../construction/controls";
import { fixture } from "../construction/provider";
import { turn, up, type Survey } from "../construction/survey";

const schema = {
  length: m("Unit length along track", 3.6, 1.4, 7.5),
  depth: m("Walkable depth", 1.65, 0.95, 3.5),
  height: m("Finished height", 0.68, 0.23, 1.4),
  projection: m("Trackside overhang", 0.13, 0.04, 0.25),
  thickness: m("Nosing height", 0.105, 0.065, 0.16, 0.005),
  courses: count("Paving courses", 3, 1, 6),
  paving: choice("Walking surface", "concrete", "timber", "steel"),
  blocks: count("Modules along length", 5, 1, 10),
  joint: m("Expansion gap", 0.012, 0.002, 0.024, 0.001),
  belt: m("Contrasting edge width", 0.17, 0.09, 0.25),
  rows: count("Tactile rows", 2, 0, 3),
  studs: count("Studs per row", 22, 5, 36),
  radius: dial("Stud diameter / pitch", 0.5, 0.25, 0.86),
  drains: count("Face drains", 3, 0, 8),
  line: flag("Secondary limit line"),
  timber: paint("Deck stain", 0x936645),
  concrete: cement,
  ...markings,
  ...finish,
};
/** One platform edge with two measured splice planes, not a route or train.
 * +X follows the platform, +Z faces the vehicle, Y=0 is its bearing bed. */
class PlatformEdge {
  /** @param w - Physical unit. @param p - Independent courses and warning strip. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const x = p.length / 2,
      z = p.depth / 2,
      y = p.height,
      t = p.thickness,
      h = y - t,
      front = z - p.projection;
    w.piece(
      "unit.slab.web",
      "concrete",
      [0, h / 2, -p.projection / 2],
      [p.length, h, p.depth - p.projection],
      { bevel: 0.009 },
    );
    // A separate nosing extends past the wall, and a continuous backing slab
    // under the jointed pavement prevents a slit down to an imaginary world.
    const lip = Math.max(p.projection + 0.04, p.belt + 0.055),
      run = p.depth - lip;
    w.piece("unit.nosing.lip", p.paving, [0, y - t / 2, z - lip / 2], [p.length, t, lip], {
      bevel: 0.012,
    });
    w.piece("unit.slab.bed", "steel", [0, h + t / 4, -lip / 2], [p.length, t / 2, run]);
    const dx = p.length / p.blocks,
      dz = run / p.courses;
    for (let i = 0; i < p.blocks; i++)
      for (let k = 0; k < p.courses; k++)
        w.piece(
          `row${String(k)}.paver.${String(i)}`,
          p.paving,
          [-x + (i + 0.5) * dx, y - t / 4, -z + (k + 0.5) * dz],
          [dx - p.joint, t / 2, dz - p.joint],
          { bevel: 0.006 },
        );
    // Maintain both silhouette and painted warning zone at far LOD. The
    // raised bumps are individually recognisable only on near approaches.
    const lane = z - p.belt / 2 - 0.022;
    w.piece("warning.stripe.edge", "stripe", [0, y + 0.002, lane], [p.length, 0.004, p.belt], {
      solid: false,
    });
    if (p.line)
      w.piece(
        "warning.stripe.limit",
        "stripe",
        [0, y + 0.002, z - lip - 0.115],
        [p.length, 0.004, 0.048],
        { solid: false },
      );
    if (w.close) {
      // The nosing wears a replaceable edge strip below the paving line.
      // Stop each length short of its splice and keep all hardware off the
      // walking surface (including with one unusually short module).
      for (let i = 0; i < p.blocks; i++) {
        const cx = -x + dx * (i + 0.5),
          h0 = y - 0.55 * t,
          group = "edge" + String(i);
        w.piece(
          `${group}.plate.fascia`,
          "alloy",
          [cx, h0, z + 0.003],
          [dx - p.joint, 0.52 * t, 0.009],
          { last: 0, bevel: 0.0025 },
        );
        w.piece(
          `${group}.stripe.return`,
          "stripe",
          [cx, h0, z + 0.008],
          [(dx - p.joint) * 0.75, t * 0.185, 0.002],
          { last: 0 },
        );
        if (w.ultra)
          for (const s of [-1, 1]) {
            w.piece(
              `${group}.bolt.${String(s + 1)}`,
              "steel",
              [cx + s * (dx - p.joint) * 0.431, h0, z + 0.009],
              [0.011, 0.011, 0.005],
              { last: 0 },
              "pin",
            );
          }
      }
    }
    const pitch = p.length / p.studs,
      row = p.belt / Math.max(1, p.rows),
      d = p.radius * Math.min(row, pitch);
    for (let i = 0; i < p.rows; i++)
      for (let k = 0; k < p.studs; k++)
        w.piece(
          `tactile${String(i)}.stud.${String(k)}`,
          "stripe",
          [-x + (k + 0.5) * pitch, y + 0.008, lane - p.belt / 2 + (i + 0.5) * row],
          [d, d, 0.008],
          { rotation: up, last: 0 },
          "pin",
        );
    for (let j = 0; j < p.drains; j++) {
      const u = -x + ((j + 0.5) * p.length) / p.drains;
      // Gutters are surface fittings, not openings to drainage simulation.
      const diameter = Math.min(0.115, h * 0.63, (p.length * 0.48) / p.drains);
      w.piece(
        `drain${String(j)}.drain.grille`,
        "steel",
        [u, h / 2, front + 0.004],
        [diameter, diameter, 0.014],
        { last: 1 },
        "pin",
      );
      if (w.close) {
        // The existing bars sit inside the flanged recess, never over a
        // second simulated hole. The wall remains continuous behind them.
        w.piece(
          `drain${String(j)}.collar.inlet`,
          "alloy",
          [u, h / 2, front + 0.01],
          [1.16 * diameter, 1.16 * diameter, 0.009],
          { bore: 0.835, last: 0 },
          "sleeve",
        );
      }
      for (let k = -1; k <= 1; k++)
        w.piece(
          `drain${String(j)}.bar.${String(k + 1)}`,
          "alloy",
          [u + k * diameter * 0.21, h / 2, front + 0.013],
          [diameter * 0.07, diameter * 0.75, 0.006],
          { last: 0 },
        );
    }
    for (const sign of [-1, 1]) {
      w.port(sign < 0 ? "start" : "end", [sign * x, y, z], "splice", turn(1, (sign * Math.PI) / 2));
      for (const d of [-1, 1])
        w.port(
          "pad." + String(sign) + "." + String(d),
          [sign * x * 0.82, 0, d * (p.depth - p.projection) * 0.35 - p.projection / 2],
          "bearing",
        );
    }
    w.port("boarding", [0, y, z], "threshold");
  };
}
export default fixture({
  id: "platform-edge",
  name: "Platform edge unit",
  category: "Passenger",
  description: "One modular edge, projecting nose, expansion joints and tactile strip.",
  kg: 2900,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new PlatformEdge().draw,
  presets: [
    ["City edge", "Precast units with studs and service drains.", {}],
    [
      "Timber stop",
      "Low planked boarding slab with simple stripe.",
      {
        paving: "timber",
        blocks: 2,
        courses: 6,
        height: 0.33,
        rows: 0,
        line: false,
        drains: 0,
        wear: 0.48,
        stripe: 0xffedcd,
      },
    ],
    [
      "Rapid boarding",
      "Deep steel surface with three raised rows.",
      {
        height: 1.16,
        depth: 2.4,
        paving: "steel",
        blocks: 8,
        rows: 3,
        studs: 31,
        belt: 0.23,
        stripe: 0x44e6ea,
        drains: 6,
      },
    ],
    [
      "Weathered siding",
      "Narrow short coping in muted oxide.",
      {
        length: 2.1,
        blocks: 3,
        depth: 1.1,
        height: 0.48,
        courses: 2,
        wear: 0.82,
        rows: 1,
        stripe: 0xdb6536,
        concrete: 0xb2a58f,
        studs: 12,
      },
    ],
  ],
});
