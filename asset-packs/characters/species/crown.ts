import { expressions } from "../human/head/expression";
import { Face, bell, between, mix, ramp, type Side } from "../human/head/frame";
import type { Draft, V } from "../human/mesh";
import type { Human } from "../human/parameters";
import { grow, station, sweep, type Arc } from "./crown-sweep";
import type { Traits } from "./traits";

export { crownTypes } from "./vocabulary";

/** The thinnest active feeler has a 3 mm reference shaft. At half a
 * percent growth that leaves 15 micrometres of radius before adult scaling.
 * Its final tapered ring still spans several Float32 steps at a 2 m head.
 * Smaller remnants of a mixture omit both the geometry and its hit ID. */
const minimum = 0.005;
/** Full turn in radians, used by the periodic pigment and relief fields. */
const turn = 2 * Math.PI;

/** @param d - Shared hierarchy and deferred surfaces.
 * @param f - Head chart, in sculpt millimetres.
 * @param side - Anatomical left +1 or right −1.
 * @param name - Stable side suffix.
 * @param size - Growth of the paired horns.
 * A broad root leaves the frontal bone at 47 degrees from the midline.
 * The arc initially projects out of the forehead, then bends behind the
 * temples and hooks upward. The tighter upturned point remains well away
 * from the scalp. A shorter fleshy collar surrounds the embedded cut. */
function horns(d: Draft, f: Face, side: Side, name: string, size: number): void {
  const base = f.shell(0.82 * side, 182);
  const id = "horn." + name;
  // Sculpt offsets are [lateral, vertical, forward] in mm. Bury roughly
  // one radius of the cut. The outer control widens the pair by about a
  // half-face before a further 70 mm of backward sweep at the free end.
  sweep(d, f, {
    id,
    type: "sweptHorn",
    parent: "head",
    paint: "horn",
    arc: grow(base, size, [
      [-14 * side, -12, -11],
      [58 * side, 55, 28],
      [95 * side, 57, -58],
      [51 * side, 113, -128],
    ]),
    // Four samples per annual groove near. Mid and far retain just the
    // three broad flutes, with their strength reduced on the last level.
    cuts: [
      [18, 28],
      [12, 17],
      [8, 10],
    ],
    section(t, a, lod) {
      const ring = lod === 0 ? (1 - t) * Math.cos(7 * turn * t) : 0;
      const flute = Math.cos(3 * (a + side * t));
      const radius = 22 * size * (1 - t) ** 0.77;
      // Thin, warm bands of growth and a paler abraded point. The flute
      // twists one radian over the arc, reflected across the sagittal plane.
      return [
        radius * (1 + 0.065 * ring + (lod === 2 ? 0.03 : 0.07) * flute),
        0.27 + 0.79 * ramp(t * 1.33) + 0.19 * ring + 0.065 * flute,
      ];
    },
  });
  sweep(d, f, {
    id: id + ".sheath",
    type: "hornSheath",
    parent: id,
    paint: "skin",
    // A low collar covers only the first 20 mm of exposed shaft. End
    // inside the ivory core before its bend, leaving no visible flat cap.
    arc: grow(base, size, [
      [-16 * side, -14, -13],
      [-5 * side, -4, -5],
      [7 * side, 5, 0],
      [17 * side, 14, 3],
    ]),
    cuts: [
      [16, 8],
      [12, 5],
      [8, 3],
    ],
    section(t, a) {
      // Flare the foot from 15 to 30 mm at the skull. A shallow,
      // three-lobed fold continues the fluting of the emerging horn.
      const lobe = Math.cos(3 * a);
      const lip = bell(t - 0.57 - 0.08 * lobe, 0.13);
      const r = 30 - 15 * t + 1.8 * lip + 1.2 * lobe;
      return [size * r, 0.83 + 0.29 * lip - 0.26 * t];
    },
  });
}

/** @param d - Deferred part writer. @param f - Skull chart.
 * @param side - Sign of the lateral axis. @param name - Anatomical side.
 * @param size - Growth of the ring of small spines.
 * Use four evenly spaced azimuths in each half-turn with a half-step
 * offset, leaving both ends of the sagittal crest clear. The row climbs
 * over the temples and descends toward the nape. */
