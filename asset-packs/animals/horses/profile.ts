import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { add, type Anatomy, fade, mix, mul, rgb, sides } from "../anatomy/shape";
import type { Ring } from "../anatomy/shape";
import type { Horse } from "./index";

type Section = readonly [
  station: number,
  width: number,
  bridge: number,
  seam: number,
  chin: number,
];
/** Stations in cheek radii. Distances run from the poll towards the lips;
 * heights are in the perpendicular dorsal direction, not world Y. The first
 * four rows round the jowl, the narrow middle leaves room for the soft nose.
 * Station 2.53 is the commissure: skin must NOT split anywhere behind it. */
const stations: readonly Section[] = [
  [-0.72, 0, 0, 0, 0],
  [-0.55, 0.46, 0.44, -0.02, -0.52],
  [-0.24, 0.68, 0.78, 0, -0.89],
  [0.32, 0.84, 1.07, 0.04, -1.015],
  [0.91, 0.83, 1.13, 0.08, -0.94],
  [1.32, 0.73, 1.04, 0.06, -0.76],
  [1.9, 0.579, 0.9, 0.045, -0.57],
  [2.24, 0.512, 0.84, 0.026, -0.467],
  [2.53, 0.497, 0.817, 0.006, -0.399],
  [2.92, 0.522, 0.844, -0.018, -0.344],
  [3.18, 0.549, 0.878, -0.018, -0.361],
  [3.39, 0.507, 0.815, 0.008, -0.334],
  [3.555, 0.379, 0.628, 0.04, -0.229],
  [3.65, 0.222, 0.39, 0.044, -0.092],
  [3.695, 0, 0.065, 0.065, 0.065],
];
const split = 8;
const last = stations.length - 1;
const oralSteps = [4, 2, 1] as const;

/** @param index - Dimensionless (fractional) ring index.
 * @param column - One anatomical measurement.
 * @returns Shape-preserving cubic interpolation. In particular the lips and
 * two end caps cannot overshoot into each other at a coarse LOD. */
function sample(index: number, column: 0 | 1 | 2 | 3 | 4) {
  const i = Math.min(last - 1, Math.floor(index)),
    t = index - i;
  const get = (j: number) => stations[Math.min(last, Math.max(0, j))]?.[column] ?? 0;
  const a = get(i - 1),
    b = get(i),
    c = get(i + 1),
    d = get(i + 2);
  const slope = (u: number, v: number) => (u * v <= 0 ? 0 : (2 * u * v) / (u + v));
  return (
    b + (c - b) * fade(t) + t * (1 - t) * ((1 - t) * slope(b - a, c - b) - t * slope(c - b, d - c))
  );
}

/** @param p - Editor parameters. @param poll - Head joint in metres.
 * @param r - Scaled cheek radius. @returns A common sampling frame so that
 * the bridle, eye sockets, pigment and facial controls track conformation. */
function faceFrame(p: Horse, poll: V, r: number) {
  // Slant the bridge about 43 degrees. The orthogonal axes keep the jaw
  // opening independent of head scale and of the animal's animated pitch.
  const sin = 0.684,
    cos = Math.sqrt(1 - sin * sin);
  const along: V = [0, -sin, cos];
  const local = (x: number, y: number, s: number): V =>
    mul([x, y * cos - s * sin, y * sin + s * cos], r);
  const at = (x: number, y: number, s: number) => add(poll, local(x, y, s));
  const section = (index: number) => {
    const s = sample(index, 0);
    // Dish or raise only the nasal bone, never the socket or lip seal.
    const nasal = (p.bridge - 0.48) * 0.32 * fade((s - 1.16) / 0.88) * fade((3.05 - s) / 0.78);
    return {
      s,
      w: sample(index, 1),
      top: sample(index, 2) + nasal,
      seal: sample(index, 3),
      bottom: sample(index, 4),
    };
  };
  // Rotate about the joint under the rear cheek. An 8-degree maximum
  // opens the bay's lips by ~7.5 cm; only the lower face takes this motion.
  const hinge = at(0, 0.03, 0.28),
    angle = 0.138;
  function open(point: V, influence: number): V {
    const y = point[1] - hinge[1],
      z = point[2] - hinge[2];
    return [
      0,
      influence * ((Math.cos(angle) - 1) * y - Math.sin(angle) * z),
      influence * (Math.sin(angle) * y + (Math.cos(angle) - 1) * z),
    ];
  }
  // The two sides share *exactly* the same influence at the closed cheek;
  // only the last six stations peel away. No unbound cap behind a lip.
  const corner = (s: number) => 0.48 * fade((s - 0.24) / 1.81);
  const edge = (s: number, upper: boolean) => {
    const peel = fade((s - 2.53) / 0.66);
    return corner(s) * (1 - peel) + (upper ? 0 : peel);
  };
  const station = (point: V) =>
    ((point[1] - poll[1]) * along[1] + (point[2] - poll[2]) * along[2]) / r;
  return { at, local, along, section, edge, open, station };
}
type Frame = ReturnType<typeof faceFrame>;

