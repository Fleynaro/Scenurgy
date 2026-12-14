import { measured } from "../base/registration";
import type { Draft, Mesh, Skin, V } from "../mesh";
import { claw } from "../../species/body-growth";
import { traitsOf } from "../../species/traits";
import {
  along,
  bell,
  cap,
  loft,
  mix,
  pair,
  panel,
  rollSkin,
  prefix,
  smooth,
  type Frame,
  type Level,
  type Side,
} from "./frame";
import { armhole, legEase, topEase, trunkPoint } from "./trunk";
import { extremity } from "../base/extremities";
import { sleeveCut } from "./parameters";

/** @param r - Current body and edition.
 * @returns Humeral radius in reference mm, separate from the rig's
 * clearance estimate. Slicing the two Studio arms perpendicular to the
 * local shaft at 68% of shoulder-to-elbow gives 95.57 / 79.56 mm across
 * (male / female). A horizontal slice would include their abducted pose.
 * Transfer the difference from the neutral 85.08 / 75.08 mm drawing,
 * not an absolute size: independent muscle, fat and arm pins still apply.
 * No shift of the elbow, grip or shoulder is needed when changing clothes. */
function upperRadius(r: Frame) {
  return r.biceps + (r.studio ? mix(5.245, 2.24, r.p.femininity) : 0);
}

/** @param r - Rest frame. @param s - Side. @param u - Circumference fraction.
 * @param t - Normalized length, 0 at the shoulder, 1 at the elbow and 2 at
 * the wrist. @param ease - Clothing allowance in mm.
 * @returns Bind position and weights. A mildly inclined section puts the
 * elbow crease in front and carries the wrist plane into the palm. */
