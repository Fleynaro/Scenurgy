import { applyPose, type LocalPose } from "@scenurgy/asset-sdk";
import type { ConsoleControls } from "./controls";
import type { Paint } from "./identity";
import { Draft, frame } from "./stock";

/** Centre of one equal cell as a fraction of the whole run.
 * @param i - Zero-based column or row. @param count - Positive number of cells.
 * @returns Fraction from -0.5 to +0.5, exclusive of outside edges. */
function offset(i: number, count: number) {
  return (i + 0.5) / count - 0.5;
}
/** @param seed - Reproducible variation. @param address - Feature-local address.
 * @returns Lamp finish; no iteration-order or LOD-dependent random stream. */
function accent(seed: number, address: number): Paint {
  let bits = Math.imul(seed ^ address, 0x45d9f3b);
  bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
  const group = (bits ^ (bits >>> 16)) & 7;
  return group < 2
    ? "red"
    : group < 3
      ? "blue"
      : group === 3
        ? "white"
        : group === 4
          ? "chrome"
          : "well";
}
/** @param draft - Analytic part plan. @param p - Authored controls.
 * @param panel - Front plate, already in its reclined bank.
 * @param w - Usable width. @param h - Usable height. @param side - Bank (-1,0,+1).
 * @param z - Front face distance from plate centre. */