/** @param d - Semantic and skinned inventory. @param p - Horse controls.
 * @param r - Cheek radius in metres.
 * @param frame - The shared inclined facial frame. One skin, two semantic
 * ranges. The two arcs return the same vertex indices as far as the cheek
 * corner. Free lip vertices intentionally coincide only in the bind pose. */
function skull(d: Anatomy, p: Horse, frame: Frame, r: number) {
  const { at, section, open, edge } = frame;
  const base = rgb(p.base),
    muzzle = rgb(p.muzzle),
    light = rgb(p.light),
    rim = mul(muzzle, 0.38);
  for (const upper of [true, false]) {
    d.part(
      upper ? "head" : "mandible",
      upper ? "head" : "jaw",
      upper ? "neck" : "head",
      at(0, upper ? 0.44 : -0.42, 0.81),
      "fur",
      2,
      (mesh, lod) => {
        const across = ([18, 10, 6] as const)[lod];
        // Each half is periodic only through the other half, so the two
        // lateral edges and each pole get a single seam index via weld().
        let pole = -1;
        mesh.grid(
          across,
          last * oralSteps[lod],
          (u, v) => {
            const index = v * last,
              { s, w, top, bottom, seal } = section(index);
            const end = v === 0 || v === 1;
            if (end && u > 0) return pole;
            const x = Math.cos(Math.PI * u),
              y = u === 0 || u === 1 || end ? 0 : Math.sin(Math.PI * u);
            const height = seal + y * ((upper ? top : bottom) - seal);
            const point = at(w * x, height, s);
            const lip = edge(s, upper),
              influence = upper
                ? lip * (1 - fade(y / 0.8))
                : lip + (1 - lip) * fade(y) * fade((s - 0.15) / 1.24);
            // The broad face marking narrows before the optional separate
            // snip. Keep pigment independent of camera and lighting.
            const blaze = upper
              ? fade((p.blaze * 0.58 - Math.abs(w * x)) * 13) *
                fade(y * 1.7) *
                fade((s + 0.12) * 2.4) *
                fade((3.27 - s) * 1.55)
              : 0;
            const snip = upper
              ? p.snip * fade((s - 3.17) * 3.7) * fade((0.26 - Math.abs(w * x)) * 6) * fade(y * 2)
              : 0;
            const coat = mix(
              mix(base, muzzle, fade((s - 1.96) / 1.25)),
              light,
              Math.max(blaze, snip),
            );
            const tint = mix(coat, rim, fade((s - 2.41) * 3.7) * fade(1 - y * 4.2));
            const morph = { jawOpen: open(point, influence) };
            // Exact weld through the last sealed row, never across free lips.
            // Using the index, not rounded positions, also keeps the muzzle
            // tips apart when both share the same closed location.
            const id =
              index <= split && (!y || end)
                ? mesh.weld(point, "head", morph, tint)
                : mesh.vertex(point, "head", morph, tint);
            if (end) pole = id;
            return id;
          },
          false,
          !upper,
        );
      },
    );
    // Roll a soft rim around the underside of the muzzle. Its centreline
    // is the free edge itself, travelling from one corner to the other
    // through the tip. Vertical profile and colour grade into the cheek.
    const span = last - split;
    const rings: Ring[] = Array.from({ length: 2 * span + 1 }, (_, i) => {
      const { s, seal, w } = section(last - Math.abs(i - span));
      const roll = fade((s - 2.53) * 2.48);
      const thickness = (0.038 + 0.043 * fade((s - 3.11) * 1.92)) * roll;
      return [
        at(i < span ? w : -w, seal + thickness * (upper ? 0.61 : -0.69), s),
        thickness * r,
        0.8 * thickness * r,
        "head",
      ];
    });
    d.loft(
      upper ? "upperLip" : "lowerLip",
      "lip",
      upper ? "head" : "mandible",
      "fur",
      (_, x) => mix(rim, muzzle, fade(upper ? x : -x)),
      rings,
      {
        width: frame.local(0, 1, 0),
        sides: [10, 7, 5],
        steps: [3, 2, 1],
        morph: (point) => ({ jawOpen: open(point, edge(frame.station(point), upper)) }),
      },
    );
    // The roof and floor turn back inside the opening. Their boundary uses
    // the exact same samples and X-rotation as the fur seam across materials.
    d.part(
      upper ? "palate" : "lip",
      "lip",
      upper ? "head" : "mandible",
      at(0, 0, 3.17),
      "oral",
      2,
      (mesh, lod) => {
        let tip = -1;
        mesh.grid(
          ([12, 8, 4] as const)[lod],
          (last - split) * oralSteps[lod],
          (u, v) => {
            if (v === 1 && u > 0) return tip;
            const { s, w, seal } = section(split + (last - split) * v);
            const x = 1 - 2 * u,
              depth = w * (1 - x * x) * fade((s - 2.53) * 5);
            const point = at(x * w, seal + depth * (upper ? 0.16 : -0.14), s);
            const id = mesh.vertex(
              point,
              "head",
              { jawOpen: open(point, edge(s, upper)) },
              mix(rgb(0x381921), rim, Math.abs(x) ** 4),
            );
            if (v === 1) tip = id;
            return id;
          },
          false,
          upper,
        );
      },
    );
  }
}