function spikes(d: Draft, f: Face, side: Side, name: string, size: number): void {
  for (let i = 0; i < 4; i++) {
    const angle = (side * (i + 0.5) * Math.PI) / 4;
    const x = Math.sin(angle),
      z = Math.cos(angle);
    const root = f.shell(angle, 204 + 13 * Math.abs(x) + 4 * z);
    // Grow 30 to 46 mm above the bony plate. Sweeping every tip 14 mm
    // back gives the forward pair a hooked silhouette in profile.
    const reach = 38 + 8 * z;
    sweep(d, f, {
      id: "spike." + name + "." + String(i + 1),
      type: "crownSpike",
      parent: "head",
      paint: "horn",
      arc: grow(root, size, [
        [-6 * x, -8, -6 * z],
        [5 * x, 7, 7 * z],
        [13 * x, 19, 17 * z],
        [24 * x, reach, 20 * z - 14],
      ]),
      cuts: [
        [10, 8],
        [8, 5],
        [6, 3],
      ],
      section(t, a) {
        // Basal swell followed by a concave, lightly fluted taper.
        const base = bell(t - 0.24, 0.16);
        return [size * (12 + 2 * base + 0.7 * Math.cos(3 * a)) * (1 - t), 0.44 + 0.63 * t];
      },
    });
  }
}

/** @param d - Shared construction. @param f - Skull profile.
 * @param side - +1 left or −1 right. @param name - Side suffix.
 * @param size - Overall growth. @param stripes - Pigment contrast.
 * Two occipital lobes curve around the ear, drape behind the shoulders
 * and turn outwards again at the tips. A single continuous sagittal
 * bend avoids a sharp elbow at the widest 64 mm cross-section. */
function tendril(d: Draft, f: Face, side: Side, name: string, size: number, stripes: number): void {
  const base = f.shell(2.37 * side, 168);
  sweep(d, f, {
    id: "tendril." + name,
    type: "scalpTendril",
    parent: "head",
    paint: "skin",
    // From a 41 mm deep root, lift over the occiput then carry the tail
    // rearward before lowering it to upper-back height. The distal offset
    // keeps a neutral head clear of the jacket's shoulder line.
    arc: grow(base, size, [
      [-29 * side, -6, 28],
      [89 * side, 62, -76],
      [side, -136, -118],
      [64 * side, -289, -86],
    ]),
    cuts: [
      [18, 32],
      [12, 20],
      [8, 12],
    ],
    section(t, a, lod) {
      // Oblique bands drift a quarter cycle around the trunk. Four
      // broad bands remain below Nyquist at 12 rows. The longitudinal
      // pale underside stays readable even with no band pigment.
      const phase = turn * 4 * t + 1.45 * Math.cos(a);
      const band = (0.5 + 0.5 * Math.cos(phase)) ** (lod === 2 ? 1 : 2);
      const r = 36 * size * (1 - t) ** 0.65;
      return [
        r * (1 - 0.04 * band),
        (0.92 + 0.19 * Math.cos(a)) * (1 - (0.14 + 0.54 * stripes) * band),
      ];
    },
  });
}

/** @param d - Output tree. @param f - Shared portrait chart.
 * @param side - Signed lateral direction. @param name - Side suffix.
 * @param size - Growth factor shared by stalk and terminal sensory bulb.
 * Start just inside the hairline. The shaft clears the brow first, then
 * splays away from the sagittal membrane to frame the face. */
function antenna(d: Draft, f: Face, side: Side, name: string, size: number): void {
  const id = "antenna." + name;
  const arc = grow(f.shell(0.31 * side, 173), size, [
    [-2 * side, -6, -9],
    [4 * side, 42, 37],
    [32 * side, 113, 55],
    [56 * side, 129, 34],
  ]);
  sweep(d, f, {
    id,
    type: "antenna",
    parent: "head",
    paint: "skin",
    arc,
    cuts: [
      [10, 14],
      [8, 9],
      [6, 6],
    ],
    section(t) {
      // The 10 mm foot gives way to a 3 mm shaft. A second, smaller
      // swell at the tip sockets the bulb without an exposed cut.
      const stem = 3 + 7 * (1 - t) ** 6 + 2.5 * t ** 7;
      return [size * stem, 0.78 + 0.27 * ramp(4 * t)];
    },
  });
  const centre = f.pos(arc[3]);
  d.part(id + ".bulb", "sensoryBulb", id, centre, "secondary", 2, (m, lod) => {
    // An 8 mm terminal pad is slightly taller than wide. Its centre is
    // the very same control point used by the closing fan of the stem.
    m.ellipsoid(
      centre,
      f.delta([8 * size, 10 * size, 8 * size]),
      ([12, 8, 6] as const)[lod],
      ([7, 5, 3] as const)[lod],
    );
  });
}

