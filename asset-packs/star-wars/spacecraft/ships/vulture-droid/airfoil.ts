import type { GalleryGeometryQuality as Quality } from "@scenurgy/asset-sdk";
import { bearings } from "./stance";
import type { Vec3 } from "@scenurgy/contracts";
import { curve, tau, type Skin } from "../../../shared/deck-vehicle/skin";
import type { VultureDroidControls as Params } from "./parameters";
type Kit = Skin<Params>;
/** @param m - Current checked design. Build the transverse manta-like
 * fairing first. Its front edge bows well beyond the head while the aft
 * edge is nearly straight. The band colours follow the surface exactly.
 * @param quality - Render-only angular and chord refinement on Near. */
export function airfoil(m: Kit, quality: Quality) {
  const p = m.p,
    y = p.standHeight + p.height / 2,
    half = (p.span - p.lobeWidth) / 2 - 0.42 * p.lobeWidth;
  // Keep enough chord behind the bearing for extreme tip sweep settings.
  // The outer vane begins 0.05 lobe widths beyond this cropped fairing
  // when swinging. A small filled side boss bridges the remaining gap.
  const tail = (u: number) =>
    bearings(p).z - (0.54 - 0.21 * u * u) * p.depth - p.sweep * u * u * 0.45;
  const section = (u: number, t: number): Vec3 => {
    const z0 = tail(u);
    const z1 = (1.71 - 1.08 * Math.abs(u) ** 2.3) * p.depth - p.sweep * u * u;
    const h = (1 - 0.57 * u * u) * p.height * 0.178 * p.camber;
    return [
      half * u,
      y + h * curve(Math.sin(t), 0.8),
      z0 + (z1 - z0) * (0.5 + 0.5 * curve(Math.cos(t), 0.83)),
    ];
  };
  m.partId("body", "wing");
  const normal = ([x, v, z]: Vec3): Vec3 => {
    const u = x / half;
    const z0 = tail(u);
    const z1 = (1.71 - 1.08 * Math.abs(u) ** 2.3) * p.depth - p.sweep * u * u;
    const hv = (1 - 0.57 * u * u) * p.height * 0.178 * p.camber;
    return [
      u * 0.17 * (Math.abs(v - y) / hv),
      curve((v - y) / hv, 1.5) / hv,
      curve((z - 0.5 * (z0 + z1)) / (0.5 * (z1 - z0)), 1.41) / (0.5 * (z1 - z0)),
    ];
  };
  const count =
    m.lod === 0 ? { eco: 20, standard: 32, high: 40, ultra: 48 }[quality] : m.lod === 1 ? 20 : 12;
  const per =
    m.lod === 0 ? { eco: 6, standard: 8, high: 10, ultra: 14 }[quality] : m.lod === 1 ? 5 : 3;
  for (const sign of [-1, 1]) {
    const seams = [0, p.bodyStripe / 2, p.bodyStripe];
    for (let i = 1; i <= per; i++) seams.push(p.bodyStripe + ((1 - p.bodyStripe) * i) / per);
    for (let i = 1; i < seams.length; i++) {
      const a = sign * (seams[i - 1] ?? NaN),
        b = sign * (seams[i] ?? NaN);
      const id = i < 3 ? "body.band" : sign < 0 ? "body.port" : "body.starboard";
      m.partId(id, "panel");
      for (let j = 0; j < count; j++) {
        const u = (tau * j) / count,
          v = (tau * (j + 1)) / count,
          f = (u + v) * 0.5;
        const underside = Math.sin(f) < 0;
        // A transverse enamel band and alternating silver chequers lie
        // flush on the curved foil. Keep the underside dark at every tier.
        const crossbar = !underside && Math.cos(f) > -0.58 && Math.cos(f) < -0.02;
        const check =
          crossbar && p.markings > 0 && i > 2 && Math.floor(((i - 3) * 4) / per) % 2 === 0;
        const paint = check
          ? "trim"
          : crossbar
            ? "shell"
            : Math.cos(f) < -0.91
              ? "joint"
              : underside
                ? "dark"
                : i < 3
                  ? "dark"
                  : i % 3 === 1
                    ? "gloss"
                    : "strut";
        m.face(
          paint,
          [0, Math.sin(f), Math.cos(f)],
          section(a, u),
          section(a, v),
          section(b, v),
          section(b, u),
          normal,
        );
      }
    }
    const center: Vec3 = [sign * half, y, bearings(p).z];
    for (let j = 0; j < count; j++)
      m.face(
        "inset",
        [sign, 0, 0],
        center,
        section(sign, (tau * j) / count),
        section(sign, (tau * (j + 1)) / count),
      );
  }
  // Two low-set optical apertures sit at the *existing* aft fairing,
  // not on the moving split wings or in the space between the ship and its
  // stand. Draw in recessed-looking rings, all inside the wing silhouette.
  for (const sign of [-1, 1]) {
    const u = sign * 0.37;
    const h = (1 - 0.57 * u * u) * p.height * 0.178 * p.camber;
    const r = Math.min(0.24 * p.depth, 0.6 * h);
    const aft = tail(u) - 0.024;
    const c: Vec3 = [half * u, y, aft];
    const sides = m.lod === 2 ? 8 : m.lod === 1 ? 12 : 20;
    const port = sign < 0 ? "port" : "starboard";
    const rim = (t: number, d: number, z: number): Vec3 => [
      c[0] + r * d * Math.cos(t), c[1] + r * 0.78 * d * Math.sin(t), z,
    ];
    m.partId("body.drive." + port + ".rim", "collar");
    for (let j = 0; j < sides; j++) {
      const a = tau * j / sides, b = tau * (j + 1) / sides;
      m.face("dark", [0, 0, -1], rim(a, 0.8, aft), rim(b, 0.8, aft),
        rim(b, 1.18, aft + 0.017), rim(a, 1.18, aft + 0.017));
    }
    m.partId("body.drive." + port + ".light", "eye");
    for (let j = 0; j < sides; j++) {
      const a = tau * j / sides, b = tau * (j + 1) / sides;
      m.face("light", [0, 0, -1], c, rim(a, 0.8, aft), rim(b, 0.8, aft));
    }
  }
  // Static contact follows the changing chord and centre thickness.
  for (let i = 0; i < 6; i++) {
    const t = (i - 2.5) / 3,
      a = section(t, 0),
      b = section(t, Math.PI);
    m.box(
      [t * half, y, (a[2] + b[2]) / 2],
      [half / 3, p.height * 0.273 * (1 - 0.57 * t * t) * p.camber, a[2] - b[2]],
      null,
      true,
    );
  }
  const belly = y - 0.136 * p.height;
  m.partId("body.belly", "belly");
  // The underside is a shallow, dark dome, not a second glass canopy.
  const n = m.sides,
    at = (t: number, j: number): Vec3 => {
      const q = (tau * j) / n;
      return [
        0.91 * Math.sin(t) * Math.cos(q),
        belly - 0.193 * p.height * p.breast * Math.cos(t),
        0.95 * Math.sin(t) * Math.sin(q),
      ];
    };
  const steps = m.lod === 0 ? 7 : m.lod === 1 ? 4 : 2;
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < n; j++) {
      const a = (i * Math.PI) / (2 * steps),
        b = ((i + 1) * Math.PI) / (2 * steps);
      const q = (tau * (j + 0.5)) / n;
      m.face(
        i === steps - 1 ? "inset" : "trim",
        [Math.cos(q), -1, Math.sin(q)],
        at(a, j),
        at(b, j),
        at(b, j + 1),
        i === 0 ? undefined : at(a, j + 1),
      );
    }
  // A shallow skirt closes the fairing all the way up into the
  // airfoil. At minimum camber the belly rim sits below the chord;
  // simply intersecting a hemisphere with it would leave a gap.
  const collar = (i: number): Vec3 => {
    const a = (tau * i) / n;
    return [0.54 * Math.cos(a), y - 0.016 * p.height, 0.48 * Math.sin(a)];
  };
  for (let j = 0; j < n; j++) {
    const a = (tau * (j + 0.5)) / n;
    m.face(
      "inset",
      [Math.cos(a), 0.48, Math.sin(a)],
      at(Math.PI / 2, j),
      at(Math.PI / 2, j + 1),
      collar(j + 1),
      collar(j),
    );
  }
  m.box([0, belly, 0], [1.12, 0.28 * p.height * p.breast, 1.29], null, true);
}

