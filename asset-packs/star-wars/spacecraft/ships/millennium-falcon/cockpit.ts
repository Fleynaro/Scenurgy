import type { Vec3 } from "@scenurgy/contracts";
import { bow, up } from "../cruiser/mesh";
import type { Paint, Skin } from "./skin";

/** The centreline changes heading once. Stations on the straight cabin are
 * absolute Z, stations before the turn are measured back along the passage. */
const x = -327,
  y = 14,
  elbow = 100;
const run = Math.hypot(230, 145),
  dx = -230 / run,
  dz = 145 / run;

/** @param z - Station, in drawing units. @param r - Distance from axis.
 * @param a - Circumferential angle in radians from +X towards +Y.
 * @returns A point on the tube. Cut both cylinders on their common bisector.
 * At the elbow the new lateral coordinate is u. Solving dz*u - dx*v = u
 * gives the offset v along Z, so no cap or overlapping cylinders hide the join.
 */
function tube(z: number, r: number, a: number): Vec3 {
  const u = r * Math.cos(a),
    height = y + r * Math.sin(a);
  if (z < elbow) return [x + dx * (z - elbow) + dz * u, height, elbow + dz * (z - elbow) - dx * u];
  return [x + u, height, z === elbow ? z + ((dz - 1) / dx) * u : z];
}

/** @param m - Cabin owner. @param finish - Sleeve or seam material.
 * @param a - First angle. @param b - Next angle, in radians.
 * @param z - Starting station. @param end - Finishing station.
 * @param r - Aft radius. @param outer - Forward radius.
 * @param normal - Override for the forward-facing rings around the centre pane.
 */
function sleeve(
  m: Skin,
  finish: Paint,
  a: number,
  b: number,
  z: number,
  end: number,
  r: number,
  outer = r,
  normal?: Vec3,
): void {
  const mid = (a + b) / 2,
    u = Math.cos(mid);
  const side: Vec3 = z < elbow ? [dz * u, Math.sin(mid), -dx * u] : [u, Math.sin(mid), 0];
  m.face(
    finish,
    normal ?? side,
    tube(z, r, a),
    tube(z, r, b),
    tube(end, outer, b),
    tube(end, outer, a),
  );
}

/** @param m - Cabin owner. @param a - Start of a passage facet. @param b - End angle.
 * Keep the buried half continuous. The exposed crown is divided into uneven
 * removable sleeves with a channel between each pair for its retaining hoop.
 */
function passage(m: Skin, a: number, b: number): void {
  const mid = (a + b) / 2,
    height = Math.sin(mid),
    outer = Math.cos(mid) < 0;
  const coat = outer ? "pale" : "shell";
  m.face("ash", [-dx, 0, -dz], tube(-172, 46, a), tube(-172, 46, b), tube(-172, 0, 0));
  if (height < 0 || m.level === 2) {
    sleeve(m, height < 0 ? "ash" : coat, a, b, -172, 62, 46);
  } else {
    const joints = m.level
      ? [-125, -83, -27, 22, 62]
      : [-132, -112, -87, -72, -40, -13, 4, 22, 47, 62];
    let start = -172;
    for (const [i, end] of joints.entries()) {
      const paint: Paint =
        outer && (i === 2 || i === 7) ? "dusk" : !outer && i % 3 === 0 ? "ash" : coat;
      sleeve(m, paint, a, b, start, end - 3, 46);
      sleeve(m, "steel", a, b, end - 3, end - 1.5, 46, 45.2);
      sleeve(m, "ash", a, b, end - 1.5, end, 45.2, 46);
      // The groove terminates on the continuous lower sleeve. Close the
      // triangular ledge at each end, also where the seam clears the hull.
      if (a === 0 || Math.abs(b - Math.PI) < 1e-8) {
        const t = a === 0 ? a : b;
        m.face("ash", up, tube(end - 3, 46, t), tube(end - 1.5, 45.2, t), tube(end, 46, t));
      }
      start = end;
    }
  }
  sleeve(m, outer ? "ash" : "dusk", a, b, 62, elbow, 46);
  sleeve(m, "dusk", a, b, elbow, 129, 46);
  if (!m.level) {
    // A narrow strap follows the oblique seam around both halves of the mitre.
    const p = tube(elbow, 46.31, a),
      q = tube(elbow, 46.31, b);
    const aft = ([x, y, z]: Vec3): Vec3 => [x - dx, y, z - dz];
    const fore = ([x, y, z]: Vec3): Vec3 => [x, y, z + 1];
    const n: Vec3 = [Math.cos(mid), height, 0];
    m.face("slate", n, aft(p), aft(q), q, p);
    m.face("ash", n, p, q, fore(q), fore(p));
  }
}