export function section(r: Frame, s: Side, u: number, t: number, ease: number): readonly [V, Skin] {
  const { p, biceps: b } = r;
  const a = u * 2 * Math.PI,
    sn = Math.sin(a),
    cs = Math.cos(a);
  const id = prefix(s);
  const at = t <= 1 ? along(r.armRoot, r.elbow, t) : along(r.elbow, r.wrist, t - 1);
  // Use distinct transverse and sagittal radii. The elbow and wrist depend
  // mostly on the frame. Only the proximal third of the forearm carries the
  // muscle belly. Defining its *target radius* avoids adding a second copy
  // of the whole muscle on top of an already enlarged joint.
  const wrist = 18 * r.hand + 2 * p.fat;
  // Knitwear bridges the inside of the elbow. Keep this proportional to
  // the gap between bone and belly so small frames do not gain a bulb.
  const relief = 1 / (1 + ease / 7);
  // The source extensor crest is about 90 / 82 mm across. Reserve
  // 3–6 mm for the ridges and oblique contours below, then up to 3 mm
  // for contact at the waist. Treat the forearm as a stiffer section:
  // transfer a quarter of the edited deviation from its neutral build.
  // Keep the more generous old crest on bulky arms; on very slim
  // frames leave a 3% allowance below the upper arm for the ridges.
  const girthDelta = b - (42.54 - 5 * p.femininity);
  const belly = upperRadius(r);
  const peak = r.studio
    ? Math.min(
        0.97 * belly,
        Math.max(0.74 * b + 4, mix(40.5, 38, p.femininity) + 0.25 * girthDelta),
      )
    : 0.74 * b + 4;
  const bone = r.studio
    ? Math.min(peak, 40 + 0.36 * girthDelta + 2 * p.fat)
    : Math.min(25 + 0.22 * b + 2 * p.fat, b * 0.84 + 1);
  const elbow = mix(bone, Math.max(bone, peak), 0.83 * (1 - relief));
  // Keep the source breadth through its measurement station, then round
  // into the shared elbow. The forearm still uses its own radial profile.
  const upper = mix(belly, elbow, smooth(r.studio ? 0.68 : 0.57, 1, t));
  // Delay the taper on the more cylindrical source forearm. A soft
  // return to the unchanged wrist socket keeps every glove/hand welded.
  const lower = mix(
    mix(elbow, peak, smooth(1, 1.26, t)),
    wrist,
    r.studio ? smooth(mix(1.42, 1.31, p.femininity), 2, t) : smooth(1.2, 1.95, t),
  );
  // The olecranon projects behind a small anterior hollow. Extend the
  // biceps and triceps along depth, not width. The two extensor masses
  // peak at different heights. Let loose sleeves bridge these hollows.
  const biceps = bell((t - (cs > 0 ? 0.61 : 0.54)) / 0.235);
  const extensor = bell((t - (1.24 - 0.055 * sn)) / 0.21);
  const crease = bell((t - 1) / 0.086);
  const flex = biceps * b * (0.08 + p.muscle * (cs > 0 ? 0.14 : 0.08));
  const radius = t <= 1 ? upper : lower;
  // Spread the wrist along +Z to meet the breadth of the palm. Forearm
  // cross-sections turn slightly oblique as the thumb moves anteriorly.
  // The 44 radian fold phase gives about two ripples across the elbow.
  const wrinkle = ease * p.fit * Math.sin(t * 44 + sn * 2) * bell((t - 1.17) / 0.24) * 0.13;
  // The source rests with abducted arms. Transfer its non-circular
  // section, not that pose or the enlarged projection of an oblique arm.
  // Compare opposite radii so even independent sizing and sleeve allowance
  // keep the previous width constraint and pose-independent wrist socket.
  const scan = r.studio ? measured("arm", p.femininity, u * 32, t * 20) : 0;
  const axial = r.studio
    ? 0.5 * (measured("arm", p.femininity, 8, t * 20) + measured("arm", p.femininity, 24, t * 20))
    : 1;
  const ridge = (scan - axial) * smooth(0.23, 0.6, t) * smooth(1.99, 1.7, t) * 0.72 * relief;
  const width =
    radius +
    ease +
    wrinkle +
    relief * (1.6 * extensor + 1.3 * crease * sn ** 2) +
    (r.studio ? ridge : 0);
  const depth =
    radius +
    ease +
    wrinkle +
    relief * (flex + 4 * extensor - 3.5 * crease * cs) +
    9 * r.hand * smooth(1.36, 1.95, t) +
    (r.studio ? ridge : 0);
  // Orient the section along the actual skeleton. A tangent (dx,-dy,dz)
  // is perpendicular to a displacement (a,(dx*a+dz*c)/dy,c). Blend the
  // two slopes around the elbow and soften the tilt near the palm.
  const alongFore = smooth(0.84, 1.22, t);
  const slope = (axis: 0 | 2) =>
    mix(
      (r.elbow[axis] - r.armRoot[axis]) / (r.armRoot[1] - r.elbow[1]),
      (r.wrist[axis] - r.elbow[axis]) / (r.elbow[1] - r.wrist[1]),
      alongFore,
    );
  const tilt = 1 - 0.5 * smooth(1.72, 2, t);
  const y = at[1] + (width * sn * slope(0) + depth * cs * slope(2)) * tilt;
  // A long arm crosses the waistband before it reaches the wrist. Use
  // the height of this tilted sample, not just the bone centre. Include
  // the lower garment through the iliac crest (station 129) and fade its
  // influence by the waist (253). The upper shell can reach the fork on
  // a tailored jacket. Limit that allowance below the trouser seam.
  const station = (y - r.y(0)) / (r.y(1) - r.y(0));
  const allowance = Math.max(
    topEase(r) * smooth(-60, 24, station),
    legEase(r) * smooth(253, 129, station),
  );
  const edge = trunkPoint(r, 0.5, station, allowance)[0];
  // Reserve 4 mm for bound edges, plus up to 9 mm for diagonal fabric
  // folds away from the sampled midline. Taper to the unchanged anatomy
  // at the wrist. This is a bind-pose envelope, not dynamic collision.
  const margin = 4 + (allowance > 0 ? 9 * p.fit : 0);
  const offset = Math.max(0, edge + width + margin - at[0]) * (1 - smooth(1.89, 2, t));
  // Keep the medial edge clear without subtracting that entire allowance
  // from the diameter. Near the ribs a lined coat could otherwise consume
  // half a sleeve, making it thinner than the same bare arm. Allow skin
  // to yield by 3% of diameter plus up to 80% of *one* textile allowance,
  // then move the ring rather than flattening it. The affine correction
  // is zero on the medial rail, so changing it cannot move that rail into
  // the body. Retained drawings keep the original compression formula.
  const compress = Math.min(
    r.studio ? 0.06 * radius + 0.8 * ease : width * (1 - smooth(1, 1.4, t) / 3),
    offset,
  );
  const pos: V = [at[0] + width * sn + offset - 0.5 * (1 + sn) * compress, y, at[2] + depth * cs];
  const skin =
    t < 1.5
      ? pair(id + "UpperArm", id + "Forearm", smooth(0.81, 1.17, t))
      : pair(id + "Forearm", id + "Hand", smooth(1.86, 2.14, t));
  return [
    r.point(pos, s),
    r.legacyRig ? skin : rollSkin(skin, id + (t < 1 ? "UpperArm" : "Forearm"), t % 1),
  ];
}

