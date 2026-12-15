import type { Assembly } from "../construction/assembly";
import {
  count,
  finish,
  range,
  stockChoice,
  tint,
  toggle,
  wood,
  type Values,
} from "../construction/inputs";
import { register } from "../construction/provider";
import type { V } from "../construction/frame";

const controls = {
  places: count("Positions on spine", 4, 2, 10),
  vacancy: count("Unoccupied socket, 1-based (0 = none)", 0, 0, 10),
  width: range("Seat width", 0.45, 0.34, 0.74, 0.01, "m"),
  gap: range("Side clearance (0 = continuous boards)", 0.11, 0, 0.38, 0.01, "m"),
  depth: range("Pan depth", 0.43, 0.31, 0.62, 0.01, "m"),
  height: range("Seat surface", 0.45, 0.36, 0.72, 0.01, "m"),
  lip: range("Waterfall drop", 0.051, 0, 0.11, 0.001, "m"),
  thickness: range("Shell gauge", 0.033, 0.014, 0.063, 0.001, "m"),
  back: range("Back height", 0.43, 0, 0.66, 0.01, "m"),
  rake: range("Back recline", 13, 0, 29, 1, "°"),
  neck: range("Back top / pan width", 0.86, 0.56, 1),
  slats: count("Back slats", 3, 1, 8),
  open: range("Space between slats", 0.12, 0, 0.48),
  armEnds: toggle("End armrests", true),
  armStep: count("Internal rest spacing (0 = none)", 2, 0, 5),
  armHeight: range("Armrest above seat", 0.24, 0.14, 0.34, 0.01, "m"),
  legPitch: count("Maximum seats per pair of feet", 4, 2, 6),
  shell: stockChoice("Pan & back stock", "paint", "wood", "metal"),
  paint: tint("Shell coating", 0x266a89),
  lining: tint("Arm pad finish", 0x2a2728),
  wood,
  ...finish,
};

/** A back may be omitted completely; the bearing spine and all occupied
 * pan sockets remain useful for fitting a shelter on either side. */