/** @param d - Semantic part writer. @param f - Shared lip chart.
 * @param side - Anatomical side sign. @param name - Stable side name.
 * @param size - Enamel projection. A lower canine emerges just medial
 * to the commissure, points forwards through the lip line and curves up.
 * The path and the facial rig both operate on the actual muzzle depth. */
function tusk(d: Draft, f: Face, side: Side, name: string, size: number): void {
  const u = side * f.lips * 0.76;
  const root = f.skin(u, f.mouth - 8);
  sweep(d, f, {
    id: "tusk." + name,
    type: "tusk",
    parent: "mouth.lower.teeth",
    paint: "enamel",
    // The first 10 mm are inside the mandible. Bow past the lower lip
    // before bringing the polished tip roughly 21 mm above the seam.
    arc: grow(root, size, [
      [0, 0, -10],
      [2 * side, 0, 16],
      [5 * side, 12, 21],
      [4 * side, 29, 18],
    ]),
    cuts: [
      [12, 10],
      [8, 7],
      [6, 4],
    ],
    section(t) {
      return [7.3 * size * (1 - t) ** 0.72, 0.56 + 0.47 * ramp(t * 1.6)];
    },
    // A rigid tooth follows each vertex's distance from the jaw hinge.
    // Lip and cheek channels would incorrectly stretch the enamel.
    offsets: (at) => expressions(f, at, u, { jaw: 1 }),
  });
}

/** @param side - Anatomical side. @param outer - Cheek instead of chin.
 * @returns Actual facial landmark, including its sparse animation offsets. */
type WhiskerRoot = (
  side: Side,
  outer: boolean,
) => { root: V; offsets: Readonly<Record<string, V>> };

/** @param d - Owning construction. @param f - Lip and cheek chart.
 * @param side - Signed lateral direction. @param name - Side suffix.
 * @param size - Growth of the paired oral feelers.
 * @param bind - Optional fitted cheek and chin chart.
 * The two outer feelers are carried by the cheek, the two inner ones by
 * the chin. Evaluating the soft tissue field once at the cheek attachment
 * prevents the free tip inexplicably picking up a lower-lip coefficient. */
function barbels(
  d: Draft,
  f: Face,
  side: Side,
  name: string,
  size: number,
  bind?: WhiskerRoot,
): void {
  for (const outer of [true, false]) {
    const u = side * (outer ? f.lips + 10 : f.lips * 0.41);
    const attached = bind?.(side, outer);
    const root = attached?.root ?? f.skin(u, f.mouth + (outer ? 13 : -17));
    const cheek = expressions(f, root, u);
    // Flank the mouth rather than crossing it. At full growth the longer
    // lateral feelers hang 107 mm and curl back towards the cheek. Shorter
    // chin feelers fan apart to leave room for the lower canines.
    const length = outer ? 107 : 60;
    const span = side * (outer ? 26 : 16);
    sweep(d, f, {
      id: "barbel." + name + (outer ? ".outer" : ".inner"),
      type: "barbel",
      parent: outer ? "head" : attached ? "lowerLip" : "mouth",
      paint: "skin",
      arc: grow(root, size, [
        [-3 * side, 2, -8],
        [span * 0.95, -4, 46],
        [span * 0.25, -length * 0.74, 19],
        [span, -length, 38],
      ]),
      cuts: [
        [10, 15],
        [8, 10],
        [6, 6],
      ],
      section(t, a) {
        // Slightly raised transverse pads along a softly tapered cord.
        const pad = 0.5 + 0.5 * Math.cos(3 * turn * t + Math.cos(a));
        const radius = (outer ? 12 : 8) * size * (1 - t) ** 0.65;
        return [radius * (1 + 0.085 * pad), 0.72 + 0.24 * pad + 0.24 * t];
      },
      offsets: attached
        ? () => attached.offsets
        : outer
          ? () => cheek
          : (at) => expressions(f, at, u, { jaw: 1 }),
    });
  }
}

/** [root height, initial upward and forward throw, final upward and
 * forward displacement], all in sculpt mm. Stations march from the
 * forehead over the apex toward the nape. The first three take the
 * front half-shell and the last three the rear. The largest ray grows
 * above the parietal dome, giving way to a swept, descending fan. */