/** @param a - Triangle origin. @param b - First edge. @param c - Second edge.
 * @param d - Witness. @returns Six times the signed tetrahedral volume.
 * Only signs matter; do not normalize the short edges of a creased axilla. */
function volume(a: V, b: V, c: V, d: V) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return (
    (y * w - z * v) * (d[0] - a[0]) +
    (z * u - x * w) * (d[1] - a[1]) +
    (x * v - y * u) * (d[2] - a[2])
  );
}

/** @param a - Triangle origin. @param b - Second vertex. @param c - Third vertex.
 * @param p - Rib edge start. @param q - Rib edge end.
 * @returns Whether the edge passes through the face (either winding).
 * Reject a tangent or coplanar edge; mere contact is not a crossing. */
function pierces(a: V, b: V, c: V, p: V, q: V) {
  if (volume(a, b, c, p) * volume(a, b, c, q) >= 0) return false;
  const u = volume(p, q, a, b),
    v = volume(p, q, b, c),
    w = volume(p, q, c, a);
  return u * v > 0 && v * w > 0;
}

/** @param sides - Current shoulder ring tessellation.
 * @param edge - Exact lower armhole boundary shared with the chest.
 * @param first - First interior shoulder ring.
 * @param next - Second interior shoulder ring.
 * @returns Whether a nonadjacent inner face cuts through a real rib edge. */
function medialCrossing(
  sides: number,
  edge: (u: number) => readonly [V, Skin],
  first: (u: number) => readonly [V, Skin],
  next: (u: number) => readonly [V, Skin],
) {
  // 5/8..7/8 turns from posterior to anterior across the top row of the ribs.
  // This is a sampled polyline, not a continuous ellipse. Test the same diagonal
  // used by loft, on at most eight quads. Never intersect the welded first strip.
  const row = (sample: typeof edge) =>
    Array.from({ length: sides / 4 + 1 }, (_, i) => sample(5 / 8 + i / sides)[0]);
  const rim = row(edge),
    start = row(first),
    end = row(next);
  for (let i = 1; i < start.length; i++) {
    const a = start[i - 1],
      b = start[i],
      c = end[i],
      d = end[i - 1];
    if (!a || !b || !c || !d) throw Error("Incomplete shoulder strip");
    for (let j = 1; j < rim.length; j++) {
      const p = rim[j - 1],
        q = rim[j];
      if (p && q && (pierces(a, b, c, p, q) || pierces(a, c, d, p, q))) return true;
    }
  }
  return false;
}

/** @param r - Rest frame. @param s - Side. @param ease - Sleeve thickness in mm.
 * @param lod - Actual tessellation of the shoulder and the trunk.
 * @returns Sampling functions for the shoulder and the exposed armhole.
 * A shoulder turns the section plane through nearly 90 degrees. Its upper
 * edge travels out over the deltoid while the lower edge descends just a
 * few millimetres into the inside of the arm. Solve this once per draw. */
