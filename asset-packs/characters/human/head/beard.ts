import type { Draft, Mesh, V } from "../mesh";
import { point } from "./expression";
import { type Face, type Level, bell, mix, ramp } from "./frame";

/** Reuse the same haircuts over an independently rigged chin.
 * @param u - Signed face coordinate. @param y - Height in the cut chart.
 * @param lod - Requested skin representation.
 * @returns Native follicle in local mm plus actual expression travel, metres. */
export type HairRoot = (
  u: number,
  y: number,
  lod: Level,
) => { at: V; motion: Readonly<Record<string, V>> };

/**
 * @param f - Hair pigment and the underlying skin swatch.
 * @param close - True for the premixed short stubble finish.
 * @returns A per-vertex tint function, sharing three channel factors
 * across the entire surface. At a very short root the underlying skin
 * shows through. Simulate diminishing coverage by approaching its colour
 * in linear space while retaining one opaque, independently pickable slot.
 */
function pigment(f: Face, close: boolean) {
  /** @param shift - Packed RGB8 channel offset. @returns Relative linear
   * multiplier from the selected paint back to the skin. The 14 byte
   * offset approximates the 0.055 sRGB toe and bounds the black endpoint. */
  function channel(shift: number): number {
    const skin = (f.p.skinColor >> shift) & 255;
    const hair = (f.p.hairColor >> shift) & 255;
    // Cap the relative gain for very dark hair. A black dye has
    // no reflected colour to recover from an arbitrarily high gain.
    // Thirty is the artistic cutoff of roughly five exposure stops.
    const base = close ? mix(skin, hair, 0.42) : hair;
    return Math.min(30, ((skin + 14) / (base + 14)) ** 2.4);
  }
  const r = channel(16),
    g = channel(8),
    b = channel(0);
  /** @param phase - Deterministic strand angle, radians.
   * @param density - Local growth from the boundary to the interior.
   * @returns Tint with a low-contrast, mottled shadow for clipped hairs. */
  return (phase: number, density: number): V => {
    const grain = Math.sin(phase) + 0.46 * Math.cos(phase * 1.83);
    if (!close) {
      // A short transition extends roughly one sampling interval
      // into the beard. Pigment then dominates across the full bulk.
      const value = (0.78 + 0.18 * density) * (1 + 0.13 * grain);
      const skin = (0.54 + 0.12 * grain) * (1 - density) ** 6;
      return [mix(value, r, skin), mix(value, g, skin), mix(value, b, skin)];
    }
    const amount = density * (0.58 + 0.08 * grain);
    return [mix(r, 1, amount), mix(g, 1, amount), mix(b, 1, amount)];
  };
}

/**
 * @param m - Keratin stream.
 * @param f - Shared jaw and lip landmarks.
 * @param lod - Requested representation.
 * @param bind - Optional native skin registration.
 * A circular sweep on the face chart gives more samples at the turn of
 * the jaw than a uniform X grid. Rows run from the free tips up to the
 * cheek. The outer row follows the sideburn instead of stopping abruptly
 * at the cheekbone. All distances below use the 230 mm sculpt.
 */
