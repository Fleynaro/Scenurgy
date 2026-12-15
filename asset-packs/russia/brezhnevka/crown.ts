import type { Draft } from "@scenurgy/buildings-pack/houses/draft";
import type { Brezhnevka } from "./parameters";

/** @param d - One requested representation. @param p - Roof and plant controls.
 * @param section - The receiving stair section. @param x - Section centre.
 * @param z - Staggered local axis. @param width - Shared party-wall pitch.
 * @param top - Last ceiling. Adjacent sections butt at exactly half the pitch;
 * side eaves stop at party lines so alternating offsets do not z-fight. */
export function crown(
  d: Draft,
  p: Brezhnevka,
  section: string,
  x: number,
  z: number,
  width: number,
  top: number,
) {
  const id = section + ".roof",
    gabled = p.roof === "gable";
  d.group(id, "Roof", [x, top, z], section);
  const opt = { parent: id },
    half = p.depth / 2,
    datum = top + p.attic + 0.19;
  d.box(
    id + ".attic",
    "RoofDeck",
    "wall",
    [x, (datum + top) / 2, z],
    [width, datum - top, p.depth],
    { ...opt, solid: true },
  );
  if (d.level < 2 && p.attic > 0.16) {
    for (const side of [-1, 1])
      for (let i = 0; i < p.atticGrilles; i++) {
        const u = x + width * ((i + 0.5) / p.atticGrilles - 0.5),
          y = top + 0.48 * (datum - top),
          at = z + side * (half + 0.019);
        const name = id + ".vent" + String(side) + "." + String(i),
          h = Math.min(0.37, p.attic * 0.58);
        d.box(name, "AtticVent", "rail", [u, y, at], [0.215, h, 0.067], opt);
        if (!d.level)
          for (const k of [-1, 0, 1])
            d.box(
              name + ".louvre",
              "Louvre",
              "metal",
              [u, y + k * h * 0.28, at + side * 0.034],
              [0.207, h * 0.09, 0.021],
              opt,
            );
      }
  }
  const angle = gabled ? (p.pitch * Math.PI) / 180 : 0;
  const ridge = datum + half * Math.tan(angle),
    span = half + p.eaves;
  if (gabled) {
    // Positive rotation around X lowers the +Z eave. Stretch the roof by
    // sec(angle) along the slope, preserving the specified horizontal run.
    for (const side of [-1, 1]) {
      const x0 = x + (side * width) / 2;
      d.face(
        id + ".gable" + String(side),
        "GableWall",
        "beam",
        [side, 0, 0],
        [
          [x0, datum, z - half],
          [x0, ridge, z],
          [x0, datum, z + half],
        ],
        opt,
      );
      d.box(
        id + ".sheet" + String(side),
        "RoofPlane",
        "roof",
        [x, ridge - 0.5 * span * Math.tan(angle), z + (side * span) / 2],
        [width, 0.131, span / Math.cos(angle)],
        { ...opt, rotateX: side * angle },
      );
    }
    d.box(id + ".ridge", "RoofRidge", "metal", [x, ridge + 0.04, z], [width, 0.138, 0.29], opt);
  } else {
    d.box(id + ".membrane", "RoofPlane", "roof", [x, datum + 0.05, z], [width, 0.1, 2 * span], opt);
    for (const side of [-1, 1]) {
      const name = id + ".edge" + String(side),
        cy = datum + 0.08 + p.parapetHeight / 2;
      d.box(
        name,
        "Parapet",
        "wall",
        [x, cy, z + side * (span - 0.088)],
        [width, p.parapetHeight, 0.176],
        opt,
      );
      d.box(
        id + ".return" + String(side),
        "Parapet",
        "beam",
        [x + (side * (width - 0.176)) / 2, cy, z],
        [0.176, p.parapetHeight, span * 2 - 0.352],
        opt,
      );
      // Do not run across the adjoining section or enlarge its plan;
      // every staggered roof is weather-sealed independently.
      const edge = cy + p.parapetHeight / 2;
      const finish = d.random(id + ".coating") < 0.23 ? "rail" : "metal";
      d.box(name + ".cap", "Coping", finish,
        [x, edge, z + side * (span - 0.088)], [width, 0.064, 0.176], opt);
      d.box(id + ".return" + String(side) + ".cap", "Coping", finish,
        [x + side * (width / 2 - 0.088), edge, z], [0.176, 0.064, 2 * span - 0.352], opt);
    }
  }
  // The lift tower sits astride the ridge: its lower edge always starts at
  // the deck, never at a sampled slope average that would leave an air gap.
  const lift = id + ".lift",
    head = ridge + 0.11 + p.liftRise;
  if (p.liftRise > 0) {
    d.box(
      lift,
      "MachineRoom",
      "plaster",
      [x, (head + datum) / 2, z],
      [p.liftWidth, head - datum, p.liftDepth],
      opt,
    );
    d.box(
      lift + ".coping",
      "Coping",
      "metal",
      [x, head + 0.06, z],
      [p.liftWidth + 0.31, 0.13, p.liftDepth + 0.34],
      opt,
    );
    if (p.liftRise > 0.45)
      for (const side of [-1, 1]) {
        const at = z + side * (p.liftDepth / 2 + 0.018),
          cy = head - p.liftRise * 0.46,
          name = lift + ".fan" + String(side);
        d.box(
          name,
          "VentilationSlot",
          "rail",
          [x, cy, at],
          [p.liftWidth * 0.55, p.liftRise * 0.52, 0.051],
          { parent: lift },
        );
        // A ventilation opening remains readable at distance. Its
        // close-up blades do not need to survive on every city block.
        for (let k = -3; d.level < 2 && k <= 3; k += d.level === 0 ? 1 : 3)
          d.box(
            name + ".slats",
            "Louvre",
            "metal",
            [x, cy + p.liftRise * k * 0.069, at + side * 0.035],
            [p.liftWidth * 0.55, 0.025, 0.028],
            { parent: lift },
          );
      }
  }
  // Divide free run after the lift footprint, so even the narrowest
  // section admits three small stacks without intersecting the penthouse.
  const gap = (width - p.liftWidth) / 2,
    step = gap / Math.max(p.ventilation, 1);
  for (const side of [-1, 1])
    for (let i = 0; i < p.ventilation; i++) {
      const name = id + ".stack" + String(side) + "." + String(i);
      const u = x + side * (p.liftWidth / 2 + step * (i + 0.5)),
        bank = d.random(id + ".wing" + String(side)),
        v = z + (bank < 0.46 || i % 2 === 0 ? -1 : 1) *
          (0.15 + 0.087 * d.random(name + ".position")) * p.depth;
      const h = ridge - Math.abs(v - z) * Math.tan(angle) +
        p.ventRise * (0.80 + 0.34 * d.random(name + ".height")) + 0.13;
      const skin = d.random(name + ".reskin") < p.repairs * 0.66 ? "metal" :
        p.finish === "brick" ? "wall" : "stone";
      const breadth = Math.min(0.95, step * 0.62);
      const body = h + (d.level === 2 ? 0.134 : 0);
      d.box(name, "Chimney", skin, [u, (body + datum) / 2, v], [breadth, body - datum, 0.61], opt);
      if (d.level < 2)
        d.box(
          name + ".throat",
          "VentilationSlot",
          "rail",
          [u, h + 0.07, v],
          [breadth * 0.87, 0.14, 0.52],
          opt,
        );
      d.box(
        name + ".hood",
        "ChimneyCap",
        "metal",
        [u, h + 0.188, v],
        [breadth + 0.128, 0.108, 0.745],
        opt,
      );
    }
  if (d.level === 0 && d.random(id + ".mast") < p.masts) {
    const name = id + ".mast",
      base = p.liftRise ? head : ridge;
    d.box(name, "Antenna", "rail", [x, base + 1.32, z], [0.041, 2.71, 0.04], opt);
    for (let k = 0; k < 4; k++)
      d.box(
        name + ".aerial",
        "AntennaRod",
        "metal",
        [x, base + 2.65 - k * 0.19, z],
        [0.53 + k * 0.22, 0.021, 0.026],
        opt,
      );
  }
}