function shoulderChart(r: Frame, s: Side, ease: number, lod: Level) {
  const { armRoot, elbow, biceps: b } = r;
  const id = prefix(s);
  const radius = b + ease;
  // Lateral and medial edges meet the ordinary upper-arm sweep at t=0.6.
  // The small relief of the last two outer rows defines the deltoid notch.
  const end = along(armRoot, elbow, 0.6);
  // The tank cuts lower than the shirt. Begin at the real medial edge
  // so all longitudinal stations turn around the same opening even on
  // short arms. Convert the already-scaled seam back to reference mm.
  const pit = armhole(r, 1, 0.75)[0];
  const scale = r.p.height / 1760;
  const armpit = pit[0] / scale;
  const low = pit[1] / scale;
  const high = r.y(638) + ease * 0.24;
  const x = armRoot[0];
  // In the horizontal-arm pose the height of a point relative to
  // the shoulder is (dy*x + dx*y)/length. Solve for x at a chosen
  // height to keep the deltoid continuous for long and short arms.
  const dx = elbow[0] - x,
    dy = armRoot[1] - elbow[1];
  const outside = (y: number, amount: number) =>
    x + (Math.hypot(dx, dy) * radius * amount - dx * (y - armRoot[1])) / dy;
  const outerA = mix(high, end[1], 0.61),
    outerB = mix(high, end[1], 0.79);
  // Sweep inwards towards the actual section, including any compression
  // against loose cloth. Only the outer rail needs to round the deltoid.
  const inner = section(r, 1, 0.75, 0.6, ease)[0];
  const ix = inner[0] / scale,
    iy = inner[1] / scale;
  // The first free arm ring includes the actual skin or sleeve clearance.
  // Feed the resulting lateral shift back up the deltoid, not into the
  // seam. Following this rail prevents a second pinch where the shoulder
  // chart meets the free sweep. Round the transition across the cap, with
  // most lateral travel complete at the broadest point (fourth control).
  // Leave both initial seam strips alone: those carry the fitted shirt's
  // fold clearance over the ribs even on a broad, short-necked hybrid.
  const shift = r.studio ? section(r, 1, 0.25, 0.6, ease)[0][0] / scale - end[0] - radius : 0;
  // [outer X, inner X, outer Y, inner Y, depth, upper-arm influence].
  // Follow the clavicle down to the widest point 53 mm below its ridge,
  // then draw in gently. Fractions on the medial rail distribute samples
  // through the short axillary arc without reversing their vertical order.
  const stations: readonly (readonly [number, number, number, number, number, number])[] = [
    [x - 0.36 * b, armpit + 2, high, mix(low, iy, 0.1), 1.05 * radius, 0.18],
    [x + 0.18 * radius, armpit + 5, high - 5, mix(low, iy, 0.18), 1.12 * radius, 0.36],
    [x + 0.83 * radius, armpit + 8, high - 17, mix(low, iy, 0.27), 1.17 * radius, 0.73],
    [
      x + 1.07 * radius,
      mix(armpit + 10, ix, 0.27),
      high - 53,
      mix(low, iy, 0.4),
      1.16 * radius,
      0.91,
    ],
    [
      outside(outerA, 1.075),
      mix(armpit + 10, ix, 0.58),
      outerA,
      mix(low, iy, 0.6),
      1.1 * radius,
      1,
    ],
    [
      outside(outerB, 1.01),
      mix(armpit + 10, ix, 0.87),
      outerB,
      mix(low, iy, 0.84),
      1.09 * radius,
      1,
    ],
  ];
  /** @param index - Station, fractional on close inspection.
   * @returns A closed section sampler. A quadratic B-spline rounds the
   * outer contour and interpolates skin weights with the same nonnegative
   * basis. Repeat the endpoints to avoid extrapolating across either join. */
  const ring = (index: number) => {
    const i = Math.round(index) - 1;
    const t = index - 1 - i;
    const row = stations[i];
    if (!row) throw Error("Missing shoulder station");
    const prev = stations[i - 1] ?? row,
      next = stations[i + 1] ?? row;
    const value = (k: 0 | 1 | 2 | 3 | 4 | 5) =>
      row[k] +
      (prev[k] - row[k]) * 0.5 * (0.5 - t) ** 2 +
      (next[k] - row[k]) * 0.5 * (0.5 + t) ** 2;
    const roll = smooth(2, 5, index);
    const ox = value(0) + shift * roll,
      ix = value(1),
      oy = value(2),
      iy = value(3),
      depth = value(4) + (upperRadius(r) - b) * roll,
      bend = value(5);
    /** @param u - Turn about the arm. @returns Skin sample in asset metres. */
    return (u: number): readonly [V, Skin] => {
      const a = u * 2 * Math.PI,
        sn = Math.sin(a),
        cs = Math.cos(a);
      const v = (sn + 1) / 2;
      const pos = r.point([mix(ix, ox, v), mix(iy, oy, v), mix(-9, end[2], bend) + depth * cs], s);
      // Keep the shoulder apex on the clavicle during abduction. Below it,
      // blend into the upper arm while still following the exact armhole.
      const load = bend * (1 - Math.max(0, sn) ** 2 * smooth(3.65, 2.2, index));
      const bone = id + "UpperArm";
      if (index < 3) {
        const [edge, source] = armhole(r, s, u);
        const sample = along(edge, pos, Math.min(1, index * 0.37));
        // The first strip turns almost parallel to the straight rib
        // edge on short arms. Near the exact level crossing this makes
        // one triangle too shallow to carry even a compressed underlayer.
        // Round its interior corner outward, never the shared boundary.
        const relief =
          r.studio && r.p.top === "none" && index === 1 && u > 0.625 && u < 0.875
            ? smooth(0.5 * scale, 0, Math.abs(sample[1] - edge[1])) * scale * 0.8
            : 0;
        const at: V = relief ? [sample[0] + s * relief, sample[1], sample[2]] : sample;
        if (typeof source === "string") return [at, pair(source, bone, load)];
        return [at, [...source.map(([key, w]) => [key, w * (1 - load)] as const), [bone, load]]];
      }
      return [pos, pair(id + "Shoulder", bone, load)];
    };
  };
  const first = ring(1);
  /** @param u - Turn about the arm. @returns Exposed shoulder boundary.
   * The tank uses up to 8 mm of the first strip as edging. Limit it to
   * half the strip at the tightest curve under the arm. */
  const boundEdge = (u: number): readonly [V, Skin] => {
    const edge = armhole(r, s, u);
    if (r.p.top !== "tank") return edge;
    const [a, skin] = edge;
    const [b] = first(u);
    const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const allowance = r.point([8, 0, 0])[0];
    return [along(a, b, Math.min(0.5, allowance / length)), skin];
  };
  // Dressed and retained charts, and openings without an actual piercing,
  // keep their original samples. At far distance the sweep omits station 1.
  if (
    r.legacyRig ||
    r.p.top !== "none" ||
    !medialCrossing(4 * panel(lod), boundEdge, lod === 2 ? ring(2) : first, ring(lod === 2 ? 3 : 2))
  )
    return { ring, boundEdge };

  // Reserve two opposing 4 reference mm bound edges plus 2 mm for an oblique chord.
  // Limit the sculpt to a sixth of the limb diameter even on tiny frames.
  const relief = Math.min(10, b / 3) * scale;
  /** @param index - Actual shoulder station; the sewn rim is not a station.
   * @returns Original weights and a locally relieved medial rail. A quartic
   * lobe leaves the outer deltoid unchanged. Taper to zero with zero slope
   * before the unchanged biceps sweep. Displace after interpolation: the
   * first station only reaches 37% of its target. */
  const adjusted = (index: number) => {
    const sample = ring(index);
    const shift = s * relief * smooth(6, 1, index);
    return (u: number): readonly [V, Skin] => {
      const [[x, y, z], skin] = sample(u);
      const medial = (1 - Math.sin(u * 2 * Math.PI)) / 2;
      return [[x + shift * medial ** 4, y, z], skin];
    };
  };
  return { ring: adjusted, boundEdge };
}

