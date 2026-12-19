import { survey, datum } from "./survey";
import type { OriginalControls } from "./controls";
import { Jig, tau, type Mason } from "../kit";
import { colonnette, spring } from "./dressing";
import { sentinel } from "./statuary";
import { pavilion } from "./vaults";
import { variation } from "../controls";
import type { District, Landmarks, Feature } from "./schema";

/** Elliptical coverage matters: two palaces with the same diameter but
 * unequal depths must not silently inherit a single circular silhouette.
 * Radial ribs follow the same meridians as the copper sheets. */
export function cupola(
  k: Mason,
  f: Jig,
  id: string,
  w: number,
  h: number,
  d: number,
  lantern: boolean,
  sourceWidth = Math.max(w, d) * datum.units,
) {
  // Increase silhouette samples, not the apparent number of metal
  // panels. A doubled mesh density must not halve the standing seams.
  const refine = !k.c.lod && k.detail > 1;
  const tier = k.detail > 1.6;
  const large = sourceWidth >= 800;
  const seg = refine
    ? tier
      ? large
        ? 48
        : 36
      : large
        ? 36
        : 32
    : Math.max(8, Math.ceil((k.c.lod ? 8 * k.detail : 14 + 9 * k.detail) / 2) * 2);
  const bands = refine
    ? tier
      ? large
        ? 12
        : 10
      : large
        ? 10
        : 9
    : k.c.lod === 2
      ? 3
      : k.c.lod === 1
        ? 4
        : Math.max(5, Math.round(6 * k.detail));
  const node = (j: number, t: number, e = 0) => {
    const a = (tau * (j % seg)) / seg,
      b = 1.45 * t,
      depth = Math.cos(b);
    return f.p(
      ((w / 2) * depth + e) * Math.cos(a),
      h * Math.sin(b),
      ((d / 2) * depth + e) * Math.sin(a),
    );
  };
  // The polar angle is not a normal on an ellipsoid. Use the analytic
  // gradient of x²/a² + y²/b² + z²/c², transformed by the local station.
  // Each folded metal rib remains a separate crease with flat normals.
  const normal = (i: number, t: number) => {
    const theta = (tau * (i % seg)) / seg,
      phi = 1.45 * t;
    const x = (2 * Math.cos(theta) * Math.cos(phi)) / w,
      y = Math.sin(phi) / h,
      z = (2 * Math.sin(theta) * Math.cos(phi)) / d;
    const L = Math.hypot(x, y, z);
    return [(f.co * x + f.si * z) / L, y / L, (f.co * z - f.si * x) / L] as const;
  };
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < bands; j++) {
      const a = j / bands,
        b = (j + 1) / bands;
      k.face(
        id + ".shell",
        "cupola",
        "copper",
        node(i, a),
        node(i, b),
        node(i + 1, b),
        node(i + 1, a),
        false,
        [normal(i, a), normal(i, b), normal(i + 1, b), normal(i + 1, a)],
      );
      if (!k.c.lod && i % (refine ? 4 : 2) === 0 && w > 6) {
        const delta = (0.014 * seg) / Math.max(w, d);
        k.face(
          id + ".seam",
          "seam",
          "slate",
          node(i - delta, a, 0.02),
          node(i - delta, b, 0.02),
          node(i + delta, b, 0.02),
          node(i + delta, a, 0.02),
        );
      }
    }
    k.face(id + ".shell", "cupola", "copper", f.p(0, h, 0), node(i + 1, 1), node(i, 1));
    k.face(
      id + ".skirt",
      "cornice",
      "rib",
      node(i, 0),
      node(i + 1, 0),
      f.p(
        w * 0.5 * Math.cos((tau * (i + 1)) / seg),
        -0.23,
        d * 0.5 * Math.sin((tau * (i + 1)) / seg),
      ),
      f.p(w * 0.5 * Math.cos((tau * i) / seg), -0.23, d * 0.5 * Math.sin((tau * i) / seg)),
    );
  }
  if (lantern && w > 7) {
    const a = Math.min(w, d) * 0.036;
    k.lathe(
      f,
      id + ".finial",
      "finial",
      "gold",
      [
        [h * 0.98, a],
        [h + 0.15, a],
        [h + 0.49, a * 0.43],
        [h + 1.04, 0.018],
      ],
      8,
      false,
      refine ? (tier ? 12 : 10) : undefined,
    );
  }
}
/** An eaved hip roof with no zero-area apex quads. */
export function hipRoof(k: Mason, f: Jig, id: string, w: number, h: number, d: number) {
  const u = w >= d ? f : new Jig(f.at, f.yaw + Math.PI / 2),
    a = Math.max(w, d) / 2,
    b = Math.min(w, d) / 2;
  const q0 = u.p(-a, 0, -b),
    q1 = u.p(-a, 0, b),
    q2 = u.p(a, 0, b),
    q3 = u.p(a, 0, -b);
  const r = Math.max(a * 0.12, a - b),
    left = u.p(-r, h, 0),
    right = u.p(r, h, 0);
  k.face(id, "vault", "copper", q0, q1, left);
  k.face(id, "vault", "copper", q1, q2, right, left);
  k.face(id, "vault", "copper", q2, q3, right);
  k.face(id, "vault", "copper", q3, q0, left, right);
  k.box(u, id + ".edge", "cornice", "rib", -a - 0.09, a + 0.09, -0.18, 0, -b - 0.09, b + 0.09);
}
/** Real volume in place of crossed quads. Leaf clusters are distributed
 * on a golden-angle spiral; only ornamental lobes simplify with LOD. */