function chin(m: Mesh, f: Face, lod: Level, bind?: HairRoot): void {
  const p = f.p,
    cut = p.beard;
  const close = cut === "stubble",
    short = cut === "boxed" || cut === "chinstrap",
    pointed = cut === "pointed",
    goatee = cut === "goatee";
  // Length ranges distinguish a few days' growth, a trimmed band, a
  // short boxed cut and the longer free tip of a pointed or full beard.
  const length = close
    ? 1
    : short
      ? 3 + 11 * p.beardLength
      : 6 + (pointed ? 59 : 32) * p.beardLength;
  const count = ([48, 32, 20] as const)[lod];
  const dye = pigment(f, close);
  /** @param t - Signed jaw fraction. @returns Face chart position.
   * The narrower goatee remains inside the corners of a broad mouth. */
  function chart(t: number): number {
    return goatee ? (f.lips + 6) * t : 70 * Math.sin(1.43 * t);
  }
  /** @param t - Signed jaw fraction. @param v - Free tip to cheek.
   * @returns Outer surface position. A second patch reuses its lower
   * boundary and closes the gap under the chin. */
  function sample(t: number, v: number) {
    const u = chart(t),
      a = Math.abs(u),
      x = Math.abs(t);
    // A narrow tuft below the lower lip is separated by two hollows
    // from the hair which climbs past the corners of the mouth.
    const lip = f.mouth - 14 + 4 * bell(a, 8) - 3 * bell(a - 13, 7) + 17 * ramp((a - 13) / 22);
    const cheek = lip + (short ? 12 : 21) * ramp((a - 32) / 34) + 51 * ramp((x - 0.68) / 0.32);
    const strap = 16 + 23 * x * x + 66 * x ** 6;
    const rim = cut === "chinstrap" ? strap : goatee ? lip - 8 * x ** 3 : cheek;
    const noise = Math.sin(46 * t + 1.7 * v) + 0.55 * Math.cos(73 * t + 4 * v);
    // Broader jaw sections at 9–13 mm provide a rounded free end
    // before the fibres fall past the chin. Stubble hugs the skin.
    const start = (close ? 3 : 10) + (goatee ? 1 : 34) * x * x;
    // Reduce the surface tilt of very short clipped hairs. A long
    // beard can stand proud at the jaw, stubble follows its skin.
    const y = mix(start, rim + (close ? 0.32 : 0.98) * noise, v);
    const follicle = bind?.(u, y, lod);
    const [sx, , sz] = follicle?.at ?? f.skin(u, y);
    const rise = ramp((1 - v) * 4) * ramp((1 - x) * 10);
    const tip = pointed ? bell(x, 0.39) : 1 - 0.66 * x * x;
    const growth = length * tip * (1 - v) ** 1.62 * rise * (1 + 0.065 * noise);
    // Preserve jaw breadth beneath the chin while letting the very
    // end of the pointed style gather toward the midline.
    const fall = (close ? 0 : 8) * (1 - v) * rise + growth;
    const pile =
      0.68 + ([0, 0.34, 1.2] as const)[lod] + rise * (close ? 0.77 : 3.4 + 0.22 * growth);
    const span = 1 - (pointed ? 0.42 : close ? 0 : 0.11) * (1 - v) ** 2 * tip;
    const at: V = [
      span * sx + t * pile,
      (follicle?.at[1] ?? y) - fall,
      sz + pile * (1 - 0.65 * x * x),
    ];
    return { at, motion: follicle?.motion };
  }
  m.grid(count, ([10, 7, 5] as const)[lod], (s, v) => {
    const t = 2 * s - 1;
    const density = ramp((1 - v) * (close ? 2.2 : 3.0)) * ramp((1 - Math.abs(t)) * 9);
    const { at, motion } = sample(t, v);
    const colour = dye(67 * t + 4 * v * t + Math.sin(13 * v), density);
    return motion
      ? m.vertex(f.pos(at), "head", motion, colour)
      : point(m, f, at, chart(t), {}, colour);
  });
  // Sweep backward and upward to an interior jaw station. Scaling
  // the entire return toward the centre prevents stray exposed
  // triangles at the back of a narrow mandible. Reverse its winding
  // because +X crossed with -Z would otherwise face up into the face.
  m.grid(
    count,
    ([3, 2, 1] as const)[lod],
    (s, v) => {
      const t = 2 * s - 1,
        {
          at: [x, y, z],
          motion,
        } = sample(t, 0);
      const depth = goatee ? 59 : 43 - 45 * t * t;
      const sink = 12 + (goatee ? 4 : 39) * t * t;
      const at: V = [x * (1 - 0.25 * v), mix(y, sink, v * v), mix(z, depth, v)];
      return motion
        ? m.vertex(f.pos(at), "head", motion, dye(67 * t, 1 - v))
        : point(m, f, at, chart(t), {}, dye(67 * t, 1 - v));
    },
    false,
    true,
  );
}

/**
 * @param m - Facial hair batch.
 * @param f - Portrait frame.
 * @param lod - Requested sampling density.
 * @param style - Resolved upper-lip style, independent of the jaw.
 * @param bind - Optional native skin registration.
 * Both halves slope out from the philtrum and taper at the corners.
 * The shared lip field carries the hair along in smiles and puckers.
 */