function instruments(
  draft: Draft,
  p: ConsoleControls,
  panel: string,
  w: number,
  h: number,
  side: number,
  z: number,
) {
  const wing = side !== 0;
  // Two upper switch clusters on a wing; the narrow spine gets one symmetric
  // rack below a long readout. All dimensions are fractions of available plate
  // area, not fixed rows copied from a picture.
  const clusters = wing ? 2 : 1;
  const cellW = (0.92 * w) / clusters,
    cellH = (wing ? 0.31 : 0.34) * h;
  for (let k = 0; k < clusters; k++) {
    const rack = draft.add(
      panel,
      "rack" + String(k),
      "rack",
      "frame",
      [offset(k, clusters) * w * 0.93, (wing ? 0.21 : -0.19) * h, z + 0.005],
      [cellW * 0.94, cellH, 0.01],
      { bevel: 0.007, through: 1 },
    );
    // Raised rack reveal and a stamped bar above each miniature key cluster.
    // Their shared depth is below every cap, including the shortest feasible row.
    if (p.trim) {
      for (const wall of [-1, 1])
        draft.add(
          rack,
          "edge" + String(wall),
          "rail",
          "chrome",
          [0, wall * cellH * 0.46, 0.0058],
          [0.89 * cellW, cellH * 0.029, 0.0016],
          { through: 0 },
        );
      for (let i = 0; i < 3; i++)
        draft.add(
          rack,
          "legend" + String(i),
          "plate",
          i === 0 ? "chrome" : "shell",
          [offset(i, 3) * cellW * 0.72, cellH * 0.62, -0.0035],
          [cellW * (i === 0 ? 0.21 : 0.13), cellH * 0.065, 0.003],
          { through: 0 },
        );
    }
    const pitch = (cellW * 0.85) / p.columns,
      row = (cellH * 0.81) / p.rows;
    for (let r = 0; r < p.rows; r++)
      for (let c = 0; c < p.columns; c++) {
        // Preserve 1/3 of the pitch as key separation. Limit width by row
        // height so a sparse keyboard cannot turn into a strip of long bars.
        const wide = Math.min(0.68 * pitch, 1.62 * row) * p.keyScale,
          tall = Math.min(row * 0.75, pitch * 1.13) * p.keyScale;
        const id = "k" + String(r) + "." + String(c);
        const x = offset(c, p.columns) * cellW * 0.85,
          y = offset(r, p.rows) * cellH * 0.81;
        const paint = accent(p.seed, (side + 1) * 997 + k * 109 + r * 13 + c);
        if (p.trim)
          draft.add(
            rack,
            id + ".socket",
            "slot",
            "glass",
            [x, y, 0.0065],
            [wide * 1.19, tall * 1.18, 0.003],
            { through: 0 },
          );
        draft.add(rack, id, "key", paint, [x, y, 0.0125], [wide, tall, 0.015], {
          through: 1,
          bevel: Math.min(wide, tall) * 0.11,
        });
        // The bright short line is a molded locator, not a decal or a line of text.
        if (p.trim && r === p.rows - 1 && c % 2 === 0)
          draft.add(
            rack,
            id + ".line",
            "indicator",
            "chrome",
            [x, y + tall * 0.19, 0.0208],
            [wide * 0.55, tall * 0.105, 0.0016],
            { through: 0 },
          );
      }
  }
  if (p.panels) {
    const width = w * (wing ? 0.38 : 0.84),
      height = h * (wing ? 0.29 : 0.32);
    const x = wing ? -side * w * 0.234 : 0,
      y = wing ? -0.201 * h : 0.182 * h;
    const seat = draft.add(
      panel,
      "bezel",
      "bezel",
      "chrome",
      [x, y, z + 0.005],
      [width, height, 0.01],
      { bevel: 0.005 },
    );
    const screen = draft.add(
      seat,
      "display",
      "screen",
      "glass",
      [0, 0, 0.007],
      [width * 0.92, height * 0.87, 0.004],
    );
    for (let i = 0; i < p.readouts; i++) {
      // Vary the bar extent without ever crossing the display's inner lip.
      const fraction = 0.16 + (0.51 * ((p.seed + i * 7 + side * 3 + 13) % 13)) / 12;
      draft.add(
        screen,
        "bar" + String(i),
        "readout",
        i % 2 ? "white" : "blue",
        [offset(i, p.readouts) * width * 0.78, height * (fraction / 2 - 0.34), 0.0028],
        [(width * 0.21) / p.readouts, height * fraction, 0.0016],
        { through: 1 },
      );
    }
  }
  if (p.trim) {
    // Recessed face line with two flanking vertical rails. Endpoints stop
    // clear of the screw seats in the four corners at every panel aspect.
    for (const sign of [-1, 1]) {
      draft.add(
        panel,
        "rim" + String(sign),
        "rail",
        "chrome",
        [sign * w * 0.477, 0, z + 0.001],
        [0.004, h * 0.77, 0.002],
        { through: 0 },
      );
      draft.add(
        panel,
        "shoulder" + String(sign),
        "rail",
        "chrome",
        [0, sign * h * 0.474, z + 0.001],
        [w * 0.76, 0.004, 0.002],
        { through: 0 },
      );
    }
    if (wing)
      for (let i = 0; i < 7; i++)
        draft.add(
          panel,
          "tick" + String(i),
          "indicator",
          i === 1 || i === 4 ? "white" : "shell",
          [offset(i, 7) * w * 0.8, -h * 0.001, z + 0.0015],
          [w * 0.07, h * 0.024, 0.003],
          { through: 0 },
        );
  }
  if (wing)
    for (let i = 0; i < p.dials; i++) {
      const channel = (p.panels ? 0.51 : 0.88) * w;
      const x = (p.panels ? side * 0.214 * w : 0) + offset(i, p.dials) * channel;
      const diameter =
        Math.min((channel * 0.76) / p.dials, h * 0.195) * (0.68 + (0.32 * (i + 1)) / p.dials);
      const ring = draft.add(
        panel,
        "dial" + String(i),
        "bezel",
        "chrome",
        [x, -0.181 * h, z + 0.007],
        [diameter, diameter, 0.014],
        { round: true, through: 1 },
      );
      draft.add(
        ring,
        "cap",
        "dial",
        i % 3 === 0 ? "blue" : i % 3 === 1 ? "white" : "red",
        [0, 0, 0.019],
        [diameter * 0.78, diameter * 0.78, 0.024],
        { round: true, through: 1 },
      );
      draft.add(
        ring,
        "index",
        "indicator",
        "white",
        [0, diameter * 0.22, 0.032],
        [diameter * 0.09, diameter * 0.23, 0.002],
        { through: 0 },
      );
    }
  // An independent bus below the racks preserves a readable red/white/blue
  // signature even when the tiny caps themselves are no longer resolved.
  for (let i = 0; i < 3; i++)
    draft.add(
      panel,
      "strip" + String(i),
      "indicator",
      i === 0 ? "red" : i === 1 ? "white" : "blue",
      [offset(i, 3) * w * 0.47, -h * 0.421, z + 0.004],
      [w * 0.13, h * 0.052, 0.008],
    );
}
/** @param draft - Component plan. @param p - Editable settings.
 * @param number - Permanent leg address. @param axis - Ground-oriented bank.
 * @param x - Leg station along the sill. @param top - Sill underside.
 * @param z - Fore/aft offset from bank datum. @param count - Feet in use. */
