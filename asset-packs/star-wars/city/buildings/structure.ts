import { adorn } from "./relief";
import { fasteners, undercroft } from "./assembly";
import type { Skyline } from "./batches";
import type { Lod, Section } from "./controls";
import { corner, Loft, type Mount, type Station } from "./loft";
import type { Finish } from "./stock";

type Course = readonly [name: string, stock: Finish, station: Station];
const fraction = (p: number) => p * 0.01;

/** Build the shaft and cap from the same vertical grammar. Dimensions of
 * each subsequent stage are relative to the remaining height, so even a
 * high podium plus a tall crown and a long spire cannot invert a course.
 * @param f - Current tower. */
function spine(f: Loft) {
  const { p, wall, panes, lod } = f;
  const foot = fraction(p.podium),
    top = 1 - fraction(p.mast),
    seat = foot + (top - foot) * (1 - fraction(p.crown));
  const shift = (1 - fraction(p.waist)) * fraction(p.jog);
  const layers: Course[] = [
    ["bearing", wall, [foot * 0.44, p.apron * 0.0098]],
    ["apron", "steel", [foot * 0.8, p.baseTop * 0.01]],
    ["cornice", "strut", [foot, p.baseTop * 0.01]],
    ["springer", "slate", [foot + (seat - foot) * 0.04, p.waist * 0.01]],
  ];
  const rr = (u: number, s: number) =>
    fraction(p.waist) * (1 - u * fraction(p.taper)) * (1 - s * fraction(p.setback));
  const tiers = lod === 2 ? Math.min(p.tiers, 3) : p.tiers;
  const span = ((seat - foot) * 0.96) / tiers;
  for (let i = 0; i < tiers; i++) {
    const t = (i + 1) / tiers,
      y = seat - span * (tiers - i - 1),
      x = shift * t;
    const id = "storeys." + String(Math.round(t * p.tiers));
    const r = rr(t, i / tiers),
      step = rr(t, t);
    // A knee wall can be aluminium, not luminous glazing. Keep the opaque
    // sill a real part and leave the same circuits above it on every shift.
    if (p.parapet > 0 && (lod < 2 || p.parapet > 50)) {
      const q = fraction(p.parapet) * (1 - fraction(p.band));
      const lower = rr(i / tiers, i / tiers);
      layers.push([
        id + ".knee",
        wall,
        [y - span * (1 - q), lower + (r - lower) * q, shift * ((i + q) / tiers)],
      ]);
    }
    layers.push([id + ".bays", panes, [y - span * p.band * 0.01, r, x]]);
    if (lod < 2 && p.belt > 0)
      layers.push([
        id + ".intake",
        "slate",
        [y - span * p.band * 0.006, r * (1 - fraction(p.belt)), x],
      ]);
    layers.push([id + ".ledge", wall, [y, step, x]]);
  }
  const neck = rr(1, 1),
    cap = neck + (1 - neck) * fraction(p.lip);
  const dx = shift * (1 - fraction(p.lip));
  const h = top - seat,
    underside = p.lip > 0 ? 0.08 + fraction(p.lock) * 0.53 : 0.04;
  undercroft(f, foot, seat, seat + h * underside, neck, cap, dx, shift);
  if (lod < 2 && p.lip > 12) {
    layers.push(
      ["soffit", "slate", [seat + h * underside * 0.29, cap * 0.788, dx]],
      ["soffit-band", "brass", [seat + h * underside * 0.37, cap * 0.83, dx]],
    );
  }
  layers.push([
    "capital",
    p.knuckle > 0 ? "seam" : "steel",
    [seat + h * underside * 0.64, cap * 0.953, dx],
  ]);
  if (lod !== 2)
    layers.push([
      "gallery",
      p.lip > 0 ? panes : "slate",
      [seat + h * underside * 0.92, cap * 0.986, dx],
    ]);
  layers.push(["eave", "strut", [seat + h * underside, cap, dx]]);
  // Interpolate from a straight taper to an elliptical section. Tier
  // seams are actual interruptions in the profile, not dark paint bands.
  const roof = (t: number) =>
    cap *
    (1 -
      (1 - fraction(p.truncation)) *
        (t * (1 - fraction(p.curve)) +
          (1 - Math.sqrt(Math.max(0, 1 - t * t))) * fraction(p.curve)));
  const courses = lod === 2 ? Math.min(p.courses, 2) : p.courses;
  const samples = lod === 2 ? 1 : lod === 1 ? 2 : p.lip > 0 ? 7 : 3;
  const spring = seat + h * underside;
  const upper = top - (top - spring) * fraction(p.lanternRise);
  const roofY = (u: number) => spring + (upper - spring) * u;
  for (let j = 0; j <= courses; j++) {
    const id = "vault." + String(j);
    const t = (j + 1) / (courses + 1),
      prev = j / (courses + 1);
    const start = roof(prev),
      finish = roof(t);
    const shoulder = finish + (j === courses ? 0 : fraction(p.setbackRoof) * (start - finish));
    const band = fraction(p.fascia);
    const seamEnd = t - (j === courses ? 0.04 : 0.05 + band) / (courses + 1);
    const upperY = roofY(seamEnd);
    // Distribute the uncovered vault span between this course's radius
    // and its shoulder. A taller horizontal return leaves a real bay
    // for radial hardware and a recessed strip between adjacent skins.
    for (let i = 1; i <= samples; i++) {
      const q = i / samples;
      const r =
        start - ((start - shoulder) * (start - roof(prev + q * (t - prev)))) / (start - finish);
      layers.push([
        id + ".panel",
        p.lip > 0 ? "roof" : wall,
        [roofY(prev + (seamEnd - prev) * q), r, dx],
      ]);
    }
    if (j < courses && lod < 2) {
      fasteners(f, j, roofY(prev), upperY, start, shoulder, dx);
      const y = roofY(t);
      if (band > 0) {
        layers.push(
          [id + ".collar", "steel", [upperY + 0.13 * (y - upperY), shoulder * 0.986, dx]],
          [id + ".hardware", "seam", [upperY + 0.38 * (y - upperY), finish * 0.964, dx]],
        );
      }
      layers.push([
        id + ".thermal",
        band > 0 ? f.panes : "slate",
        [upperY + 0.62 * (y - upperY), finish * 0.98, dx],
      ]);
    }
    layers.push([id + ".rim", j === courses ? "strut" : "steel", [roofY(t), finish, dx]]);
  }
  if (p.lanternRise > 0) {
    const r = roof(1);
    layers.push(
      ["oculus.sill", "seam", [upper + (top - upper) * 0.18, r * 0.949, dx]],
      ["oculus.apron", "steel", [upper + (top - upper) * 0.32, r * 1.007, dx]],
      ["oculus.glacis", "roof", [top, r * 0.6, dx]],
    );
  }
  f.stack("core", [0, fraction(p.apron)], layers);
  // Optional paired roof hardware wraps the crown, so an ordinary shaft
  // with an overhanging circular deck and a tapered needle can share it.
  if (lod !== 2)
    for (let i = 0; i < p.posts; i += lod === 1 ? 2 : 1) {
      const a = -Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / p.posts;
      const [u, v] = corner(a, p.radius);
      const offset = cap * 0.955;
      const r = cap * 0.024;
      const x = dx + u * offset,
        z = v * offset;
      const spring = seat + h * underside;
      const tip = spring + (top - spring) * (0.04 + 0.9 * fraction(p.postHeight));
      const key = "pin." + String(i);
      f.stack(
        key,
        [seat, r * 1.4, x, z],
        [
          ["shoe", "steel", [spring, r, x, z]],
          ["flange", "strut", [spring + (tip - spring) * 0.24, r * 0.55, x, z]],
          ["spike", "steel", [spring + (tip - spring) * 0.956, r * 0.18, x, z]],
          ["beacon", "beacon", [tip, r * 0.14, x, z]],
        ],
        lod === 0 ? 8 : 4,
        33,
      );
    }
  if (p.mast > 0) {
    const count = lod === 2 ? 1 : p.needles;
    for (let i = 0; i < count; i++) {
      const a = (2 * Math.PI * i) / count,
        d = i === 0 ? 0 : Math.min(0.14, cap * fraction(p.truncation) * 0.72);
      const x = dx + d * Math.cos(a),
        z = d * Math.sin(a);
      const m = i === 0 ? Math.min(0.043, cap * 0.18) : 0.013;
      const tip = top + (1 - top) * (i === 0 ? 1 : 0.46 + 0.23 * (i % 2));
      f.stack(
        "tip." + String(i),
        [top - 0.003, m, x, z],
        [
          ["mast", "steel", [tip - (tip - top) * 0.07, m * 0.36, x, z]],
          ["lamp", "beacon", [tip, m * 0.32, x, z]],
        ],
        lod === 0 ? 8 : 4,
        100,
      );
    }
  }
}