class WaitingSeatsBuilder {
  readonly controls = controls;
  /** @param w - Shared local assembly. @param p - Occupancy, section and finish. */
  compose(w: Assembly, p: Values<typeof controls>) {
    const step = p.width + p.gap,
      total = step * p.places,
      half = p.depth / 2,
      h = p.height,
      gauge = p.thickness,
      y = h - gauge / 2,
      support = h - gauge - 0.095,
      degree = (p.rake * Math.PI) / 180;
    // The horizontal member goes under every socket, including removed
    // chairs. Vacancies describe missing seats, not wheelchair clearances.
    w.rod(
      "bank",
      "rail",
      "spine",
      "metal",
      [-total / 2, support, 0],
      [total / 2, support, 0],
      0.052,
    );
    w.datum("join.left", [-total / 2, support, 0], Math.PI);
    w.datum("join.right", [total / 2, support, 0]);
    const legs = 1 + Math.ceil(p.places / p.legPitch);
    for (let i = 0; i < legs; i++) {
      const group = "stand." + String(i),
        x = (i / (legs - 1) - 0.5) * (total - step * 0.82);
      w.box(group, "base", "plinth", "metal", [x, 0.021, 0], [0.115, 0.042, p.depth * 0.93]);
      w.rod(group, "post", "stem", "metal", [x, 0.035, 0], [x, support, 0], 0.047, { taper: 0.77 });
      for (const sign of [-1, 1]) {
        const z = half * 0.7 * sign;
        w.foot(group + (sign === 1 ? ".front" : ".rear"), [x, 0, z]);
        w.rod(
          group,
          "fastener",
          sign === 1 ? "front" : "rear",
          "trim",
          [x, 0.04, z],
          [x, 0.051, z],
          0.017,
          { last: 0 },
        );
      }
    }
    // At zero gap a common seat deck and back run across adjacent sockets.
    // Preserve individual access points and split the boards round a vacancy.
    // Thin under-rails run to the edges, carrying even the outermost slats.
    if (!p.gap) {
      for (let first = 0; first < p.places; ) {
        if (first + 1 === p.vacancy) {
          first++;
          continue;
        }
        const end = p.vacancy > first && p.vacancy <= p.places ? p.vacancy - 1 : p.places;
        const group = "deck." + String(first);
        const mid = ((first + end) * step) / 2 - total / 2;
        const span = (end - first) * step - 0.06;
        const pitch = p.depth / 5;
        for (let j = 0; j < 5; j++)
          w.box(
            group,
            "seat",
            String(j),
            p.shell,
            [mid, y, (j - 2) * pitch],
            [span, gauge, pitch * 0.88],
          );
        // Sweep in the YZ plane. Keeping the longitudinal axis at +X makes
        // the slat width independent of recline, including an upright back.
        const rear = (t: number, x: number, setback: number): V => [
          x,
          y + t * p.back,
          -half - setback - t * p.back * Math.tan(degree),
        ];
        if (p.back)
          for (let j = 0; j < p.slats; j++)
            w.rod(
              group,
              "back",
              String(j),
              p.shell,
              rear(j / p.slats, mid, 0),
              rear((j + 1 - p.open) / p.slats, mid, 0),
              [gauge / 2, span / 2],
              { angle: -Math.PI / 2 },
              false,
            );
        for (let i = first; i < end; i++) {
          const x = (i + 0.5) * step - total / 2;
          w.datum("chair." + String(i), [x, h, 0]);
          w.box(
            group,
            "saddle",
            String(i),
            "metal",
            [x, h - gauge - 0.032, -0.025],
            [0.066, 0.064, p.depth + 0.05],
          );
          if (p.back)
            w.rod(
              group,
              "stile",
              String(i),
              "metal",
              [x, h - gauge - 0.04, -half - gauge * 0.64],
              rear(0.92, x, gauge * 0.64),
              0.022,
            );
        }
        first = end;
      }
    }
    // Each bucket owns its shell. Add the radial fall at the very front
    // rather than tilting a flat rectangle into the centre rail.
    for (let i = 0; p.gap && i < p.places; i++) {
      if (i + 1 === p.vacancy) continue;
      const group = "chair." + String(i),
        x = (i + 0.5) * step - total / 2,
        front = half * 0.76,
        panel = (z: number, drop = 0): V => [x, y - drop, z];
      w.datum(group, [x, h, 0]);
      w.box(
        group,
        "saddle",
        "carrier",
        "metal",
        [x, support + 0.052, 0],
        [0.139, 0.091, p.depth * 0.66],
      );
      w.rod(
        group,
        "seat",
        "pan",
        p.shell,
        panel(-half),
        panel(front),
        [gauge / 2, p.width / 2],
        {},
        false,
      );
      w.rod(
        group,
        "seat",
        "edge",
        p.shell,
        panel(front - gauge * 0.27),
        panel(half, p.lip),
        [gauge / 2, p.width / 2],
        {},
        false,
      );
      if (p.back > 0) {
        const at = (u: number): V => [x, y + u * p.back, -half - u * p.back * Math.tan(degree)];
        const scale = (u: number) => 1 + u * (p.neck - 1);
        // Transverse gaps cannot disconnect slats: two continuous stiles
        // sit immediately behind every bar and terminate against the seat.
        for (const sign of [-1, 1]) {
          const side = (u: number): V => [
            x + sign * p.width * p.neck * 0.36,
            y + u * p.back,
            -half - u * p.back * Math.tan(degree) - gauge * 0.46,
          ];
          w.rod(
            group,
            "stile",
            sign === 1 ? "right" : "left",
            "metal",
            side(0),
            side(0.94),
            gauge * 0.48,
          );
        }
        for (let j = 0; j < p.slats; j++) {
          const start = j / p.slats,
            end = (j + 1 - (j + 1 === p.slats ? 0 : p.open)) / p.slats;
          w.rod(
            group,
            "back",
            String(j),
            p.shell,
            at(start),
            at(end),
            [gauge / 2, (p.width * scale(start)) / 2],
            { angle: -Math.PI / 2, taper: scale(end) / scale(start) },
            false,
          );
        }
      }
    }
    // A continuous deck has no inter-seat channel for the riser. End
    // supports sit in the 30 mm recess and never puncture the planking.
    for (let j = 0; j <= p.places; j++) {
      const edge = j === 0 || j === p.places;
      if (edge ? !p.armEnds : p.gap < 0.07 || p.armStep === 0 || j % p.armStep !== 0) continue;
      const group = "rest." + String(j),
        x = j * step - total / 2,
        top = h + p.armHeight;
      w.rod(group, "brace", "riser", "metal", [x, support, 0], [x, top, -0.4 * half], 0.021);
      w.rod(
        group,
        "armrest",
        "pad",
        "lining",
        [x, top, -half * 0.68],
        [x, top, half * 0.78],
        [0.023, 0.031],
      );
      w.rod(
        group,
        "band",
        "stop",
        "trim",
        [x, top, half * 0.72],
        [x, top, half * 0.79],
        [0.025, 0.032],
        { last: 1 },
      );
    }
  }
}
export default register(new WaitingSeatsBuilder(), {
  id: "waiting-seats",
  name: "Outdoor waiting seats",
  category: "Transit",
  kg: 74,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description: "Rail-mounted outdoor shells with open slats, shared rests and independent sockets.",
  presets: [
    ["Quayside blue", "Weatherproof slatted buckets; armrests alternate.", {}],
    [
      "Timber platform",
      "Three stained seats, brass accents and eight narrow back slats.",
      {
        places: 3,
        shell: "wood",
        width: 0.54,
        gap: 0.09,
        slats: 8,
        rake: 19,
        neck: 1,
        armStep: 1,
        metal: 0x333e34,
        wood: 0x964d24,
        trim: 0xc89852,
        wear: 0.31,
      },
    ],
    [
      "Open concourse",
      "High backless perches on a continuous tube.",
      {
        places: 5,
        depth: 0.34,
        height: 0.64,
        back: 0,
        lip: 0.09,
        armEnds: false,
        armStep: 0,
        metal: 0x9fa6a1,
        paint: 0xc75329,
      },
    ],
    [
      "Missing middle",
      "Faded shells, one vacant fitting and widely spaced arms.",
      {
        places: 3,
        vacancy: 2,
        slats: 1,
        paint: 0xc8aa48,
        metal: 0x47585a,
        polish: 0.13,
        wear: 0.88,
        armStep: 0,
        neck: 0.67,
      },
    ],
  ],
});