/** @param d - Semantic inventory. @param r - Rest frame. @param s - Side.
 * The sleeve endpoint is a change of material on the same articulated
 * surface. It has a finished cuff, including a short inward return. */
export function arms(d: Draft, r: Frame, s: Side) {
  const id = prefix(s),
    { p } = r;
  const cut = sleeveCut(p),
    short = cut === "short",
    full = cut === "long",
    sleeve = full || short;
  // Sleeve ease follows fabric weight and fit. Relative to the trunk, the
  // upper arm is closer cut. The bomber retains extra volume above its rib.
  const ease = sleeve ? topEase(r) * (p.top === "bomber" ? 0.87 : 0.68) : 0;
  // Reserve the distal 25 mm for a visible glove band. Long sleeves end
  // at the glove's upper edge without overlapping it or hiding a skin tube.
  const glove = p.gloves !== "none";
  const finish = glove ? 1.9 : 2;
  const start = short ? 0.6 : finish - (p.top === "suit" ? 0.08 : 0.145);
  const stop = short ? 0.67 : finish;
  const upper = id + (sleeve ? "Sleeve" : "UpperArm");
  if (p.top === "tank") {
    d.part(id + "Armhole", "Hem", "top", armhole(r, s, 0.25)[0], "shirtTrim", 2, (m, l) => {
      const { boundEdge } = shoulderChart(r, s, ease, l);
      loft(
        m,
        4 * panel(l),
        [false, true],
        (u, outer) => m.weld(...(outer ? boundEdge(u) : armhole(r, s, u))),
        s === 1,
      );
    });
  }
  d.part(
    upper,
    sleeve ? "Sleeve" : "UpperArm",
    sleeve ? "top" : "torso",
    r.point(r.armRoot, s),
    sleeve ? "shirt" : "skin",
    2,
    (m, l) => {
      const { ring, boundEdge } = shoulderChart(r, s, ease, l);
      const steps =
        l === 0 ? [1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6] : l === 1 ? [1, 2, 3, 4, 5, 6] : [2, 3, 4.5, 6];
      const rows = short ? [0.6] : l === 2 ? [0.6, 0.82, 1] : [0.6, 0.69, 0.78, 0.87, 0.94, 1];
      loft(
        m,
        4 * panel(l),
        [
          boundEdge,
          ...steps.map(ring),
          ...rows.map((t) => (u: number) => section(r, s, u, t, ease)),
        ],
        (u, sample) => m.weld(...sample(u)),
        s === 1,
      );
    },
  );
  if (short) {
    d.part(
      id + "UpperArm",
      "UpperArm",
      "torso",
      r.point(along(r.armRoot, r.elbow, 0.77), s),
      "skin",
      2,
      (m, l) => {
        loft(
          m,
          4 * panel(l),
          l === 2 ? [0.67, 0.84, 1] : [0.67, 0.75, 0.84, 0.93, 1],
          (u, t) => m.weld(...section(r, s, u, t, 0)),
          s === 1,
        );
      },
    );
  }
  d.part(
    id + (full ? "LowerSleeve" : "Forearm"),
    full ? "Sleeve" : "Forearm",
    full ? upper : id + "UpperArm",
    r.point(r.elbow, s),
    full ? "shirt" : "skin",
    2,
    (m, l) => {
      const rows =
        l === 0
          ? [1, 1.05, 1.11, 1.18, 1.26, 1.35, 1.44, 1.53, 1.65, 1.735]
          : l === 1
            ? [1, 1.11, 1.23, 1.36, 1.55, 1.74]
            : [1, 1.23, 1.47, 1.71];
      loft(
        m,
        4 * panel(l),
        [...rows, ...(full ? [start] : glove ? [finish] : [1.88, finish])],
        (u, t) => m.weld(...section(r, s, u, t, full ? ease : 0)),
        s === 1,
      );
    },
  );
  if (sleeve) {
    // Let a broad sleeve end in a proportionate cuff instead of
    // immediately pinching down to a fixed small wrist radius.
    const cuff = short ? ease + 1 : 4 + ease * 0.48;
    const centre = short
      ? along(r.armRoot, r.elbow, 0.635)
      : along(r.elbow, r.wrist, (start + stop) / 2 - 1);
    const paint = p.top === "suit" ? "dressShirt" : "shirtTrim";
    d.part(id + "Cuff", "Cuff", upper, r.point(centre, s), paint, 2, (m, l) => {
      // A 3–5 mm folded return gives the edge thickness in profile.
      const rows: readonly (readonly [number, number])[] = [
        [start, ease],
        [start + 0.015, cuff],
        [stop - 0.012, cuff],
        [stop, 0],
      ];
      loft(m, 4 * panel(l), rows, (u, [t, e]) => m.weld(...section(r, s, u, t, e)), s === 1);
    });
  }
  hand(d, r, s, finish);
}