/** @param m - Current occurrence. A single tapered form runs aft along the
 * centre line. Construct the red markings in the same surface coordinates,
 * not as floating flat lenses; the broader notch is an editable portion of
 * their silhouette, not an imported insignia or texture.
 * @param quality - Independent Near crown refinement. */
export function head(m: Kit, quality: Quality) {
  const p = m.p,
    center = p.standHeight + 0.684 * p.height,
    rz = p.headLength / 2,
    rx = p.headWidth / 2;
  // The supplied ovoid has a broad aft crown and a flattened skirt in
  // the raised position. The lower rim is still closed; a narrower lower
  // half meets the sliding mast without a second floating canopy.
  const vertical = (v: number) => p.height * (v >= 0 ? 0.316 : 0.147);
  const at = (t: number, a: number, proud = 0): Vec3 => {
    const z = Math.sin(t),
      r = Math.cos(t);
    return [
      r * (rx * (1 - p.headTaper * z) + proud) * Math.sin(a),
      center + r * (vertical(Math.cos(a)) + proud) * Math.cos(a),
      p.headShift + rz * z,
    ];
  };
  // Gradient of the tapered ellipsoid's implicit equation. The last
  // component includes the changing transverse radius; using a spherical
  // normal would leave a harsh highlight at the narrow end of the ovoid.
  const normal = ([x, y, z]: Vec3): Vec3 => {
    const t = (z - p.headShift) / rz,
      r = rx * (1 - p.headTaper * t);
    return [
      x / (r * r),
      (y - center) / vertical(y - center) ** 2,
      (t + (p.headTaper * rx * x * x) / (r * r * r)) / rz,
    ];
  };
  m.partId("dome", "cowling");
  const n = m.lod === 0 ? { eco: 24, standard: 36, high: 44, ultra: 56 }[quality] : m.sides,
    k =
      m.lod === 0 ? { eco: 16, standard: 26, high: 32, ultra: 42 }[quality] : m.lod === 1 ? 16 : 10;
  for (let i = 0; i < k; i++) {
    const a = Math.PI * (i / k - 0.5),
      b = Math.PI * ((i + 1) / k - 0.5);
    for (let j = 0; j < n; j++) {
      const u = (tau * j) / n,
        v = (tau * (j + 1)) / n,
        theta = (a + b) / 2;
      const direction: Vec3 = [
        Math.sin((u + v) * 0.5) * Math.cos(theta),
        Math.cos((u + v) * 0.5) * Math.cos(theta),
        Math.sin(theta),
      ];
      const flank = Math.cos((u + v) * 0.5);
      const paint =
        flank < 0
          ? "joint"
          : flank < 0.55
            ? "detail"
            : i === 0
              ? "inset"
              : theta < -0.43
                ? "strut"
                : "dark";
      if (i === 0) m.face(paint, direction, at(a, u), at(b, u), at(b, v), undefined, normal);
      else
        m.face(
          paint,
          direction,
          at(a, u),
          at(b, u),
          i === k - 1 ? at(a, v) : at(b, v),
          i === k - 1 ? undefined : at(a, v),
          normal,
        );
    }
  }
  m.box(
    [0, center + 0.082 * p.height, p.headShift],
    [rx * 1.61, p.height * 0.386, rz * 1.645],
    null,
    true,
  );
  const profile = [
    [0, 0.035],
    [0.14, 0.265],
    [0.41, 0.404],
    [0.428, 0.95],
    [0.52, 0.995],
    [0.71, 0.84],
    [0.89, 0.45],
    [1, 0.049],
  ] as const;
  for (const sign of [-1, 1]) {
    const id = sign < 0 ? "dome.port" : "dome.starboard";
    m.partId(id, "eye");
    // A broad lens-centre line with a short barb close to the leading end.
    // The vertical inset scales with dome width. At the coarsest level use
    // one insert, never a second coincident edge strip.
    const lens = (u: number, thickness: number, edge: number): Vec3 => {
      const t = 0.335 + (u - 0.5) * 1.415 * p.eyeRun;
      const a = sign * (p.eyeSpacing + 0.144 * (1 - u) + edge * 0.129 * p.eyeWidth * thickness);
      const q = at(t, a, 0.009);
      return [q[0], Math.min(p.standHeight + p.height, q[1]), q[2]];
    };
    const detail = m.lod === 2 ? 1 : 3;
    for (let i = 0; i < profile.length - 1; i++) {
      const A = profile[i],
        B = profile[i + 1];
      if (!A || !B) throw Error("Incomplete lens profile");
      for (let j = 0; j < detail; j++) {
        const s = (u: number, side: number) =>
          lens(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, side);
        const a = j / detail,
          b = (j + 1) / detail;
        m.face("light", [0.32 * sign, 1, 0.34], s(a, -1), s(a, 1), s(b, 1), s(b, -1));
      }
    }
  }
}