const rays = [
  [168, 17, 20, 62, 12],
  [202, 26, 12, 87, -18],
  [226, 30, 3, 91, -54],
  [225, 27, -10, 65, -86],
  [200, 15, -23, 28, -99],
  [160, 4, -26, -4, -75],
] as const;

/** @param d - Construction tree. @param f - Shared head chart.
 * @param size - Height, sweep and thickness blend together.
 * Six individually addressable spines support a single scalloped web.
 * The web has two lit faces and ends inside its two terminal rays. */
function crest(d: Draft, f: Face, size: number): void {
  const arcs = rays.map(([y, up, forward, rise, sweep], i): Arc => {
    const base = f.shell(i < rays.length / 2 ? 0 : Math.PI, y);
    // Set the cut one third of a tangent inside the dome. At the
    // penultimate control the ray has risen four fifths but travelled
    // only half its final depth, giving every tip a backwards lean.
    return grow(base, size, [
      [0, -up / 3, -forward / 3],
      [0, up, forward],
      [0, 0.8 * rise, 0.5 * sweep],
      [0, rise, sweep],
    ]);
  });
  d.part("crest", "cranialCrest", "head", f.pos([0, 230, -6]), "secondary", 2, (m, lod) => {
    // Each bay keeps the midpoint of its scallop even on the cheapest
    // recipe. Rib edges on adjacent bays use the same centreline samples.
    const columns = ([8, 4, 2] as const)[lod],
      rows = ([5, 4, 2] as const)[lod];
    for (const [i, front] of arcs.entries()) {
      const rear = arcs[i + 1];
      if (!rear) break;
      for (const side of [-1, 1]) {
        m.grid(
          columns,
          rows,
          (u, v) => {
            // Draw the upper edge down 24% midway between attachment
            // points. The smooth reduction in thickness terminates both
            // faces on the very same welded edge, without a flat top.
            const dip = 4 * u * (1 - u);
            const t = v * (0.9 - 0.24 * dip);
            const [, y, z] = between(station(front, t), station(rear, t), u);
            const x = side * size * (4 - 1.6 * dip) * (1 - v);
            const tone = 0.54 + 0.38 * v + 0.17 * dip;
            // At the apex du points backwards and dv up. Their cross
            // points to anatomical left (+X). Reverse the other face.
            return m.weld(f.pos([x, y, z]), "head", {}, [tone, tone, tone]);
          },
          false,
          side < 0,
        );
      }
    }
  });
  for (const [i, arc] of arcs.entries()) {
    sweep(d, f, {
      id: "crest.ray." + String(i + 1),
      type: "crestRay",
      parent: "crest",
      paint: "marking",
      arc,
      cuts: [
        [8, 9],
        [6, 6],
        [5, 4],
      ],
      section(t) {
        // Keep both 4 mm web faces inside an 8 mm ray root. A sublinear
        // taper keeps them seated all the way to the free pointed rim.
        return [8 * size * (1 - t) ** 0.74, mix(0.74, 1.45, t)];
      },
    });
  }
}

/** @param d - Draft whose head and dental arches have already been declared.
 * @param p - Admitted proportions with the same morphology as the face.
 * @param t - Final dimensionless channels after ancestry and local edits.
 * @param f - An optional registered chart for experiments; standard builds still use Face.
 * @param bind - Optional oral attachment mapper in this chart.
 * All roots sample the anatomy even under hair and fitted headwear. Small
 * features can be occluded by cloth. Longer ones emerge through it like a
 * fitted opening. There is no extra cloth simulation or secondary rig. */
export function crown(
  d: Draft,
  p: Human,
  t: Traits,
  f: Face = new Face(p),
  bind?: WhiskerRoot,
): void {
  if (t.crest >= minimum) crest(d, f, t.crest);
  for (const side of [-1, 1] as const) {
    const name = side === 1 ? "left" : "right";
    if (t.horns >= minimum) horns(d, f, side, name, t.horns);
    if (t.spikes >= minimum) spikes(d, f, side, name, t.spikes);
    if (t.tendrils >= minimum) tendril(d, f, side, name, t.tendrils, t.stripes);
    if (t.antennae >= minimum) antenna(d, f, side, name, t.antennae);
    if (t.tusks >= minimum) tusk(d, f, side, name, t.tusks);
    if (t.barbels >= minimum) barbels(d, f, side, name, t.barbels, bind);
  }
}