/** @param d - Parent head. @param p - Tongue pigment.
 * @param f - Common opening function. @param r - Cheek scale in metres.
 * The tongue lies entirely inside the lip seal at rest. Its extension is
 * modulated by jawOpen; the root remains behind the commissure even at 1. */
function tongue(d: Anatomy, p: Horse, f: Frame, r: number) {
  const { at, open, edge, local, along } = f;
  const colour = mul(rgb(p.tongue), 0.58);
  d.loft(
    "tongue1",
    "tongue",
    "mandible",
    "oral",
    (t, x) => mul(colour, 1 - 0.22 * fade((0.3 - Math.abs(x)) * 4) * t),
    [
      [at(0, -0.04, 2.48), 0, 0, "head"],
      [at(0, -0.018, 2.79), 0.237 * r, 0.05 * r, "head"],
      [at(0, -0.022, 3.12), 0.246 * r, 0.054 * r, "head"],
      [at(0, -0.011, 3.31), 0.208 * r, 0.052 * r, "head"],
      [at(0, 0.006, 3.39), 0, 0, "head"],
    ],
    {
      axis: along,
      sides: [14, 10, 6],
      morph: (point, t, x) => {
        const s = f.station(point);
        // The neutral tongue follows the floor, not the rigid roof. The tip
        // curls gently and advances by just over half a cheek radius at maximum.
        const draw = fade((t - 0.11) / 0.89);
        return {
          jawOpen: open(point, edge(s, false) * 0.938),
          tongueOut_jawOpen: local(
            0,
            draw * (0.232 - 0.047 * draw ** 3 + 0.009 * x * x),
            0.598 * draw,
          ),
        };
      },
    },
  );
}

/** @param d - Semantic inventory. @param p - Eye and pigment controls.
 * @param f - Shared head surface. The eye and nostril are shallow saddles
 * on the actual upper face rather than balls perched outside the skull. */