/** Repeated satellite spines and arched buttresses wrap the main shaft.
 * @param f - Local frame. Angle, penetration and height belong to the
 * profile (not to style labels or the membership of any particular city). */
function flanks(f: Loft) {
  const { p, lod, wall, panes } = f;
  const h = 1 - fraction(p.mast);
  for (let i = 0; i < p.fins; i++) {
    if (lod === 2 && i % 2 === 1 && p.alternate > 15) continue;
    const a = (i * 2 * Math.PI) / p.fins;
    const [u, v] = corner(a, p.radius),
      r = fraction(p.breadth);
    const extent = Math.min(1 - r, p.waist * 0.009 + r * 0.46);
    const x = u * extent,
      z = v * extent;
    const y = h * fraction(p.reach) * (i % 2 === 1 ? 1 - fraction(p.alternate) : 1);
    const turn = 1 - fraction(p.arch) * 0.36;
    const wings: Course[] = [["flank", i % 2 === 0 ? panes : wall, [y * 0.72, r * 0.9, x, z]]];
    if (lod < 2) wings.push(["collar", wall, [y * 0.84, r * 0.85, x, z]]);
    wings.push(
      ["hood", "strut", [y * 0.965, r * 0.68, x * turn, z * turn]],
      ["arch", wall, [y, r * 0.34, x * turn, z * turn]],
    );
    if (lod === 0 && (p.channels || p.boss)) adorn(f, i, a, extent, r, y);
    f.stack("wing." + String(i), [0, r, x, z], wings, lod === 0 ? 10 : lod === 1 ? 6 : 4, p.radius);
  }
  if (lod === 2) return;
  // Projecting mullions bridge the podium and arc towards the roof. Cap
  // their dimensions inside the reserved square, even at maximum jog.
  const top = h * (1 - fraction(p.crown) * 0.88),
    width = fraction(p.ribRadius);
  for (let i = 0; i < p.ribs; i += lod === 1 ? 2 : 1) {
    const a = ((i + 0.5) * 2 * Math.PI) / p.ribs;
    const [u, v] = corner(a, p.radius),
      d = Math.min(0.985 - width, fraction(p.waist) + width * 0.85);
    const inset = d * (1 - fraction(p.taper)) * (1 - fraction(p.setback) * 0.56);
    const y = top + (h - top) * fraction(p.nub) * (i % 2 === 0 ? 1 : 0.4);
    const x = (1 - d - width) * fraction(p.jog);
    const part: Course[] = [
      ["column", p.patina > 58 ? "steel" : "strut", [top * 0.77, width, u * inset + x, v * inset]],
    ];
    if (lod === 0) part.push(["cap", wall, [top * 0.96, width * 0.83, u * inset + x, v * inset]]);
    const turn = 1 - fraction(p.arch) * 0.47;
    part.push(["fin", "strut", [y, width * 0.53, u * inset * turn + x, v * inset * turn]]);
    f.stack("flute." + String(i), [0, width, d * u, d * v], part, lod === 0 ? 8 : 4, 16);
  }
  for (let i = 0; i < p.lug; i += lod === 1 ? 2 : 1) {
    const a = ((i + 0.5) * 2 * Math.PI) / p.lug,
      x = 0.9 * Math.cos(a),
      z = 0.9 * Math.sin(a);
    const floor = fraction(p.podium);
    f.stack(
      "buttress." + String(i),
      [0, 0.09, x, z],
      [
        ["pier", "steel", [floor * 0.91, 0.08, x, z]],
        ["shoulder", i % 2 === 0 ? "brass" : wall, [floor * 1.38, 0.06, x * 0.827, z * 0.827]],
      ],
      lod === 0 ? 8 : 4,
      19,
    );
  }
}

/** @param output - Shared district draw buckets. @param section - Admitted specific profile.
 * @param mount - Absolute placement. @param lod - The single level to emit. */
export function emitTower(output: Skyline, section: Section, mount: Mount, lod: Lod) {
  const f = new Loft(output, section, mount, lod);
  spine(f);
  flanks(f);
}
