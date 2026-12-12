import type { Vec3 } from "@scenurgy/contracts";
import type { NabooN1Controls } from "./parameters";
import type { Finish, Structure } from "./identity";

/** One elliptical section: axial coordinate, horizontal and vertical radii and
 * the transverse shift of the section centre in metres. For a wing the shift
 * is along +Z (sweep); for a fuselage along +Y (camber). */
export type Section = readonly [station: number, radius: number, depth: number, shift?: number];
/** A component and its optical owner. Sections are ordered from the negative
 * to the positive end of the specified local axis. The mirrored port wing
 * alone reverses handedness. */
export interface Skin {
  /** Stable key independent of detail. */ readonly name: string;
  /** Local parent, omitted only for the centre body. */ readonly parent?: string;
  /** Visual/physical role independent of paint. */ readonly structure: Structure;
  /** PBR and semantic material channel. */ readonly finish: Finish;
  /** Asset-local offset before scale. */ readonly at: Vec3;
  /** The oriented station axis. */ readonly axis: "x" | "y" | "z" | "-x";
  /** Ellipses or elliptical arcs to connect. */ readonly profile: readonly Section[];
  /** Optional arc in radians, measured in the right-handed transverse plane. */ readonly arc?: readonly [
    number,
    number,
  ];
  /** Ends that need a flat cap. Shared rings between panels stay open. */ readonly caps?:
    | "start"
    | "end"
    | "both";
  /** Fine applied details may disappear after this level. */ readonly last?: 0 | 1;
}
/** Ground plane is tangent to the belly. The rear datum is on the raised
 * centre line, not at the bottom centre of the bounding box. */
export const tailDatum: Vec3 = [0, 1.08, -5.5];
/** @param p - Complete control set. @returns Paired nacelle centres and radius, before uniform length scaling. */
export function proportions(p: NabooN1Controls) {
  const radius = (0.575 * p.nacelleDiameter) / 100;
  return { radius, offset: (3.95 * p.span) / 100 - radius, scale: p.length / 11 };
}
/** @param p - Physically bounded controls.
 * @returns Station tables and stable material owners. This is the shared source of truth
 * for SDK construction and the hangar, not a set of independent approximations.
 */