function details(d: Anatomy, p: Horse, f: Frame) {
  const { at, section } = f;
  const socket = mul(rgb(p.dark), 0.69),
    nose = rgb(p.muzzle);
  // Sample X at a dorsal height by inverting the elliptical arc. Bisection
  // is constant work per detail vertex, never part of animation playback.
  function shell(s: number, y: number) {
    let lo = 0,
      hi = last;
    for (let i = 0; i < 13; i++) {
      const m = (lo + hi) * 0.5;
      if (sample(m, 0) < s) lo = m;
      else hi = m;
    }
    const { w, top, seal } = section((lo + hi) * 0.5);
    return w * Math.sqrt(Math.max(0, 1 - ((y - seal) / (top - seal)) ** 2));
  }
  for (const [side, label] of sides) {
    const eye = label + "Eye",
      blink = side > 0 ? "eyeBlinkLeft" : "eyeBlinkRight";
    const centre = 0.619 - (p.eyeSpacing - 1) * 0.73;
    // Major axis follows the horizon in bind space. A shallow bulge sits
    // behind a broad, pigmented orbital fold. The iris has no baked glint.
    function eyeSurface(
      id: string,
      type: string,
      parent: string,
      outer: number,
      offset: number,
      tint: V,
      lid = false,
    ) {
      d.part(
        id,
        type,
        parent,
        at(side * shell(0.956, centre), centre, 0.956),
        lid ? "fur" : "eye",
        2,
        (mesh, lod) => {
          let pole = -1;
          const count = ([20, 12, 8] as const)[lod];
          mesh.grid(
            count,
            ([5, 3, 2] as const)[lod],
            (u, v) => {
              if (v === 0 && u > 0) return pole;
              const a = u * 2 * Math.PI;
              const x = outer * Math.cos(a) * v,
                y = outer * Math.sin(a) * v;
              const h =
                (type === "pupil" ? 0.067 : 0.113) *
                p.eyeSize *
                y *
                (1 - (0.13 * x * x) / (outer * outer));
              const width = x * 0.153 * p.eyeSize;
              const s = 0.956 + 0.729 * width - 0.684 * h,
                up = centre + 0.684 * width + 0.729 * h;
              const fold = lid
                ? 0.027 + 0.064 * Math.exp(-((v - 0.546) ** 2) / 0.031) - 0.062 * v ** 4
                : 0.123 - 0.072 * v * v * outer * outer;
              const point = at(side * (shell(s, up) + fold + offset), up, s);
              const pigment = lid ? mix(tint, rgb(p.base), fade((v - 0.41) * 2.4)) : tint;
              const id = mesh.vertex(
                point,
                "head",
                lid ? {} : { [blink]: f.local(-0.205 * side, -0.729 * h, 0.684 * h) },
                pigment,
              );
              if (v === 0) pole = id;
              return id;
            },
            true,
            side < 0,
          );
        },
      );
    }
    eyeSurface(eye + ".lid", "eyelid", "head", 2.06, 0, mix(socket, rgb(p.base), 0.32), true);
    eyeSurface(eye, "eye", eye + ".lid", 1, 0, rgb(0x1a1213));
    eyeSurface(eye + ".iris", "iris", eye, 0.736, 0.007, mul(rgb(p.iris), 0.34));
    eyeSurface(eye + ".pupil", "pupil", eye, 0.599, 0.017, rgb(0x09070a));

    // A flared rim runs around an oblique teardrop. Raise the border over
    // the nasal skin and return into a dark recessed centre, not an eyeball.
    d.part(
      label + "Nostril",
      "nostril",
      "head",
      at(side * 0.47, 0.417, 3.212),
      "nose",
      2,
      (mesh, lod) => {
        let pole = -1;
        mesh.grid(
          ([22, 14, 9] as const)[lod],
          ([8, 5, 3] as const)[lod],
          (u, v) => {
            if (v === 0 && u > 0) return pole;
            const a = u * Math.PI * 2,
              x = v * Math.cos(a),
              y = v * Math.sin(a);
            const s = 3.19 + 0.222 * x - 0.023 * y,
              up = 0.424 + 0.217 * y * (1 - 0.205 * x) + 0.074 * x;
            const relief = 0.012 + 0.069 * Math.exp(-((v - 0.728) ** 2) / 0.028) - 0.052 * v ** 7;
            const point = at(side * (shell(s, up) + relief), up, s);
            const id = mesh.vertex(
              point,
              "head",
              {},
              mix(rgb(0x150f12), nose, fade((v - 0.38) * 2.7)),
            );
            if (v === 0) pole = id;
            return id;
          },
          true,
          side < 0,
        );
      },
    );
  }
}

/** @param d - Model. @param p - Morphology. @param poll - Head pivot.
 * @param r - Cheek radius. Ears remain independent joints. The darker
 * forward cup narrows above its flared midline and rotates with the ear. */
