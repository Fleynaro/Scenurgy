import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { dial, panelFrame } from "../../../shared/instrument-face";
import type { Vec3 } from "@scenurgy/contracts";
import type { Eta2Controls } from "../parameters";
import { add, mul, up, type Put } from "../surfaces";
import type { Refinement } from "./controls";

/** @param fit - Seat track offset, specified in millimetres.
 * @returns Cushion contact, pilot sightline and unobstructed boarding point
 * before ship scaling. These positions are deliberately independent of LOD. */
export function pilotFrame(fit: Refinement) {
  const slide = fit.seatSlide / 1000;
  const seat: Vec3 = [0, 0.795, -1.025 + slide],
    eye: Vec3 = [0, 1.38, -0.975 + slide],
    entry: Vec3 = [0, 1.58, -0.68];
  return { slide, seat, eye, entry };
}

/** @param p - Interior cut switches. @param fit - Independent mechanical settings.
 * @param quality - Near instrument density; never moves a seat or hinge.
 * @param put - Occurrence sink. The fixed floor and the moving seat are different
 * components; translating the seat must not drag the fuselage panels with it. */
export function pilotDeck(
  p: Eta2Controls,
  fit: Refinement,
  put: Put,
  quality: GalleryGeometryQuality = "standard",
) {
  const { slide, seat } = pilotFrame(fit);
  const fine = quality === "ultra",
    sculpt = fine || quality === "high";
  put("well", "well", "capsule", [0, 0.634, -0.809], "shadow", (s) => {
    s.box([0, 0.61, -0.902], [0.816, 0.048, 1.223]);
    s.box([0, 1.019, -1.59], [0.908, 0.862, 0.082]);
    for (const k of [-1, 1]) s.box([k * 0.446, 0.811, -0.926], [0.112, 0.396, 1.144]);
    s.box([0, 0.702, -0.258], [0.753, 0.15, 0.096]);
  });
  if (!p.upholstery) return;
  // Backrest pitch follows the rail. Each horizontal roll projects out of
  // a continuous cushion, leaving a readable seam rather than a black decal.
  const back = (y: number, dz = 0): Vec3 => [0, y, -1.29 - (y - 0.795) * 0.198 + slide + dz],
    pitch = -Math.atan(0.198);
  put("seat", "seat", "well", seat, "upholstery", (s) => {
    s.box(add(seat, [0, -0.051, 0]), [0.467, 0.102, 0.487]);
    s.box(back(1.064), [0.45, 0.56, 0.097], pitch);
  });
  put("seat.chassis", "mounting", "seat", back(1.14, -0.059), "shadow", (s) => {
    s.box(add(seat, [0, -0.132, 0]), [0.534, 0.098, 0.532]);
    s.box(back(1.146, -0.064), [0.505, 0.77, 0.095], pitch);
    for (const k of [-1, 1]) {
      s.box(add(back(1.068, 0.026), [k * 0.253, 0, 0]), [0.062, 0.666, 0.163], pitch);
      s.box(add(seat, [k * 0.258, -0.013, 0]), [0.057, 0.13, 0.496]);
    }
  });
  for (let i = 0; i < fit.seatRibs; i++) {
    const step = 0.516 / fit.seatRibs,
      y = 0.807 + step * (i + 0.5),
      c = back(y, 0.056);
    put(
      "seat.rib" + String(i),
      "rib",
      "seat",
      c,
      "upholstery",
      (s) => {
        // Chamfered leading corners catch moving light independently. The
        // common cushion underneath closes the small gaps between bolsters.
        const edge = (v: number, h: number): Vec3 => back(y + step * v, h);
        for (const [low, high, a, b] of [
          [-0.425, -0.262, 0.043, 0.071],
          [-0.262, 0.262, 0.071, 0.071],
          [0.262, 0.425, 0.071, 0.043],
        ] as const) {
          const u = edge(low, a),
            v = edge(high, b);
          s.sheet(
            [0, 0, 1],
            add(u, [-0.22, 0, 0]),
            add(u, [0.22, 0, 0]),
            add(v, [0.22, 0, 0]),
            add(v, [-0.22, 0, 0]),
          );
        }
      },
      1,
    );
  }
  put(
    "seat.head",
    "headrest",
    "seat",
    back(1.442, 0.021),
    "joint",
    (s) => {
      s.box(back(1.442, 0.021), [0.358, 0.203, 0.131], pitch);
      for (const k of [-1, 1])
        s.box(add(back(1.437, 0.045), [k * 0.198, 0, 0]), [0.055, 0.181, 0.152], pitch);
    },
    1,
  );
  put(
    "seat.head.slots",
    "vent",
    "seat.head",
    back(1.446, 0.09),
    "shadow",
    (s) => {
      for (let j = -2; j <= 2; j++)
        s.box(back(1.442 + 0.028 * j, 0.089), [0.29, 0.014, 0.009], pitch);
    },
    0,
  );
  for (const k of [-1, 1]) {
    const id = k < 0 ? "well.left" : "well.right",
      grip: Vec3 = [(k * fit.gripSpacing) / 2000, 1.02, -0.563],
      foot: Vec3 = [k * 0.129, 0.72, -0.351],
      bank: Vec3 = [k * 0.428, 1.012, -0.787];
    // Each press is borne by the inboard edge of its own console.
    // A clear corridor runs between the badges, beside the octagonal
    // windshield. No emissive surface is introduced if lamps are absent.
    const centre: Vec3 = [k * 0.304, 1.127, -0.372];
    const face = panelFrame(centre, add(centre, [-k * 0.012, 0.018, -0.032]));
    // The replacement deck supplies independent glass. Omitting the obsolete
    // dial here prevents its shared metal casting from covering the live face.
    const readout = sculpt && !fit.replacementDeck
      ? dial(
          centre,
          face.at(0, 0, 0.022),
          0.078,
          k < 0 ? 0.74 : 0.34,
          fine ? 32 : 16,
          k < 0 ? "ladder" : "levels",
        )
      : undefined;
    put(
      id,
      "console",
      "well",
      bank,
      "joint",
      (s) => {
        s.box(bank, [0.162, 0.129, 0.746]);
        s.box(add(bank, [k * 0.036, 0.123, -0.105]), [0.098, 0.114, 0.511]);
        if (readout) {
          const heel = face.at(0, 0, -0.048);
          s.tube(add(bank, [-k * 0.022, 0, 0.297]), heel, 0.042, 0.034, fine ? 18 : 10);
          s.tube(heel, centre, 0.045, 0.081, fine ? 32 : 16);
          readout.casing(s);
          // Machined indices belong to the housing, not to the
          // optional emitter. They still catch ambient light when off.
          readout.scale(s);
          for (let i = 0; i < 3; i++) {
            const z = 0.24 - 0.214 * i;
            for (const side of [-1, 1])
              s.box(add(bank, [-k * 0.022, 0.079, z + side * 0.082]), [0.104, 0.009, 0.008]);
          }
        }
      },
      1,
    );
    put(
      id + ".instruments",
      "panel",
      id,
      add(bank, [0, 0.068, 0]),
      "shadow",
      (s) => {
        for (let i = 0; i < 3; i++)
          s.box(add(bank, [-k * 0.022, 0.068, 0.24 - 0.214 * i]), [0.103, 0.019, 0.178]);
        if (readout) {
          readout.plate(s);
          if (fine)
            for (const side of [-1, 1]) {
              const start = face.at(0.061 * side, 0.024, 0.018);
              s.tube(start, face.at(0.061 * side, 0.024, 0.023), 0.0039, 0.0035, 8);
            }
        }
      },
      1,
    );
    put(
      id + ".pedal",
      "mounting",
      "well",
      foot,
      "metal",
      (s) => {
        s.box(foot, [0.175, 0.151, 0.037], 0.328);
        s.box(add(foot, [0, -0.057, -0.052]), [0.084, 0.077, 0.095]);
      },
      1,
    );
    put(
      id + ".pedal.tread",
      "rib",
      id + ".pedal",
      foot,
      "shadow",
      (s) => {
        for (let i = -2; i <= 2; i++)
          s.box(add(foot, [0, 0.024 * i, 0.008 * i - 0.022]), [0.149, 0.011, 0.011], 0.328);
      },
      0,
    );
    // A yoke is an open rectangular loop. The two controls retain separate
    // pick ranges even when material batching puts them in one draw.
    put(
      id + ".grip",
      "mounting",
      id,
      grip,
      "shadow",
      (s) => {
        s.tube(
          add(grip, [k * 0.04, -0.303, 0.073]),
          add(grip, [0, -0.086, 0]),
          0.032,
          0.019,
          s.n(fine ? 22 : sculpt ? 14 : quality === "eco" ? 6 : 9, 5, 4),
        );
        for (const side of [-1, 1]) {
          s.box(add(grip, [0, 0.087 * side, 0]), [0.133, 0.026, 0.039]);
          s.box(add(grip, [0.054 * side, 0, 0]), [0.025, 0.162, 0.036]);
          if (sculpt) {
            // A rounded palm rest wraps the square structural spar.
            const at = (y: number) => add(grip, [0.054 * side, y, -0.009]);
            s.tube(at(-0.078), at(0.078), 0.017, 0.017, fine ? 18 : 10);
            if (fine)
              for (let i = -2; i <= 2; i++)
                s.tube(at(i * 0.024 - 0.003), at(i * 0.024 + 0.003), 0.0188, 0.0188, 14);
          }
        }
      },
      1,
    );
    put(
      id + ".gripTrim",
      "panel",
      id + ".grip",
      add(grip, mul(up, 0.092)),
      "metal",
      (s) => {
        s.box(add(grip, [0, 0.092, 0.003]), [0.079, 0.019, 0.043]);
        s.box(add(bank, [-k * 0.068, 0.045, -0.08]), [0.02, 0.055, 0.594]);
        if (sculpt) {
          for (const side of [-1, 1]) {
            const at = (dz: number) => add(grip, [side * 0.053, 0.087, dz]);
            s.tube(at(-0.018), at(-0.025), 0.011, 0.008, fine ? 14 : 8);
          }
        }
      },
      0,
    );
    put(
      id + ".seatTrim",
      "rib",
      "seat.chassis",
      add(seat, [k * 0.259, 0.016, 0]),
      "mark",
      (s) => {
        s.box(add(seat, [k * 0.259, 0.056, 0]), [0.018, 0.013, 0.421]);
        s.box(add(back(1.09, 0.112), [k * 0.254, 0, 0]), [0.021, 0.574, 0.015], pitch);
      },
      1,
    );
    if (p.lights)
      put(
        id + ".lamps",
        "display",
        id,
        bank,
        "lamp",
        (s) => {
          for (let i = 0; i < 3; i++)
            for (const j of [-1, 1])
              s.box(add(bank, [-k * 0.029, 0.081, 0.264 - 0.214 * i + j * 0.039]), [
                i === 1 ? 0.074 : 0.041,
                0.01,
                0.023,
              ]);
          s.box(add(grip, [-k * 0.047, 0.102, 0]), [0.024, 0.016, 0.023]);
          if (readout) {
            readout.light(s);
            if (fine)
              for (let i = 0; i < 3; i++)
                for (let j = -1; j <= 1; j++)
                  s.box(
                    add(bank, [-k * 0.031 + j * 0.016, 0.079, 0.184 - i * 0.214]),
                    [0.009, 0.005, 0.013],
                  );
          }
        },
        0,
      );
  }
}