export function garden(
  k: Mason,
  f: Jig,
  id: string,
  w: number,
  h: number,
  d: number,
  tree: boolean,
  seed: number,
) {
  const refined = !k.c.lod && k.detail > 1;
  const r = Math.max(0.24, Math.max(w, d) * 0.48),
    base = tree ? h * 0.48 : 0;
  if (tree)
    k.lathe(
      f,
      id + ".trunk",
      "trunk",
      "timber",
      [
        [0, 0.11 * r],
        [h * 0.58, 0.057 * r],
      ],
      6,
      false,
      refined ? 8 : undefined,
    );
  k.lathe(
    f,
    id + ".crown",
    "branches",
    "leaf",
    [
      [base, 0.54 * r],
      [base + 0.39 * (h - base), r],
      [h, 0.14 * r],
    ],
    k.c.lod === 2 ? 5 : 8,
    false,
    refined ? 10 : undefined,
  );
  if (!k.c.lod)
    for (let j = 0; j < 5; j++) {
      const v = 2.4 * j + seed;
      const axis = f.move(
        Math.sin(v) * r * 0.69,
        base + (h - base) * (0.09 + 0.063 * j),
        Math.cos(v) * r * 0.69,
      );
      k.lathe(
        axis,
        id + ".lobe" + j,
        "branches",
        j % 2 ? "leaf" : "spray",
        [
          [0, r * 0.29],
          [0.18 * (h - base), 0.53 * r],
          [(h - base) * 0.55, 0.052],
        ],
        5,
        false,
        refined ? 5 : undefined,
      );
    }
}
/** Low-triangle civic ornaments. Position and extent belong to the
 * survey, the manufacturing profile belongs to this independent kit. */