export function equineFace(d: Anatomy, p: Horse, poll: V, r: number) {
  const f = faceFrame(p, poll, r);
  skull(d, p, f, r);
  tongue(d, p, f, r);
  details(d, p, f);
  const pt = (x: number, y: number, z: number) => add(poll, mul([x, y, z], r));
  const base = rgb(p.base),
    dark = rgb(p.dark),
    hair = rgb(p.maneColor);
  for (const [s, side] of sides) {
    const id = side + "Ear",
      root = pt(s * 0.412, 0.432, 0.042),
      reach = 0.53 + 0.62 * p.ear;
    const ear = (t: number, x: number, z: number) => pt(s * x, 0.589 + t * reach, z);
    d.joint(id, "head", root);
    d.loft(
      id,
      "ear",
      "head",
      "fur",
      (t, x, y) =>
        mix(
          mix(base, dark, fade(0.3 - y) * 0.875),
          dark,
          Math.max(fade((t - 0.69) * 3.2), 0.22 * fade(Math.abs(x) * 1.9)),
        ),
      [
        [root, 0, 0, id],
        [ear(0, 0.445, 0.071), 0.168 * r, 0.147 * r, id],
        [ear(0.32, 0.491, 0.097), 0.206 * r, 0.135 * r, id],
        [ear(0.75, 0.553, 0.174), 0.152 * r, 0.096 * r, id],
        [ear(1, 0.589, 0.251), 0.06 * r, 0.041 * r, id],
        [ear(1.06, 0.589, 0.276), 0, 0, id],
      ],
      {
        axis: [0, 1, 0],
        relief: (t, a) => -0.77 * fade(-Math.sin(a)) * Math.sin(Math.PI * t),
        sides: [16, 10, 6],
        steps: [3, 2, 1],
      },
    );
  }
  // Offset swept locks deliberately overlap the frontal dome. One broad
  // centre lock remains recognizable even when side wisps are culled.
  for (let i = -3; i <= 3; i++) {
    const x = 0.082 * i,
      end = 0.45 + p.forelock * (0.658 + 0.258 * Math.cos(i * 4)),
      k = i === 0 ? 1 : 0.41;
    d.loft(
      i === 0 ? "forelock" : "forelock." + String(i + 4),
      "mane",
      "head",
      "fur",
      mul(hair, 0.74 + 0.22 * Math.cos(i) ** 2),
      [
        [pt(x, 0.617, -0.349), 0, 0, "head"],
        [pt(x, 0.804, 0.102), 0.267 * r * k, 0.132 * r, "head"],
        [f.at(x - 0.024, 1.113, 0.332), 0.263 * r * k, 0.089 * r, "head"],
        [
          f.at(x - 0.143, 1.124 - 0.038 * Math.sin(i * 4), end * 0.812),
          0.185 * r * k,
          0.062 * r,
          "head",
        ],
        [
          f.at(
            x - 0.219 + Math.sin(i * 4) * 0.129,
            1.039 - 0.17 * Math.abs(i) * 0.096 - 0.24 * fade((end - 1.08) / 0.68),
            end,
          ),
          0,
          0,
          "head",
        ],
      ],
      { sides: [8, 6, 4], steps: [2, 2, 1], last: i === 0 ? 2 : Math.abs(i) < 2 ? 1 : 0 },
    );
  }
  if (p.bridle) bridle(d, p, r, f);
}

/** @param d - Assembly. @param p - Leather colour. @param r - Scaled cheek.
 * @param f - The same nasal sections that shape the skull. The noseband
 * follows upper and lower skin while the free jaws pivot ahead of it. */
function bridle(d: Anatomy, p: Horse, r: number, f: Frame) {
  const leather = rgb(p.leather);
  d.part("noseband", "bridle", "head", f.at(0, 0, 2.24), "leather", 2, (mesh, lod) => {
    mesh.grid(
      ([32, 18, 10] as const)[lod],
      4,
      (u, v) => {
        const a = u * 2 * Math.PI,
          sin = Math.sin(a),
          cos = Math.cos(a);
        const { s, w, top, bottom, seal } = f.section(6.7 + 0.61 * v);
        const allowance = v === 0 || v === 1 ? -0.034 : 0.036;
        const point = f.at(
          cos * (w + allowance),
          seal + sin * ((sin > 0 ? top - seal : seal - bottom) + allowance),
          s,
        );
        const edge = f.edge(s, sin >= 0);
        return mesh.vertex(
          point,
          "head",
          {
            jawOpen: f.open(
              point,
              sin >= 0 ? edge * (1 - fade(sin / 0.8)) : edge + (1 - edge) * fade(-sin),
            ),
          },
          leather,
        );
      },
      true,
    );
  });
  for (const [sign, label] of sides) {
    const end = f.at(sign * 0.567, 0.095, 2.24);
    d.loft(
      label + "Cheekpiece",
      "bridle",
      "noseband",
      "leather",
      leather,
      [
        [f.at(sign * 0.358, 0.66, -0.249), 0, 0, "head"],
        [f.at(sign * 0.768, 0.433, 0.076), 0.056 * r, 0.059 * r, "head"],
        [f.at(sign * 0.867, 0.157, 0.72), 0.047 * r, 0.063 * r, "head"],
        [f.at(sign * 0.731, 0.109, 1.43), 0.05 * r, 0.065 * r, "head"],
        [end, 0.047 * r, 0.059 * r, "head"],
        [f.at(sign * 0.497, 0.072, 2.337), 0, 0, "head"],
      ],
      {
        axis: f.along,
        morph: (point, t) => ({ jawOpen: f.open(point, 0.46 * fade((t - 0.36) * 1.9)) }),
      },
    );
    d.oval(
      label + "Ring",
      "buckle",
      "noseband",
      "fitting",
      rgb(0xca9842),
      end,
      [0.057 * r, 0.104 * r, 0.104 * r],
      "head",
      { morph: (point) => ({ jawOpen: f.open(point, 0.46) }) },
    );
  }
}