export function layout(p: NabooN1Controls): Skin[] {
  const { radius, offset } = proportions(p);
  const skins: Skin[] = [];
  const center: Vec3 = [0, 0, 0],
    body = p.bodyWidth / 100,
    waist = p.waist / 100,
    tip = p.tailGauge / 100;
  // Stations are hand-fitted to the supplied three-quarter image. Keep the
  // narrow join behind the dome and the full belly ahead of the canopy.
  // The single [0.80,0.80] vertical pair fixes the low point at Y=0.
  const shoulder: Section = [2.53, 0.875 * body, 0.57, 0.76];
  const throat: Section = [-2.05, 0.265 * waist, 0.265, 1.04];
  skins.push({
    name: "hull",
    structure: "fuselage",
    finish: "paint",
    at: center,
    axis: "z",
    profile: [
      throat,
      [-1.65, 0.405 * waist, 0.37, 1.04],
      [-1.23, 0.525 * body, 0.46, 1.02],
      [-0.75, 0.65 * body, 0.62, 0.965],
      [-0.1, 0.805 * body, 0.736, 0.88],
      [0.6, 0.91 * body, 0.8, 0.8],
      [1.2, 0.965 * body, 0.77, 0.787],
      [1.93, 0.958 * body, 0.69, 0.77],
      shoulder,
    ],
  });
  skins.push({
    name: "tail",
    parent: "hull",
    structure: "tail",
    finish: "paint",
    at: center,
    axis: "z",
    caps: "start",
    profile: [
      [-5.5, 0.023 * tip, 0.023 * tip, tailDatum[1]],
      [-5.07, 0.046 * tip, 0.045 * tip, 1.08],
      [-4.16, 0.078 * tip, 0.075 * tip, 1.07],
      [-3.14, 0.128 * tip, 0.12 * tip, 1.055],
      [-2.55, 0.18 * waist, 0.178, 1.047],
      throat,
    ],
  });
  const fullness = (body * p.noseWidth) / 100;
  // Chrome forebody sweeps down to a soft chisel edge rather than a sphere.
  skins.push({
    name: "nose",
    parent: "hull",
    structure: "nose",
    finish: "silver",
    at: center,
    axis: "z",
    caps: "end",
    profile: [
      shoulder,
      [2.9, 0.794 * body, 0.482, 0.74],
      [3.36, 0.667 * fullness, 0.368, 0.697],
      [3.9, 0.52 * fullness, 0.222, 0.64],
      [4.25, 0.383 * fullness, 0.125, 0.6],
      [4.42, 0.245 * fullness, 0.065, 0.592],
      [4.48, 0.097 * fullness, 0.028, 0.592],
      [4.495, 0.031 * fullness, 0.016, 0.592],
    ],
  });
  // The cockpit arch has a highly swept front and short, steep rear. Its
  // bottom is buried in the hull. The visible cap is opaque silvered glass;
  // it is not a simulation or a promise of a cabin underneath.
  const w = ((0.46 * p.canopyWidth) / 100) * body,
    h = (0.65 * p.canopyHeight) / 100,
    l = p.canopyLength / 100;
  const glass: Section[] = [
    [-0.84 * l, 0.08 * w, 0.1 * h, 1.445],
    [-0.732 * l, 0.59 * w, 0.58 * h, 1.48],
    [-0.542 * l, 0.9 * w, 0.89 * h, 1.496],
    [-0.285 * l, w, h, 1.5],
    [-0.03 * l, 0.978 * w, 0.964 * h, 1.5],
    [0.327 * l, 0.864 * w, 0.809 * h, 1.5],
    [0.687 * l, 0.669 * w, 0.58 * h, 1.49],
    [1.03 * l, 0.442 * w, 0.305 * h, 1.465],
    [1.275 * l, 0.162 * w, 0.132 * h, 1.442],
    [1.33 * l, 0.075 * w, 0.061 * h, 1.41],
  ];
  skins.push({
    name: "canopy",
    parent: "hull",
    structure: "glazing",
    finish: "glass",
    axis: "z",
    at: [0, 0, 0.22],
    profile: glass,
    caps: "both",
  });
  // The thin rolled surround is a lower and slightly wider copy of the bubble.
  // Give the arch a separate owner so it cannot be mistaken for glazing.
  skins.push({
    name: "canopy.rim",
    parent: "canopy",
    structure: "frame",
    finish: "silver",
    axis: "z",
    at: [0, 0, 0.22],
    profile: glass.map(
      ([z, x, y, shift = 0]): Section => [z * 1.04, x + 0.026, 0.38 * y, shift + 0.054],
    ),
    caps: "both",
  });
  if (p.pinstripes) {
    const arch = glass[2];
    if (arch) {
      const [z, x, y, shift = 0] = arch;
      skins.push({
        name: "canopy.arch",
        parent: "canopy",
        structure: "trim",
        finish: "band",
        axis: "z",
        at: [0, 0, 0.22],
        last: 1,
        profile: [
          [z - 0.017, x + 0.009, y + 0.013, shift],
          [z + 0.019, x + 0.016, y + 0.019, shift],
        ],
      });
    }
  }
  // A vertically turned, seated hemisphere. The collar is still meaningful
  // with a blank top when the secondary dome is not fitted.
  const r = (0.287 * p.domeSize) / 100,
    seat: Vec3 = [0, 1.538, -1.076];
  const circle = (z: number, radius: number): Section => [z, radius, radius];
  skins.push({
    name: "collar",
    parent: "hull",
    structure: "collar",
    finish: "inset",
    at: seat,
    axis: "y",
    caps: "both",
    profile: [circle(-0.22, r * 1.06), circle(0.06, r * 1.06), circle(0.077, r)],
  });
  if (p.dome) {
    // Sample the circular profile by latitude to keep the cap smooth near its pole.
    const latitude = (a: number, raise = 0): Section =>
      circle(0.074 + (r + raise) * Math.sin(a), (r + raise) * Math.cos(a));
    skins.push({
      name: "dome",
      parent: "collar",
      structure: "dome",
      finish: "silver",
      at: seat,
      axis: "y",
      caps: "end",
      profile: [0, 0.1, 0.32, 0.54, 0.78, 1, 1.22, 1.4, 1.535].map((a) => latitude(a)),
    });
    // Dark glass-like inlays occupy just the latitude band, not separate
    // spheres. The narrow raised gap clears the interpolated chrome surface.
    for (const [name, count, lo, hi] of [
      ["skirt", 16, 0.07, 0.29],
      ["crown", 8, 0.94, 1.35],
    ] as const) {
      const step = (2 * Math.PI) / count;
      for (let i = 0; i < count; i++)
        skins.push({
          name: "dome." + name + "." + String(i),
          parent: "dome",
          structure: "inlay",
          finish: "tile",
          at: seat,
          axis: "y",
          arc: [step * (i + 0.08), step * (i + 0.92)],
          profile: [latitude(lo, 0.005), latitude((lo + hi) / 2, 0.005), latitude(hi, 0.005)],
          last: 1,
        });
    }
  }
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "port" : "starboard";
    // Each side lofts from within the hull to within its own nacelle. Their
    // endpoints follow beam, diameter and span together. Match the leading
    // edge and trailing skins at exactly the same two contact generators.
    const axis = sign < 0 ? "-x" : "x";
    const wing: Section[] = [];
    // Columns: fraction of span, leading Z, trailing Z, half thickness.
    // A concave rear and convex leading edge reproduce the broad manta root.
    for (const [fraction, front, back, depth] of [
      [0, 4.465, -0.74, 0.2],
      [0.13, 4.33, -0.42, 0.216],
      [0.23, 4.185, 0.17, 0.226],
      [0.32, 4.035, 0.83, 0.212],
      [0.44, 3.855, 1.24, 0.161],
      [0.63, 3.58, 1.48, 0.134],
      [0.85, 3.283, 1.63, 0.112],
      [1, 3.115, 1.67, 0.102],
    ] as const)
      wing.push([
        fraction * offset,
        (front - back) / 2,
        (depth * p.wingThickness) / 100,
        (front + back) / 2 - (fraction * p.sweep) / 100,
      ]);
    const a = Math.acos((2 * p.chromeEdge) / 100 - 1);
    const root: Vec3 = [0, 0.592, 0];
    skins.push({
      name: side + ".wing",
      parent: "hull",
      structure: "wing",
      finish: "paint",
      at: root,
      axis,
      arc: [-a, a],
      profile: wing,
    });
    skins.push({
      name: side + ".leading",
      parent: side + ".wing",
      structure: "wing",
      finish: "silver",
      at: root,
      axis,
      arc: [a, Math.PI * 2 - a],
      profile: wing,
    });
    const at: Vec3 = [sign * offset, 0.677, 0],
      pod = side + ".nacelle";
    // The bright face, dark reveal and bronze rolled ring are distinct, not
    // a painted decal. Cap, ring and cowl trade stations within the fixed nose
    // extremum; the paired finials shorten without changing the overall length.
    const front = 5.5 - (0.764 * p.capLength) / 100;
    const lip = front - (0.088 * p.bandWidth) / 100;
    const join = lip - (1.925 * p.cowlLength) / 100;
    const aft = -1.03 - (2.225 * p.sideTailLength) / 100;
    const ring = (z: number, factor: number) => circle(z, radius * factor);
    // Leave enough room for the lacquer barrel even at the longest chrome setting.
    const cuff = ring(join, 0.985),
      neck = ring(-0.43, 0.355);
    skins.push({
      name: pod,
      parent: side + ".wing",
      structure: "nacelle",
      finish: "paint",
      axis: "z",
      at,
      profile: [
        neck,
        ring(-0.06, 0.57),
        ring(0.378, 0.793),
        ring(0.81, 0.938),
        ring(1.232, 1),
        ring(1.64, 1),
        cuff,
      ],
    });
    skins.push({
      name: side + ".finial",
      parent: pod,
      structure: "finial",
      finish: "silver",
      axis: "z",
      at,
      caps: "start",
      profile: [
        ring(aft, 0.024),
        ring(aft + 0.3, 0.041),
        ring((aft - 0.43) / 2, 0.099),
        ring(-0.844, 0.208),
        neck,
      ],
    });
    const edge = ring(lip, 0.683),
      cap = ring(front, 0.577);
    skins.push({
      name: side + ".cowl",
      parent: pod,
      structure: "cowling",
      finish: "silver",
      axis: "z",
      at,
      profile: [
        cuff,
        ring(join + (lip - join) * 0.33, 0.923),
        ring(join + (lip - join) * 0.76, 0.797),
        ring(lip - 0.04, 0.707),
        edge,
      ],
    });
    skins.push({
      name: side + ".reveal",
      parent: pod,
      structure: "rim",
      finish: "inset",
      axis: "z",
      at,
      profile: [edge, ring(lip + 0.012, 0.612)],
    });
    skins.push({
      name: side + ".ring",
      parent: pod,
      structure: "rim",
      finish: "band",
      axis: "z",
      at,
      profile: [ring(lip + 0.012, 0.612), ring(lip + 0.02, 0.618), ring(front - 0.01, 0.605), cap],
    });
    const tipAt = (t: number, factor: number) => ring(front + (5.5 - front) * t, factor);
    skins.push({
      name: side + ".cap",
      parent: pod,
      structure: "cap",
      finish: "silver",
      axis: "z",
      at,
      caps: "end",
      profile: [
        cap,
        tipAt(0.22, 0.54),
        tipAt(0.52, 0.438),
        tipAt(0.75, 0.302),
        tipAt(0.924, 0.158),
        tipAt(1, 0.039),
      ],
    });
  }
  return skins;
}