/** @param d - Inventory. @param r - Frame. @param s - Side.
 * @param finish - Forearm station ending the sleeve or skin.
 * Flatten the palm against the leg and spread the metacarpals along +Z.
 * Keep the hand datum even when its entire optical surface is leather. */
function hand(d: Draft, r: Frame, s: Side, finish: number) {
  const id = prefix(s) + "Hand";
  const { wrist, point, hand: h } = r;
  const covered = r.p.gloves !== "none";
  const palm = covered ? prefix(s) + "Glove" : id;
  const shell = covered ? 1.6 : 0; // Thin leather in reference mm.
  if (covered) d.group(id, "Hand", "body", point(wrist, s));
  /** @param x - Lateral mm. @param y - Distance down from wrist. @param z - Forward mm.
   * @returns A point in asset metres in the hand's slightly inclined frame. */
  const local = (x: number, y: number, z: number) =>
    point(
      [
        // Pronation moves the thumb towards the thigh by 19 mm per
        // 100 mm of breadth. Ramp it in over the heel of the hand,
        // preserving the exact wrist and the forearm's forward lean.
        wrist[0] + h * (x - 0.19 * z * smooth(0, 55, y) + 0.025 * y),
        wrist[1] + h * (-y + 0.09 * x + 0.12 * z),
        wrist[2] + h * (z + 0.19 * x * smooth(0, 55, y) + 0.105 * y),
      ],
      s,
    );
  const sculpt =
    r.studio && !covered
      ? extremity(
          r,
          s,
          "hand",
          ([x, y, z]) => local(x, y, z),
          (u) => section(r, s, u, 2, 0),
        )
      : undefined;
  d.part(
    palm,
    covered ? "Glove" : "Hand",
    covered ? id : "body",
    point(wrist, s),
    covered ? "glove" : "skin",
    2,
    (m, l) => {
      if (sculpt && l === 0) {
        sculpt(m, "");
        return;
      }
      // Each row gives distance from the wrist, thickness, breadth and forward
      // bias. The palm closes inside the four finger roots.
      const rows: readonly (readonly [number, number, number, number])[] = [
        [0, 0, 0, 0],
        [14, 19, 33, 3],
        [34, 21, 38, 4],
        [53, 20, 41, 2],
        [71, 17, 42, 0],
        [86, 15, 40, 1],
        [95, 10, 35, 3],
      ];
      const n = 4 * panel(l);
      const sample = (u: number, [y, x, z, f]: readonly [number, number, number, number]) => {
        if (y === 0) return m.weld(...section(r, s, u, 2, shell));
        const a = u * 2 * Math.PI;
        const px = Math.sin(a) * (1 + 0.22 * Math.cos(a) ** 2);
        return m.weld(
          local((x + shell) * px, y, (z + shell) * Math.cos(a) + f),
          pair(prefix(s) + "Forearm", id, smooth(-30, 30, y)),
        );
      };
      loft(m, n, l === 2 ? rows.filter((_, i) => i % 2 === 0) : rows, sample, s === 1);
      cap(m, n, m.vertex(local(0, 98, 3), id), (u) => sample(u, [95, 10, 35, 3]), s === 1);
    },
  );
  if (covered) {
    // A rolled edge rises 4 mm from the same terminal ring that closes
    // either the sleeve or forearm. The distal ring is shared with the
    // glove palm, including the elbow-to-wrist skinning partition.
    d.part(
      palm + ".cuff",
      "Cuff",
      palm,
      point(along(r.elbow, wrist, 0.95), s),
      "gloveTrim",
      2,
      (m, l) => {
        const rows: readonly (readonly [number, number])[] = [
          [finish, 0],
          [finish + 0.012, 4],
          [1.978, 4],
          [2, shell],
        ];
        loft(m, 4 * panel(l), rows, (u, [t, e]) => m.weld(...section(r, s, u, t, e)), s === 1);
      },
    );
  }
  // Name, forward offset, knuckle distance, articulated length and radius
  // in the reference palm. The thumb starts closer to the wrist.
  const digits = [
    ["Thumb", 25, 35, 70, 11.5],
    ["Index", 29, 86, 84, 9.7],
    ["Middle", 9, 88, 93, 9.8],
    ["Ring", -11, 86, 87, 9.1],
    ["Little", -29, 81, 72, 8.1],
  ] as const;
  const strength = traitsOf(r.p)?.claws ?? 0;
  for (const [name, z, start, length, radius] of digits) {
    const key = prefix(s) + name,
      thumb = name === "Thumb";
    /** @param t - Digit fraction. @param x - Local width. @param depth - Local depth.
     * @returns Position on a curling finger. The thumb opposes the fingers
     * and opens anteriorly. The other tips turn slightly towards the palm. */
    const at = (t: number, x = 0, depth = 0): V =>
      local(
        x - (thumb ? 7 + 12 * t : (21 - z * 0.18) * t * t),
        start + t * length,
        z + depth + (thumb ? 42 * t - 13 * t * t : z * 0.12 * t),
      );
    // Proximal, intermediate and terminal phalanges have independent pivots.
    d.joint(key + "1", id, at(0));
    d.joint(key + "2", key + "1", at(0.44));
    d.joint(key + "3", key + "2", at(0.74));
    // The open glove ends at the first bend. Both sides evaluate that
    // same material boundary, never a second finger underneath the glove.
    const open = r.p.gloves === "fingerless";
    if (covered)
      d.part(palm + name, thumb ? "GloveThumb" : "GloveFinger", palm, at(0), "glove", 2, (m, l) => {
        digit(m, l, s, key, id, at, radius, open ? "base" : "whole", shell);
      });
    if (!covered || open) {
      d.part(key, thumb ? "Thumb" : "Finger", id, at(open ? 0.44 : 0), "skin", 2, (m, l) => {
        if (sculpt && l === 0) {
          sculpt(m, name);
          return;
        }
        digit(m, l, s, key, id, at, radius, open ? "tip" : "whole", 0);
      });
      if (strength >= 0.005) {
        // The last 10% of the pad is rigid. Start just underneath its
        // outer face and continue the curling axis up to 24 mm beyond it.
        const tip = 1 + (24 * strength) / length;
        claw(
          d,
          key,
          key + "3",
          at(0.9, radius * 0.4),
          at(tip),
          point([radius * h * (0.3 + 0.31 * strength), 0, 0])[0],
          s,
        );
      }
    }
  }
}