export function landmarks(k: Mason, c: OriginalControls, district: District, data: Landmarks) {
  const refine = !k.c.lod && k.detail > 1;
  const full = k.detail > 1.6;
  const g = data[district];
  if (!g) return;
  for (const tag of Object.keys(g) as Feature[]) {
    for (const [j, item] of (g[tag] ?? []).entries()) {
      const u = c.units,
        [x, y, z, W, H, D] = item;
      const f = survey(x, y, z, 0, datum.units / u),
        w = W / u,
        h = H / u,
        d = D / u,
        id = district + "." + tag + j;
      switch (tag) {
        case "drum":
          cupola(k, f, id, w, h * c.dome, d, !!c.crown, Math.max(W, D));
          if (district === "basins")
            pavilion(k, survey(x, 0, z, 0, datum.units / u), id, u, c.projection);
          break;
        case "roof":
          hipRoof(k, f, id, w, h * c.dome, d);
          break;
        case "column":
          colonnette(k, f, id, Math.max(0.1, w / 2), h);
          break;
        case "sconce": {
          const a = Math.max(w, d, 0.17);
          k.lathe(
            f,
            id + ".body",
            "lamp",
            "amber",
            [
              [h * 0.09, a * 0.32],
              [h * 0.92, a * 0.38],
            ],
            6,
            false,
            refine ? (full ? 10 : 8) : undefined,
          );
          k.lathe(
            f,
            id + ".top",
            "finial",
            "bronze",
            [
              [h * 0.92, a * 0.56],
              [h, a * 0.28],
            ],
            6,
            false,
            refine ? (full ? 10 : 8) : undefined,
          );
          k.lathe(
            f,
            id + ".shoe",
            "plinth",
            "bronze",
            [
              [0, a * 0.27],
              [h * 0.09, a * 0.54],
            ],
            6,
            false,
            refine ? (full ? 10 : 8) : undefined,
          );
          break;
        }
        case "obelisk": {
          const a = d * 0.43;
          k.lathe(
            f,
            id + ".base",
            "plinth",
            "rib",
            [
              [0, a],
              [0.19 * h, a],
              [0.24 * h, a * 0.78],
            ],
            8,
            false,
            refine ? (full ? 16 : 12) : undefined,
          );
          if (refine) {
            // Both file variants share a 62 × 84 × 200 bounding box.
            const bearing = district === "westGallery" ? Math.PI / 2 : z < -250 ? 0 : Math.PI;
            sentinel(k, f, id, w, h, d, bearing);
            break;
          }
          k.lathe(
            f,
            id + ".figure",
            "finial",
            "bronze",
            [
              [0.24 * h, a * 0.74],
              [0.69 * h, a * 0.48],
              [0.83 * h, a * 0.72],
              [0.9 * h, a * 0.25],
              [0.96 * h, a * 0.37],
              [h, a * 0.21],
            ],
            8,
          );
          break;
        }
        case "weir":
          spring(k, f, id, w * 0.46, h);
          break;
        case "hedge":
        case "tree":
          if (variation(c.seed, j + district.length) < c.foliage)
            garden(k, f, id, w, h * c.stems, d, tag === "tree", j);
          break;
        case "shutter":
          shuttersAt(k, f, id, w, h, d);
          break;
      }
    }
  }
}

/** Long blind arcades are not giant windows. Derive a rhythm of lights
 * from jamb pitch; for a tower wrap that rhythm around the perimeter.
 * True through-glazing uses terminals(), not this shutter family. */
export function shuttersAt(k: Mason, f: Jig, id: string, w: number, h: number, d: number) {
  const street = (g: Jig, p: string, W: number, n: number) => {
    const pitch = W / n;
    k.box(g, p + ".course", "wall", "wall", -W / 2, W / 2, 0, h, -0.042, 0.042);
    if (k.c.lod !== 2)
      k.box(
        g,
        p + ".ledge",
        "cornice",
        "rib",
        -W / 2 - 0.04,
        W / 2 + 0.04,
        h - 0.12,
        h,
        -0.11,
        0.11,
      );
    for (let i = 0; i < n; i++) {
      const v = g.move(pitch * (i + 0.5) - W / 2, 0, 0),
        a = pitch * 0.34,
        q = p + ".bay" + i;
      const y = h * 0.19,
        H = h * 0.84;
      k.box(v, q + ".panel", "reveal", "slate", -a, a, y, H, -0.055, 0.055);
      if (k.c.lod === 2 || a < 0.3) continue;
      k.box(v, q + ".base", "coping", "rib", -a - 0.09, a + 0.09, y - 0.12, y, -0.18, 0.18);
      k.box(v, q + ".mid", "crossbar", "bronze", -0.036, 0.036, y, H, -0.083, 0.083);
      k.box(
        v,
        q + ".bar",
        "crossbar",
        "gold",
        -a,
        a,
        H - h * 0.17,
        H - h * 0.17 + 0.047,
        -0.074,
        0.074,
      );
      if (!k.c.lod && a > 0.6)
        for (const s of [-1, 1])
          k.box(
            v.move((a + 0.04) * s, 0, 0),
            q + ".edge" + s,
            "jamb",
            "rib",
            -0.047,
            0.047,
            y,
            H,
            -0.1,
            0.1,
          );
    }
  };
  if (Math.min(w, d) < 0.9) {
    street(
      w >= d ? f : new Jig(f.at, Math.PI / 2),
      id,
      Math.max(w, d),
      Math.max(1, Math.round(Math.max(w, d) / 3.46)),
    );
  } else {
    const r = (w + d) * 0.25;
    for (let i = 0; i < 8; i++) {
      const bay = new Jig(f.at, (i * tau) / 8).move(0, 0, r * Math.cos(Math.PI / 8));
      street(bay, id + ".face" + i, 2 * r * Math.sin(Math.PI / 8), 1);
    }
  }
}