function moustache(m: Mesh, f: Face, lod: Level, style: string, bind?: HairRoot): void {
  const close = style === "stubble",
    thin = style === "pencil",
    broad = style === "walrus";
  const curl = style === "handlebar",
    down = style === "horseshoe";
  const length = close ? 0 : f.p.beardLength;
  const dye = pigment(f, close);
  // A chevron just covers the lip corners. A handlebar extends far
  // enough to curl up in front of the cheeks. A pencil stays shorter.
  const reach = f.lips + (curl ? 13 + 9 * length : thin ? 2 : 7 + 4 * length);
  const width = thin ? 2.7 + 1.6 * length : broad ? 12 + 4 * length : 8.8 + 3 * length;
  m.grid(([40, 26, 16] as const)[lod], ([5, 4, 3] as const)[lod], (s, v) => {
    const t = 2 * s - 1,
      a = Math.abs(t);
    const corner = down ? ramp((a - 0.57) / 0.43) : ramp((a - 0.42) / 0.58),
      end = ramp((a - 0.72) / 0.28);
    // The end of a horseshoe falls beyond the corner. Only the
    // distal quarter of the waxed style turns upwards.
    const bend = (curl ? 25 * end : 0) - (down ? 31 + 7 * length : thin ? 6 : 12) * corner;
    const edge = f.mouth + 6.5 + 1.7 * f.p.lipVolume + bend - (broad ? 5 : 0);
    const notch = 1 - 0.42 * bell(t, 0.12);
    const taper = 1 - (down ? 0.31 : 0.92) * end;
    const phase = 71 * s + 5 * v * t;
    const y = edge + width * notch * taper * v + 0.39 * Math.sin(phase);
    // Shift the tips laterally about four millimetres so the
    // filaments comb outwards instead of hanging straight down.
    // As the horseshoe bends down the transverse direction turns
    // from +Y into ±X. Carry the full width around that bend.
    const comb = down
      ? mix(4.6 * (1 - v), 11 * (v - 0.5), ramp((a - 0.46) / 0.24))
      : 4.6 * (1 - v) * (1 - end);
    const u = t * (reach + comb);
    const follicle = bind?.(u, y, lod);
    const [x, , z] = follicle?.at ?? f.skin(u, y);
    const density = (1 - v * v) * notch * taper;
    const pile = 0.81 + (close ? 0.68 : thin ? 1.5 : 3.2 + 3.6 * length) * density;
    // Tangent extension keeps waxed ends free of the cheeks.
    const tuft = curl ? 13 * end : 0;
    if (follicle)
      return m.vertex(
        f.pos([x, follicle.at[1], z + pile + tuft]),
        "head",
        follicle.motion,
        dye(phase, density * (close ? ramp(v / 0.38) : 1)),
      );
    return point(
      m,
      f,
      [x, y, z + pile + tuft],
      u,
      { lip: 1, seal: 0.62 * (1 - v) },
      // Soften both boundaries. On clipped stubble the lower edge
      // also fades into skin instead of outlining the upper lip.
      dye(phase, density * (close ? ramp(v / 0.38) : 1)),
    );
  });
}

/**
 * @param d - Current construction.
 * @param f - Face landmarks and independent grooming choices.
 * @param bind - Optional native skin registration.
 * Preserve the common legacy pairings under auto. Explicitly selecting
 * a style or its omission takes precedence, even on a bare jaw. A lone
 * moustache from the original beard selector is still a valid recipe.
 */
export function facialHair(d: Draft, f: Face, bind?: HairRoot): void {
  const { beard, moustache: choice } = f.p;
  if (beard !== "none" && beard !== "moustache") {
    const paint = beard === "stubble" ? "stubble" : "hair";
    d.part(
      "beard",
      "facialHair",
      "head",
      f.pos(bind?.(0, 15, 0).at ?? f.skin(0, 15)),
      paint,
      2,
      (m, lod) => {
        chin(m, f, lod, bind);
      },
    );
  }
  const paired =
    beard === "none" || beard === "chinstrap"
      ? "none"
      : beard === "stubble"
        ? "stubble"
        : "chevron";
  const style = choice === "auto" ? paired : choice;
  if (style === "none") return;
  const paint = style === "stubble" ? "stubble" : "hair";
  d.part(
    "moustache",
    "facialHair",
    "head",
    f.pos(bind?.(0, f.mouth + 11, 0).at ?? f.skin(0, f.mouth + 11)),
    paint,
    2,
    (m, lod) => {
      moustache(m, f, lod, style, bind);
    },
  );
}