/** @param m - Stream. @param l - Detail. @param s - Reflection.
 * @param key - Digit joint prefix. @param palm - Wrist joint.
 * @param at - Local-to-asset map. @param radius - Root radius in mm.
 * @param span - Complete digit or one side of the fingerless boundary.
 * @param shell - Leather wall thickness in reference mm, zero for skin.
 * Blend on the two sides of each knuckle. Keep separate silhouettes even
 * at a distance, with progressively fewer sections and meridians. */
function digit(
  m: Mesh,
  l: Level,
  s: Side,
  key: string,
  palm: string,
  at: (t: number, x: number, z: number) => V,
  radius: number,
  span: "whole" | "base" | "tip",
  shell: number,
) {
  // Eight, six and four meridians keep the principal axes sampled. On
  // a 10 mm finger, eight sides give <0.8 mm chordal error at the root.
  const n = panel(l);
  const sample = (u: number, t: number) => {
    const a = u * 2 * Math.PI;
    const joint =
      t < 0.24
        ? pair(palm, key + "1", smooth(-0.07, 0.18, t))
        : t < 0.61
          ? pair(key + "1", key + "2", smooth(0.31, 0.55, t))
          : pair(key + "2", key + "3", smooth(0.64, 0.85, t));
    // Return to the shared skin radius exactly at the exposed knuckle.
    const size =
      (radius + (span === "base" && t === 0.44 ? 0 : shell)) *
      (1 - 0.22 * t + 0.06 * bell((t - 0.44) / 0.08) - 0.34 * smooth(0.89, 0.985, t));
    return m.weld(at(t, size * Math.sin(a), size * Math.cos(a)), joint);
  };
  const rows =
    l === 0
      ? [-0.065, 0.15, 0.36, 0.44, 0.56, 0.74, 0.9, 0.985]
      : l === 1
        ? [-0.065, 0.18, 0.44, 0.74, 0.92, 0.985]
        : [-0.065, 0.44, 0.74, 0.96];
  // The buried root extends into the palm, while the final ring tapers
  // onto a single pole. Preserve both knuckle stations even at a distance.
  const visible =
    span === "whole" ? rows : rows.filter((t) => (span === "base" ? t <= 0.44 : t >= 0.44));
  loft(m, n, visible, sample, s === 1);
  if (span === "base") return;
  const end = l === 2 ? 0.96 : 0.985;
  cap(m, n, m.vertex(at(1, 0, 0), key + "3"), (u) => sample(u, end), s === 1);
}
