import {
  choice,
  colour,
  count,
  dial,
  finishes,
  metres,
  option,
  type Inputs,
} from "../construction/controls";
import { type Fixture, phase, pitch, type V } from "../construction/fixture";
import { register } from "../construction/provider";

const fields = {
  length: metres("Face-to-face length", 2.35, 0.8, 6, 0.05),
  radius: metres("Outside radius", 0.245, 0.075, 0.6, 0.005),
  wall: dial("Wall / radius", 0.13, 0.06, 0.4),
  rear: choice("Negative Z fitting", "bell", "plain", "flange", "cap"),
  front: choice("Positive Z fitting", "flange", "plain", "bell", "cap"),
  rearLip: dial("Rear collar / radius", 1.28, 1.12, 1.62),
  frontLip: dial("Front collar / radius", 1.43, 1.12, 1.62),
  rearBolts: count("Rear bolt count", 6, 0, 16),
  frontBolts: count("Front bolt count", 10, 0, 16),
  clock: dial("Front bolt clock", 0, -180, 180, 1, "°"),
  bands: count("Stiffening ribs", 3, 0, 12),
  ridge: dial("Rib height / radius", 0.08, 0.02, 0.17),
  rise: metres("Space beneath largest collar", 0.09, 0.03, 0.63),
  pads: dial("Support spacing / length", 0.57, 0.41, 0.63),
  keeper: option("Saddle straps"),
  stone: colour("Bearer concrete", 0xb6ad9b),
  ...finishes(0x678481, 0xd3ac6d),
};
/** A single supported length. Face datums carry no connectivity semantics. */
class PipeSectionBuilder {
  readonly fields = fields;
  /** @param f - Asset workspace. @param p - Independently configured ends. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const r = p.radius,
      L = p.length,
      bore = 1 - p.wall;
    const lip = (kind: string, k: number) => (kind === "plain" ? 1 : k);
    const largest = Math.max(lip(p.front, p.frontLip), lip(p.rear, p.rearLip), 1 + p.ridge, 1.1);
    const y = r * (largest + 0.05) + p.rise,
      t = Math.min(L * 0.09, r * 0.31);
    const axis = pitch(Math.PI / 2);
    f.turned("span", "duct", "tube", "body", [0, y, 0], r, L, { turn: axis, bore });
    // An external collar always shares the tube's true through aperture.
    // Open termini expose no disk. Only the explicit blanking cap occludes it.
    for (const sign of [-1, 1]) {
      const front = sign > 0,
        kind = front ? p.front : p.rear;
      const id = front ? "front" : "rear",
        k = front ? p.frontLip : p.rearLip;
      const bolts = front ? p.frontBolts : p.rearBolts,
        face = (sign * L) / 2,
        turn = pitch((sign * Math.PI) / 2);
      const at = (inside: number): V => [0, y, face - sign * inside];
      f.datum(id, at(0), turn);
      if (kind === "plain") continue;
      if (kind === "bell") {
        // The sleeve has a constant through-bore; only the outer wall
        // flares. Start with a small shoulder to avoid a zero-width rim.
        f.turned(id, "bell", "socket", "trim", at(0.82 * t), r * 1.04, 1.64 * t, {
          turn,
          taper: k / 1.04,
          bore: 1 / 1.04,
        });
        f.turned(id, "rim", "lip", "inset", at(0.101 * t), r * (k + 0.049), 0.18 * t, {
          turn,
          bore: (k - 0.025) / (k + 0.049),
          solid: false,
        });
        continue;
      }
      f.turned(id, "flange", "face", "trim", at(t * 0.5), r * k, t, { turn, bore: 1 / k });
      if (kind === "cap")
        f.turned(id, "cap", "blank", "inset", at(0.28 * t), r * bore, 0.56 * t, { turn });
      const rad = (1 + k) * 0.5 * r;
      for (let j = 0; j < bolts; j++) {
        const a = phase(j, bolts) + (front ? (p.clock * Math.PI) / 180 : 0);
        const bolt = Math.min(
          r * (k - 1) * 0.25,
          rad * 0.73 * Math.sin(Math.PI / Math.max(2, bolts)),
        );
        f.turned(
          id,
          "bolt",
          j,
          "inset",
          [rad * Math.cos(a), y + rad * Math.sin(a), face + sign * t * 0.11],
          bolt,
          t * 0.22,
          { shape: "hex", turn, through: 1 },
        );
      }
    }
    const span = L * p.pads,
      width = Math.min(0.17 * L, 0.76 * r);
    for (const sign of [-1, 1]) {
      const z = sign * span * 0.5,
        id = sign > 0 ? "ahead" : "behind";
      f.foot(id, [0, 0, z]);
      const support = y - r * 0.985;
      f.piece(id, "foot", "block", "stone", [0, support * 0.5, z], [r * 2.26, support, width]);
      if (p.keeper)
        f.turned(id, "strap", "band", "inset", [0, y, z], r * 1.075, width * 0.62, {
          turn: axis,
          bore: 1 / 1.075,
          through: 1,
        });
    }
    for (let i = 0; i < p.bands; i++) {
      const pitchZ = (span - width) / (p.bands + 1),
        z = pitchZ * (i - (p.bands - 1) / 2);
      f.turned(
        "span",
        "rib",
        i,
        "trim",
        [0, y, z],
        r * (1 + p.ridge),
        Math.min(t * 0.46, pitchZ * 0.55),
        { bore: 1 / (1 + p.ridge), turn: axis, through: 1 },
      );
    }
  }
}
export default register(new PipeSectionBuilder(), {
  id: "pipe-section",
  name: "Pipe section",
  category: "Service stock",
  kg: 78,
  description:
    "Through-bored shell with independent end collars, blank plates and support saddles.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Pier span", "Open bell and bolted face on two concrete saddles.", {}],
    [
      "Kiln clay",
      "Slim coated span with one simple flared joint.",
      {
        front: "plain",
        rear: "bell",
        length: 1.4,
        radius: 0.17,
        bands: 0,
        keeper: false,
        body: 0xb96c46,
        trim: 0x8e4937,
        gloss: 0.16,
        wear: 0.78,
      },
    ],
    [
      "Cold return",
      "A closed rear and close-spaced bands.",
      {
        front: "flange",
        rear: "cap",
        length: 3,
        radius: 0.39,
        frontBolts: 14,
        rearBolts: 12,
        bands: 8,
        body: 0xb3c9cf,
        trim: 0x518794,
      },
    ],
    [
      "Dock blank",
      "Single capped termination with a wider orange face.",
      {
        front: "cap",
        frontLip: 1.58,
        rear: "plain",
        length: 1.95,
        radius: 0.32,
        clock: 12,
        frontBolts: 8,
        bands: 2,
        body: 0x344951,
        trim: 0xd8783f,
        wear: 0.71,
      },
    ],
  ],
});