function leg(
  draft: Draft,
  p: ConsoleControls,
  number: string,
  axis: LocalPose,
  x: number,
  top: number,
  z: number,
  count: number,
) {
  const foot = applyPose([x, 0, z], axis);
  const leg = draft.part(number, "console", "leg", { position: foot, rotation: axis.rotation });
  const height = 0.058;
  const shoe = draft.add(
    leg,
    "shoe",
    "shoe",
    "frame",
    [0, height / 2, 0],
    [0.119, height, p.foot],
    { solid: true, bevel: 0.011 },
  );
  draft.bearing(shoe, height, count);
  // Short collars bridge the shoe/column gap. The negative-Z half of a
  // shoe is deliberately as long as the toe; this is freestanding stock.
  draft.add(
    leg,
    "post",
    "post",
    "frame",
    [0, (height + top) / 2, 0],
    [0.093, top - height, 0.123],
    { solid: true },
  );
  draft.add(leg, "ankle", "brace", "shell", [0, height + 0.043, 0], [0.108, 0.086, 0.146], {
    through: 1,
    bevel: 0.008,
  });
  draft.add(
    leg,
    "trim",
    "rail",
    "shell",
    [0, (height + top) / 2, 0.064],
    [0.052, (top - height) * 0.58, 0.005],
    { through: 1 },
  );
  draft.add(leg, "head", "brace", "shell", [0, top - 0.033, 0], [0.11, 0.066, 0.16], {
    through: 1,
    bevel: 0.009,
  });
}
/** @param p - Validated configuration. @returns Shared physical layout.
 * X runs across the desk. The operator stands at +Z looking towards -Z.
 * The centre assembly also works alone; no invisible wings need reserving. */