/** @param m - Cabin owner. The spine follows the diagonal passage. Raised
 * hoops stop at its centre rail, which carries a pair of small cable runs. */
function spine(m: Skin): void {
  const apex = Math.PI / 2;
  sleeve(m, "steel", apex - 0.074, apex + 0.074, -145, elbow, 46.42);
  sleeve(m, "slate", apex - 0.074, apex + 0.074, elbow, 132, 46.42);
  for (const s of [-1, 1]) {
    const a = apex + s * 0.044;
    sleeve(m, "ash", a - 0.015, a + 0.015, -143, elbow, 46.88);
    sleeve(m, "dusk", a - 0.015, a + 0.015, elbow, 131, 46.88);
  }
  if (m.level) return;
  for (let i = 0; i < 34; i++) {
    const z = -136 + 7 * i;
    sleeve(m, i % 4 ? "slate" : "trench", apex - 0.063, apex + 0.063, z, z + 3.6, 47.25);
    sleeve(m, "dusk", apex - 0.031, apex + 0.031, z + 0.2, z + 2.3, 47.47);
  }
  // Flashes deliberately stop short of the spine and don't form a full painted hoop.
  for (const z of [-104, -99, 26, 31]) {
    for (let i = 0; i < 5; i++) {
      const a = apex + 0.086 + i * 0.124;
      sleeve(m, "gold", a, a + 0.124, z, z + 2.7, 46.26);
    }
  }
  for (const z of [12, 17]) sleeve(m, "stripe", 0.6, 0.746, z, z + 3.75, 46.3);
}

/** @param m - Cabin owner. @param a - Facet start angle. @param b - Facet end angle.
 * Twin seals and a recessed service band separate the elbow from the flight deck.
 * Preserve the full 47-unit flange at all levels to keep the beam exact. */
function collar(m: Skin, a: number, b: number): void {
  const outboard = Math.cos((a + b) / 2) < 0;
  const panel = outboard ? "pale" : "shell";
  let last = 129,
    radius = 46;
  /** @param z - Next shoulder. @param r - Radius there. @param paint - Previous-to-next coat. */
  const to = (z: number, r: number, paint: Paint) => {
    sleeve(m, paint, a, b, last, z, radius, r);
    last = z;
    radius = r;
  };
  if (!m.level) {
    to(130.5, 45.4, "steel");
    to(132, 46, "ash");
    to(135, 46, "dusk");
  }
  to(150, 47, panel);
  if (m.level < 2) {
    to(151.4, 47, "ash");
    to(153, 45.2, "steel");
  }
  to(165, 45.2, outboard ? "steel" : "slate");
  if (!m.level) {
    to(166.6, 47, "ash");
    to(168, 47, "pale");
    to(169, 46.1, "steel");
    to(171, 46.1, "slate");
  }
  to(172.4, 47, "pale");
  to(184, 46, outboard ? "dusk" : "pale");
}

/** @param m - Cabin owner. @param a - Facet start angle. @param b - Facet end angle.
 * The roof projects over the panes, so the upper glazing begins farther forward.
 * The lower half remains solid all the way to the front circular viewport. */
