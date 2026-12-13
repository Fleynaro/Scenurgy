import { model } from "../model";
import { arc, block, mapProfile, slab, type Point, type Profile } from "../../shared/profiles";
import { inFrame, plan, side, strut } from "../geometry";
import { instruments } from "../instruments";

/** One deck assembly, open on both long sides. The two terminal chairs have
 * distinct deck shoes; turning one off removes its whole support and optics.
 * Long axis +Z, port and starboard operators look toward the centre line. */
export const table = model(
  "tactical-table",
  "Tactical table",
  "Split worktop with bilateral readouts, two independently selectable seats and curved supports.",
  [4.1, 1.32, 3.5],
  {
    shell: 0x44515d,
    shadow: 0x1a2332,
    trim: 0x929797,
    cushion: 0x303d49,
    warm: 0xffebbf,
    blue: 0x4966c7,
    mark: 0x4ec792,
  },
  {
    desk: [0.587, 0.538, 0.642, 0.001, "Work surface elevation"],
    span: [0.19, 0.16, 0.222, 0.001, "Leaf half-span"],
    shoulder: [0.313, 0.23, 0.351, 0.001, "End taper station"],
    thickness: [0.074, 0.047, 0.108, 0.001, "Leaf thickness"],
    rail: [0.036, 0.026, 0.052, 0.001, "Spine half-width"],
    panels: [3, 1, 5, 1, "Display bays per side"],
    tilt: [0.047, 0.026, 0.064, 0.001, "Instrument rake"],
    meters: [0.177, 0.119, 0.218, 0.001, "Panel height"],
    traces: [4, 1, 8, 1, "Signal traces"],
    keys: [6, 2, 9, 1, "Keys per row"],
    vents: [5, 0, 9, 1, "End grille slots"],
    leftSeat: [true, "Port seat"],
    rightSeat: [true, "Starboard seat"],
    clearance: [0.33, 0.315, 0.365, 0.001, "Seat back offset"],
    rise: [0.353, 0.32, 0.393, 0.001, "Cushion elevation"],
    ribs: [7, 0, 12, 1, "Foot flutes"],
    markers: [5, 0, 9, 1, "Guide lights"],
    rests: [true, "Arm rails"],
  },
  [
    ["Observation deck", "Bilateral terminals and two curved-foot attendant seats.", {}],
    [
      "Two desks",
      "Flat brass work surfaces on a short unseated table.",
      {
        width: 3.42,
        depth: 2.83,
        span: 0.214,
        leftSeat: false,
        rightSeat: false,
        panels: 2,
        meters: 0.137,
        shell: 0x5a5150,
        trim: 0xbd935a,
        mark: 0xffab32,
        tilt: 0.029,
        keys: 4,
      },
    ],
    [
      "Single operator",
      "Long cyan-green bank with the starboard seat only.",
      {
        depth: 4.21,
        panels: 4,
        vents: 8,
        markers: 3,
        rests: false,
        leftSeat: false,
        blue: 0x364bbb,
        mark: 0x26edd7,
        shell: 0x536374,
        clearance: 0.354,
        span: 0.206,
        ribs: 9,
      },
    ],
  ],
  (d, p) => {
    const h = p.desk,
      w = p.span,
      t = p.thickness,
      a = p.shoulder;
    // The keel is a short central plinth, not one large collision box spanning
    // the two places meant for the operators' legs. Its wings overhang the base.
    d.add("plinth", "plinth", "shadow", block(0, 0.029, 0, 0.156, 0.058, 0.484, 0.419), {
      solid: true,
      foot: [0, 0, 214],
    });
    d.add(
      "keel",
      "support",
      "shell",
      side(
        [
          [-0.325, h - t],
          [0.325, h - t],
          [0.221, 0.03],
          [-0.221, 0.03],
        ],
        -0.062,
        0.062,
      ),
      { solid: true },
    );
    d.add("beam", "plate", "shadow", block(0, h - t - 0.019, 0, 0.211, 0.059, 0.731, 0.32), {
      solid: true,
    });
    d.add("spine", "rail", "shadow", block(0, h - 0.013, 0, 2 * p.rail, 0.086, 0.997, 0.168), {
      solid: true,
    });
    d.add("spine.inset", "edge", "trim", block(0, h + 0.032, 0, p.rail * 0.648, 0.006, 0.88), {
      last: 1,
    });
    for (const sign of [-1, 1]) {
      const id = sign < 0 ? "port" : "starboard";
      // Modelling one side and reflecting the profile preserves the actual
      // incline; the shared mesh writer computes exterior winding after mirroring.
      const mirror = (shape: Profile) => mapProfile(shape, ([x, y, z]) => [sign * x, y, z]);
      const leaf: Point[] = [
        [0.013, -0.489],
        [w * 0.694, -0.438],
        [w, -a],
        [w, a],
        [w * 0.659, 0.436],
        [0.013, 0.489],
      ];
      d.add(id + ".leaf", "plate", "shell", mirror(plan(leaf, h - t, h)), { solid: true });
      d.add(
        id + ".lip",
        "edge",
        "trim",
        mirror(block(w - 0.008, h - 0.009, 0, 0.018, 0.022, 2 * a)),
        { last: 1 },
      );
      d.add(
        id + ".recess",
        "panel",
        "shadow",
        mirror(block(w - 0.001, h - 0.044, 0, 0.004, 0.022, 1.92 * a)),
        { last: 1 },
      );
      // Accent ribs are aligned with the two tapered ends of the leaf. A
      // separate high band on each end carries short, diffuse guide lights.
      for (const zsign of [-1, 1]) {
        const end = id + (zsign < 0 ? ".aft" : ".fore");
        d.add(
          end + ".panel",
          "apron",
          "shadow",
          mirror(
            plan(
              [
                [0.018, zsign * 0.295],
                [w * 0.528, zsign * 0.339],
                [w * 0.686, zsign * 0.428],
                [0.018, zsign * 0.48],
              ],
              h - 0.0001,
              h + 0.007,
            ),
          ),
          { last: 1 },
        );
        for (let j = 0; j < p.vents; j++) {
          const z = 0.334 + (0.093 * (j + 0.5)) / p.vents;
          d.add(
            end + ".rib" + String(j),
            "slat",
            "trim",
            mirror(
              block(
                (p.rail + w * 0.55) / 2,
                h + 0.009,
                zsign * z,
                w * 0.55 - p.rail,
                0.006,
                0.044 / p.vents,
              ),
            ),
            { last: 0 },
          );
        }
        d.add(
          end + ".light",
          "strip",
          "warm",
          mirror(block(0.038, h - t + 0.004, zsign * 0.446, 0.009, 0.012, 0.057)),
          { last: 1 },
        );
      }

      const inner = p.rail * 0.738,
        outer = inner + p.tilt,
        top = h + p.meters;
      // The sloping display surface joins (outer,h) to (inner,top). Put
      // every bezel and key in this basis rather than retuning Y coordinates
      // separately for each slope. Screen width follows available bay length.
      d.add(
        id + ".rail",
        "housing",
        "shell",
        mirror(
          slab(
            [
              [0, h - 0.015],
              [outer, h],
              [inner, top],
              [0, top],
            ],
            -a * 0.975,
            a * 0.975,
          ),
        ),
        { solid: true },
      );
      const dz = (1.84 * a) / p.panels;
      // Millimetre-scale relief, not full-size risers. The display definition
      // uses a unit-wide face in its own drawing; 0.11 converts its layer
      // thickness to the same fraction of our 4.1 m desk as a 45 cm gauge.
      const normal = Math.hypot(p.meters, p.tilt) / 0.11;
      for (let i = 0; i < p.panels; i++) {
        const center = dz * (i - (p.panels - 1) / 2);
        const display = inFrame(
          [(sign * (inner + outer)) / 2, h + p.meters * 0.5, center],
          [0, 0, -sign * dz * 0.954],
          [-sign * p.tilt * 0.844, p.meters * 0.844, 0],
          [(sign * p.meters) / normal, p.tilt / normal, 0],
        );
        instruments(d, id + ".bay" + String(i), display, p.traces, p.keys, "mark", true);
      }
      if (!(sign < 0 ? p.leftSeat : p.rightSeat)) continue;
      // A quarter arch bends out of each seat back into the floor. Contacts
      // are on the lowest shoe, never in the empty quarter-circle cutout.
      const s = p.clearance,
        rise = p.rise,
        reach = 0.493 - s,
        arch = rise - 0.069,
        r = 0.531;
      const part = id + ".seat";
      d.add(
        part + ".shoe",
        "foot",
        "shadow",
        mirror(block(s + 0.762 * reach, 0.012, 0, 0.494 * reach, 0.024, 0.135, 0.203)),
        { solid: true, foot: [sign * (s + 0.762 * reach), 0, 59] },
      );
      d.add(
        part + ".arch",
        "support",
        "shell",
        mirror(arc("front", [s, 0.017], [reach, arch], [0, Math.PI / 2], r, -0.058, 0.058, 24)),
        { solid: true },
      );
      for (let j = 0; j < p.ribs; j++) {
        const u = ((j + 0.5) * Math.PI) / (2 * p.ribs),
          da = Math.min(0.038, 0.52 / p.ribs);
        d.add(
          part + ".flute" + String(j),
          "rib",
          "trim",
          mirror(
            arc(
              "front",
              [s, 0.017],
              [reach * 1.018, arch * 1.018],
              [u - da, u + da],
              0.966,
              -0.059,
              0.059,
              4,
            ),
          ),
          { last: 0 },
        );
      }
      for (let j = 0; j < p.markers; j++) {
        const dx = s + reach * 0.731,
          dy = ((j + 0.7) * arch * 0.52) / p.markers;
        for (const face of [-1, 1]) {
          d.add(
            part + (face < 0 ? ".rear" : ".front") + String(j),
            "strip",
            "warm",
            mirror(block(dx, dy + 0.019, face * 0.059, 0.022, (0.196 * arch) / p.markers, 0.006)),
            { last: 1 },
          );
        }
      }
      d.add(
        part + ".frame",
        "plate",
        "shell",
        mirror(block(s - 0.046, rise - 0.061, 0, 0.149, 0.065, 0.174, 0.166)),
        { solid: true },
      );
      d.add(
        part + ".squab",
        "pad",
        "cushion",
        mirror(block(s - 0.056, rise - 0.018, 0, 0.118, 0.036, 0.156, 0.216)),
        { solid: true },
      );
      d.add(
        part + ".knee",
        "brace",
        "shadow",
        mirror(strut([s - 0.008, rise - 0.063, 0], [s + 0.63 * reach, 0.016, 0], 0.058, 0.03)),
        { solid: true },
      );
      // The narrow back is a sloped, clipped plate. Its steel edge, padded
      // insert and rear ribs share one coordinate transform and stable IDs.
      const back = (q: Profile) =>
        mapProfile(q, ([z, y, x]) => [sign * (s + x + 0.034 * (y - rise)), y, z]);
      const silhouette: Point[] = [
        [-0.081, rise - 0.021],
        [0.081, rise - 0.021],
        [0.078, 0.871],
        [0.052, 1],
        [-0.052, 1],
        [-0.078, 0.871],
      ];
      d.add(part + ".back", "back", "shell", back(slab(silhouette, -0.009, 0.018)), {
        solid: true,
      });
      d.add(
        part + ".pad",
        "pad",
        "cushion",
        back(block(0, (rise + 0.953) / 2, -0.012, 0.124, 0.933 - rise, 0.014, 0.203)),
      );
      for (let i = 0; i < 3; i++)
        d.add(
          part + ".bar" + String(i),
          "slat",
          "trim",
          back(block(0, 0.491 + i * 0.136, 0.019, 0.131, 0.023, 0.008)),
          { last: 1 },
        );
      if (p.rests)
        for (const face of [-1, 1]) {
          const key = part + (face < 0 ? ".a" : ".b");
          d.add(
            key + ".post",
            "support",
            "shadow",
            mirror(block(s - 0.08, rise + 0.044, face * 0.086, 0.019, 0.129, 0.013)),
            { last: 1 },
          );
          d.add(
            key + ".arm",
            "arm",
            "shell",
            mirror(block(s - 0.05, rise + 0.111, face * 0.086, 0.115, 0.03, 0.021, 0.302)),
            { solid: true },
          );
        }
    }
  },
);