export function design(p: ConsoleControls): Draft {
  const d = new Draft(),
    tilt = (p.tilt * Math.PI) / 180,
    sweep = (p.sweep * Math.PI) / 180;
  const s = Math.sin(tilt),
    c = Math.cos(tilt),
    t = Math.tan(sweep / 2);
  const back = -0.11; // recenter the operating footprint about the floor datum.
  const count = 2 + Number(p.left) + Number(p.right);
  const half = p.fascia / 2;
  // In plan, adjoining half-spans change by depth × tan(bend/2). This
  // intersection is exact at front, back and all reclined screen heights.
  const low = half * s,
    lipY = p.height - half * c;
  for (const side of [-1, 0, 1] as const) {
    if ((side < 0 && !p.left) || (side > 0 && !p.right)) continue;
    const width = side === 0 ? p.spine : p.wing,
      angle = -side * sweep;
    const axis = frame(
      [
        (side * (p.spine + p.wing * Math.cos(sweep))) / 2,
        0,
        back + (Math.abs(side) * p.wing * Math.sin(sweep)) / 2,
      ],
      angle,
    );
    const name = side < 0 ? "left" : side > 0 ? "right" : "centre";
    const heading = d.part(name, "console", "bank", axis);
    const left = side > 0 || (!side && p.left) ? t : 0,
      right = side < 0 || (!side && p.right) ? -t : 0;
    // Use the fascia's front face as datum. Rear stock lies at negative Z
    // in the tilted frame; the mitre offsets are measured from this face.
    const bend = d.part(name + ".face", heading, "bank", frame([0, p.height, 0], 0, tilt));
    // For stock centred behind the datum, recentre and resize the nominal
    // span by its two signed edge shifts before cutting the eight corners.
    const shift = (-p.depth * c) / 2;
    const envelope = width + (right - left) * shift;
    const coreX = ((right + left) * shift) / 2;
    d.add(
      bend,
      "case",
      "casing",
      "shell",
      [coreX, 0, -p.depth / 2],
      [envelope, p.fascia, p.depth],
      { solid: true, mitre: { left, right, tilt } },
    );
    // Reserve maximum intrusion at the lower edge for a rectangular inset.
    // A further 12 mm gap covers the projected plate thickness at sharp bends.
    const safe = width + (right - left) * (low + 0.012);
    const cx = ((left + right) * (low + 0.012)) / 2,
      w = safe * (1 - 2 * p.bezel),
      h = p.fascia * (1 - 2 * p.bezel);
    const plate = d.add(bend, "faceplate", "plate", "well", [cx, 0, 0.006], [w, h, 0.012], {
      bevel: 0.014,
    });
    instruments(d, p, plate, w, h, side, 0.006);
    if (p.rivets)
      for (const u of [-1, 1])
        for (const v of [-1, 1])
          d.add(
            plate,
            "rivet." + String(u) + "." + String(v),
            "fastener",
            "chrome",
            [u * (w / 2 - 0.015), v * (h / 2 - 0.015), 0.008],
            [0.012, 0.012, 0.004],
            { round: true, through: 0 },
          );
    // Exposed back with a flush inset, indexed vents and wide structural trim.
    const rear = d.add(bend, "rear", "plate", "frame", [cx, 0, -p.depth - 0.005], [w, h, 0.01], {
      bevel: 0.012,
    });
    for (let i = 0; i < p.slots; i++)
      d.add(
        rear,
        "vent" + String(i),
        "louver",
        "well",
        [offset(i, p.slots) * w * 0.73, 0, -0.01],
        [Math.min(0.034, (w * 0.39) / p.slots), h * 0.61, 0.01],
        { through: 1 },
      );
    // Thick, steeply raked cases need a matching deeper bearer. Its lower
    // face always clears the most rearward corner by at least four millimetres.
    const drop = Math.max(0.076, p.depth * s + 0.004),
      reach = p.ledge;
    const deckZ = low + (reach - p.depth * c) / 2;
    // The horizontal ledge begins at the rear projection of the lower
    // fascia edge, with top exactly touching the front edge. Extend its
    // back strip upward into the casing rather than leaving a floating join.
    const sillW = width + (right - left) * deckZ;
    d.add(
      heading,
      "ledge",
      "sill",
      "frame",
      [((left + right) * deckZ) / 2, lipY - drop / 2, deckZ],
      [sillW, drop, reach + p.depth * c],
      { solid: true, mitre: { left, right, tilt: 0 } },
    );
    const margin = width + (right - left) * (low + reach),
      x0 = ((left + right) * (low + reach)) / 2;
    const narrow = Math.max(0.036, margin * 0.74);
    if (p.trim)
      for (const sign of [-1, 1])
        d.add(
          heading,
          "band" + String(sign),
          "lip",
          "shell",
          [x0 + sign * margin * 0.305, lipY - drop * 0.47, low + reach + 0.002],
          [0.27 * margin, drop * 0.16, 0.004],
          { through: 1 },
        );
    if (side && p.toggles) {
      const strip = d.add(
        heading,
        "keybed",
        "rack",
        "shell",
        [x0, lipY + 0.004, low + 0.63 * reach],
        [narrow, 0.008, 0.57 * reach],
        { through: 1 },
      );
      for (let i = 0; i < p.toggles; i++)
        d.add(
          strip,
          "switch" + String(i),
          "button",
          i % 3 ? "well" : "red",
          [offset(i, p.toggles) * narrow * 0.91, 0.011, 0],
          [(narrow * 0.55) / p.toggles, 0.014, 0.24 * reach],
          { through: 0, bevel: 0.003 },
        );
    }
    if (side)
      leg(
        d,
        p,
        name + ".leg",
        axis,
        side * p.wing * 0.12,
        lipY - drop,
        low - p.depth * c * 0.33,
        count,
      );
    else
      for (const hand of [-1, 1])
        leg(
          d,
          p,
          "inner" + String(hand),
          axis,
          hand * 0.28 * safe,
          lipY - drop,
          low - p.depth * c * 0.33,
          count,
        );
  }
  if (p.drum) {
    // A transverse stepped instrument on a neck intersecting the upper
    // housing. Collar and caps share an axle, avoiding angular drift when
    // drum diameter changes. The red band is a separate emissive surface.
    const r = p.radius,
      Y = p.height + half * c,
      Z = back - half * s;
    const zMount = Z - p.depth * c * 0.7;
    d.add("console", "neck", "post", "frame", [0, Y - 0.056, zMount], [0.135, 0.22, 0.116], {
      solid: true,
    });
    const hub = d.part(
      "drum",
      "console",
      "instrument",
      frame([0, Y + r * 0.58, zMount - r * 0.31], Math.PI / 2),
    );
    /** @param name - Axial feature. @param role - Ownership class.
     * @param paint - Finish. @param centre - Position in radii from drum centre.
     * @param length - Axial depth in radii. @param scale - Diameter multiplier.
     * @param detail - Last detail preserving the component. */
    const barrel = (
      name: string,
      role: "hood" | "collar" | "band" | "cap",
      paint: Paint,
      centre: number,
      length: number,
      scale: number,
      detail: 0 | 1 | 2 = 2,
    ) => {
      d.add(
        hub,
        name,
        role,
        paint,
        [0, 0, centre * r],
        [scale * 2 * r, scale * 2 * r, r * length],
        { round: true, through: detail, ...(name === "barrel" ? { solid: true } : {}) },
      );
    };
    barrel("barrel", "hood", "frame", 0, 1.75, 1);
    barrel("rim", "band", "red", 0.38, 0.17, 1.035);
    barrel("edge", "collar", "well", -0.72, 0.12, 1.055, 1);
    for (const k of [-1, 1]) {
      barrel("lip" + String(k), "collar", "shell", k * 0.97, 0.19, 0.89);
      barrel("cover" + String(k), "cap", "frame", k * 1.21, 0.29, 0.68);
      barrel("spindle" + String(k), "cap", "well", k * 1.56, 0.41, 0.38, 1);
    }
  }
  return d;
}