function canopy(m: Skin, a: number, b: number): void {
  const glazed = Math.sin((a + b) / 2) > 0;
  const cone = glazed ? "glass" : "ash";
  const brow = (t: number) => 185 + 8 * Math.max(0, Math.sin(t));
  const point = (t: number) => tube(brow(t), 46 - 0.29 * (brow(t) - 184), t);
  const n: Vec3 = [Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0.29];
  m.face("shell", n, tube(184, 46, a), tube(184, 46, b), point(b), point(a));
  m.face(cone, n, point(a), point(b), tube(241, 29.5, b), tube(241, 29.5, a));
  if (m.level < 2) {
    sleeve(m, "steel", a, b, 241, 242.5, 29.5, 29.2);
    sleeve(m, "pale", a, b, 242.5, 244, 29.2, 26.3, bow);
  } else sleeve(m, "shell", a, b, 241, 244, 29.5, 26.3, bow);
  sleeve(m, glazed ? "glass" : "dusk", a, b, 244, 248, 26.3, 16, bow);
  sleeve(m, "pale", a, b, 248, 249, 16, 14.1, bow);
  if (!m.level) sleeve(m, "steel", a, b, 249, 248.3, 14.1, 13.5, bow);
  const z = m.level ? 249 : 248.3,
    r = m.level ? 14.1 : 13.5;
  m.face("trench", bow, [x, y, z], tube(z, r, a), tube(z, r, b));
}

/** @param m - Cabin owner. Six sloped upper windows, with continuous raised
 * mullions around the end glass. The lower ribs are flush metal seams.
 */
function frames(m: Skin): void {
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    if (i > 6) {
      if (!m.level) sleeve(m, "steel", a - 0.014, a + 0.014, 185, 241, 45.95, 29.8);
      continue;
    }
    const w = i === 3 ? 0.051 : 0.039;
    sleeve(m, "ash", a - w, a + w, 184, 241.25, 46.67, 30.14);
    if (!m.level) {
      sleeve(m, "pale", a - 0.015, a + 0.015, 184.5, 241, 46.96, 30.45);
      for (const s of [-1, 1]) {
        const t = a + s * w;
        sleeve(m, "steel", t - 0.013, t + 0.013, 185, 241, 46.44, 30.01);
      }
    }
    sleeve(m, "shell", a - 0.051, a + 0.051, 243.85, 248.47, 27.3, 15.85, bow);
  }
}

/** @param m - Cabin owner. Physical access plates on the crown and a pair of
 * exposed couplings in the service recess on the otherwise plain underside. */
function couplings(m: Skin): void {
  m.box("steel", [x - 14, -34.2, 131], [x + 14, -29, 152]);
  m.box("slate", [x - 8, 58, 131], [x + 5, 61.1, 146]);
  m.box("steel", [x - 4, 59, 143], [x + 2, 62.1, 174]);
  for (const s of [-1, 1]) {
    const cx = x + s * 6;
    m.box("carbon", [cx - 5, -36.7, 132], [cx + 5, -33, 151]);
    m.box("steel", [cx - 3.1, -38.2, 134], [cx + 3.1, -35, 149]);
    for (const z of [134, 146]) m.box("ash", [cx - 3.7, -38.7, z], [cx + 3.7, -36, z + 2]);
  }
  for (let i = 0; i < 5; i++) {
    const z = 133 + i * 3.5;
    m.box("ash", [x - 7.5, 60, z], [x + 3, 62.3, z + 1.8]);
  }
  m.box("steel", [x - 4, -35, 154], [x + 4, -30, 185]);
  m.box("dusk", [x - 2, -35.6, 165], [x + 2, -34, 182]);
  // Keep the original panel breaks on the cylindrical barrel. Each radial
  // strip tracks the actual shoulders instead of bridging the service recess.
  for (let i = 1; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    sleeve(m, "slate", a - 0.012, a + 0.012, 132, 150, 46.27, 47);
    sleeve(m, "ash", a - 0.012, a + 0.012, 172.4, 184, 47, 46.28);
    for (const z of [154, 157, 160]) sleeve(m, "ash", a - 0.027, a + 0.027, z, z + 1.4, 45.66);
  }
}

/** @param m - Material-batched exterior owner. Keeping every sixth of the
 * upper arc subdivided preserves the six radial panes at all detail levels. */
export function cockpit(m: Skin): void {
  const count = m.level === 2 ? 12 : m.level === 1 ? 24 : 36;
  const step = (2 * Math.PI) / count;
  for (let i = 0; i < count; i++) {
    const a = i * step,
      b = (i + 1) * step;
    passage(m, a, b);
    collar(m, a, b);
    canopy(m, a, b);
  }
  frames(m);
  if (m.level < 2) spine(m);
  if (!m.level) couplings(m);
}
