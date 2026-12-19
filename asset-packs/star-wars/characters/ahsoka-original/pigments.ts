/** Hand-authored bind-space pigments. The coordinates refer to the unposed
 * +Y-up original body: +X is anatomical left, +Z is the face. Neither source UV
 * coordinates nor any source pixel is used. Highlights come from the lights. */
export type Point = readonly [number, number, number];
type RGB = readonly [number, number, number];
type Stock = "skin" | "crest" | "eye" | "mouth" | "fabric" | "tight" | "hide" | "metal" | "brass";
const base: Record<Stock, RGB> = {
  skin: [192, 96, 59],
  crest: [210, 204, 186],
  eye: [210, 197, 173],
  mouth: [84, 39, 42],
  fabric: [101, 37, 48],
  tight: [43, 42, 44],
  hide: [82, 40, 40],
  metal: [164, 161, 154],
  brass: [157, 126, 69],
};
const saturate = (v: number) => Math.min(1, Math.max(0, v));
const sin = Math.sin,
  cos = Math.cos,
  abs = Math.abs,
  exp = Math.exp,
  sq = (v: number) => v * v;
const is = (s: string, k: string) => s.endsWith(k);
/** Smooth finite transition in either direction. */
const soft = (a: number, b: number, x: number) => {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** @param t Albedo mixture in authored sRGB pigment space, not light intensity. */
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** Original-unit front projection onto a virtual landmark grid. Portrait landmarks
 * are authored once in the neutral face; unlike camera-space decals this coordinate
 * system stays attached through character motion and rear views. */
function faceUV(x: number, y: number): readonly [number, number] {
  return [abs(x + 0.0034) * 368, 410 - (y - 6.001) * 368];
}
/** Anatomical straps wind perpendicular to the diagonal upper arm; using global Y
 * alone would give oblique, disconnected bands across the biceps. */
function armHide(x: number, y: number) {
  const t = (x - 0.86) * 0.77 + (5.16 - y) * 0.64;
  return t > 0.04 && t < 0.62 && (t - 0.04) % 0.212 < 0.139;
}
/** Component identity separates the touching crowns from facial skin without trying to
 * infer their boundary from a texture. @param k Minimum vertex of welded component. */
export function finishFor(s: string, _u: number, _v: number, p: Point, k = 0): Stock {
  const a = abs(p[0]),
    y = p[1],
    z = p[2];
  if (s === "head") return k === 18 ? "crest" : "skin";
  if (s === "head_mouth_eyes") return k >= 57 ? "eye" : "mouth";
  if (s === "hips") return "tight";
  if (s === "hips_pouch" || s === "hips_skirt_belts") return "hide";
  if (s === "hips_skirt")
    return z > 0.23 && a < 0.16 && y > 3.918 && y < 4.216 ? "metal" : "fabric";
  if (is(s, "_leg")) return "hide";
  if (is(s, "_arm")) return armHide(a, y) ? "hide" : "skin";
  if (is(s, "_hand")) return y > 3.76 + 0.06 * (a - 1.82) ? "hide" : "skin";
  if (s === "torso") {
    if (a > 0.51 + 0.06 * (5.2 - y) && y > 5.05) return "skin";
    if (z < -0.15 && y > 4.39 && y < 5.34 && a < 0.36 * Math.sqrt(saturate((y - 4.39) / 0.66)))
      return "skin";
    return "fabric";
  }
  return "fabric";
}
/** Per-draw physical response. Skin and cloth are dielectric, whereas the buckle
 * gets a broad metallic glint; no pigment encodes the direction of illumination. */
export function finishProperties(id: string): {
  metallic: number;
  roughness: number;
  detail?: { kind: "grain" | "weave"; strength: number };
} {
  switch (id) {
    case "eye":
      return { metallic: 0, roughness: 0.27 };
    case "skin":
      return { metallic: 0, roughness: 0.57, detail: { kind: "grain", strength: 0.31 } };
    case "crest":
      return { metallic: 0, roughness: 0.67, detail: { kind: "grain", strength: 0.21 } };
    case "mouth":
      return { metallic: 0, roughness: 0.51 };
    case "hide":
      return { metallic: 0, roughness: 0.63, detail: { kind: "grain", strength: 0.86 } };
    case "metal":
      return { metallic: 0.82, roughness: 0.36 };
    case "brass":
      return { metallic: 0.74, roughness: 0.4 };
    default:
      return {
        metallic: 0,
        roughness: id === "tight" ? 0.91 : 0.84,
        detail: { kind: "weave", strength: id === "tight" ? 0.62 : 0.87 },
      };
  }
}
const linear = (c: number) => {
  const a = saturate(c / 255);
  return a < 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4;
};
export function finishColor(id: string): readonly [number, number, number, number] {
  const c = base[id as Stock] ?? base.fabric;
  return [linear(c[0]), linear(c[1]), linear(c[2]), 1];
}
/** Half-face motifs. Coordinates are bilateral landmark offsets from midline, not a sampled image. */
const brows = [
  4, 307, 3, 294, 6, 284, 16, 273, 3, 264, 7, 229, 11, 229, 8, 262, 23, 271, 15, 284, 12, 292, 39,
  281, 55, 280, 71, 283, 77, 290, 82, 306, 81, 317, 77, 306, 68, 297, 54, 293, 39, 294, 17, 300,
];
const cheek = [
  84, 344, 86, 348, 85, 369, 72, 379, 81, 379, 79, 404, 76, 415, 59, 421, 62, 399, 58, 385, 55, 374,
  63, 372, 72, 364, 79, 355,
];
const diamond = [17, 252, 31, 239, 42, 252, 30, 261];
/** A signed crossing test supports concave cheek and forehead motifs without a texture. */
function polygon(x: number, y: number, a: number[]): boolean {
  let q = false;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
    const xi = a[i]!,
      yi = a[i + 1]!,
      xj = a[j]!,
      yj = a[j + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) q = !q;
  }
  return q;
}
/** Approximate the original miniature's pigments, not its baked contact shadows.
 * Woodgrain-like noise would make fabric look painted: cloth instead combines a
 * two-direction crossing weave and weak, longer dye variation. */
export function pigment(s: string, k: number, x: number, y: number, z: number): RGB {
  const a = abs(x + 0.0034),
    draw = finishFor(s, 0, 0, [x, y, z], k);
  let c: RGB = base[draw],
    f = 1;
  const pore = sin(357 * x + 33 * z) * cos(317 * y - 12 * x);
  if (s === "head" && k === 18) {
    const front = z > -0.25 || a > 0.32,
      rear = !front;
    // Front tendrils spiral away from the face. On the back, the bands converge
    // as chevrons on the central lekku, rather than forming a striped cylinder.
    const shift = rear ? 0.07 + 0.83 * a : -0.82 * (a - 0.3) + 0.09 * (z - 0.31);
    const t = y + shift;
    let blue =
      t < 5.35 || (t > 5.56 && t < 5.72) || (t > 5.97 && t < 6.25) || (t > 6.4 && t < 6.56);
    if (y > 6.36 && front && a < 0.305) blue = false;
    if (y > 6.61 && front)
      blue = a > 0.124 && y > 6.702 - 0.044 * cos((a - 0.25) * 27) + 0.019 * sin(17 * z);
    if (rear) blue = t < 5.71 || t % 0.53 < 0.27;
    c = blue ? [83, 90, 113] : [211, 203, 185];
    const mottling =
      sin(y * 22 + 0.8 * sin(x * 11) + z * 15) * cos(x * 21 - z * 9) +
      0.59 * sin(y * 32 - x * 33 + z * 11);
    f = 1 + (blue ? 0.039 : 0.014) * mottling + 0.012 * pore;
    // Tiny brass pendants on the natural diadem, not a permanently lit halo.
    if (z > -0.09 && y > 6.47 && y < 6.81) {
      const line = 6.665 + 0.76 * a;
      if (
        (abs(y - line) < 0.005 + 0.003 * sin(y * 431) && a < 0.145) ||
        (a < 0.026 && abs(y - 6.626) < 0.028 * (1 - a / 0.027)) ||
        (a < 0.023 && abs(y - 6.59) < 0.022 * (1 - a / 0.024))
      )
        c = base.brass;
    }
    if (z > 0.05 && y > 6.21) {
      const delta = (mid: number, width: number, level: number, h: number) =>
        a < mid + width &&
        a > mid - width &&
        y > level &&
        y < level + h * (1 - abs(a - mid) / width);
      if (
        delta(0, 0.073, 6.486, 0.103) ||
        delta(0.153, 0.042, 6.469, 0.048) ||
        delta(0.262, 0.048, 6.409, 0.049) ||
        delta(0.338, 0.042, 6.288, 0.057)
      )
        c = [137 + 8 * sin(y * 90), 125 + 8 * sin(y * 90), 83 + 5 * sin(y * 90)];
    }
  } else if (s === "head" && k === 0) {
    const [u, v] = faceUV(x, y),
      front = z > 0.08;
    // Pigmented areas are defined by anatomical boundaries (lash line, vermilion,
    // nostril openings), not ambient occlusion. Base skin still responds to light.
    if (front && u < 92 && v > 213 && v < 452) {
      const pink =
        0.21 * exp(-sq((u - 58) / 27) - sq((v - 351) / 16)) +
        0.17 * exp(-sq(u / 30) - sq((v - 367) / 15));
      c = mix(c, [187, 73, 55], pink);
      const t = (u - 45.5) / 24.7,
        almond = Math.max(0, 1 - sq(t)),
        upper = 317 - 8.6 * almond - 1.6 * t,
        lower = 317 + 6.6 * almond - 1.6 * t;
      if (abs(t) < 1.17) {
        // Soft-spoken warm kohl in the orbital crease. Reduce toward the tear
        // duct; the pupil is painted on the eye's own curved surface separately.
        const rim = exp(-sq((v - upper + 3.1) / 5.5)) * Math.max(0, 1 - sq(t / 1.17));
        c = mix(c, [105, 57, 51], 0.82 * rim);
        const line = soft(1.7, 0.32, abs(v - upper)) * soft(1.12, 0.93, abs(t));
        c = mix(c, [66, 41, 38], line);
        c = mix(c, [154, 77, 64], 0.72 * exp(-sq((v - lower - 1.6) / 2.8)) * almond);
      }
      // The nostrils are openings, not dark painted lighting underneath the nose.
      c = mix(
        c,
        [91, 45, 33],
        0.78 * exp(-sq((u - 16) / 4.3) - sq((v - 375 + 0.18 * (u - 16)) / 2.4)),
      );
      const w = u / 35,
        top = 403 - 6.4 * exp(-sq((u - 13) / 8.6)) + 7.5 * w * w,
        bottom = 428 - 18 * w * w,
        mid = 410 + 0.96 * sin(u * 0.17);
      if (u < 35.5) {
        const inside =
          soft(-0.7, 0.72, v - top) * soft(-0.55, 0.7, bottom - v) * soft(35.5, 33.7, u);
        const ridge = sin(1.68 * u + 0.11 * v + sin(0.55 * u)) * (0.5 + 0.5 * cos(0.48 * v));
        let lip: RGB = mix([124, 73, 71], [141, 86, 79], soft(mid - 1, mid + 4, v));
        lip = mix(
          lip,
          [91, 53, 52],
          0.84 * exp(-sq((v - mid) / 1.28)) + 0.21 * exp(-sq((v - top) / 2.3)),
        );
        c = mix(c, [lip[0] + ridge * 3, lip[1] + ridge * 2.7, lip[2] + ridge * 2.5], inside);
      }
      if (
        v < 424 &&
        v > 226 &&
        (polygon(u, v, brows) || polygon(u, v, cheek) || polygon(u, v, diamond))
      )
        c = [210, 183, 167];
    }
    f =
      1 +
      0.009 * pore +
      0.017 * sin(y * 13 + z * 16) * cos(x * 24 - z * 12) +
      0.006 * sin(x * 142 + y * 87);
    if (y < 5.798 + 0.075 * a) {
      c = abs(y - (5.73 + 0.32 * a)) < 0.01 ? base.brass : [67, 32, 35];
      if (abs(y - 5.715) + a * 0.97 < 0.025) c = [169, 148, 74];
    }
  } else if (s === "head_mouth_eyes" && k >= 57) {
    const [u, v] = faceUV(x, y),
      dx = (u - 45.5) / 10.8,
      dy = (v - 317) / 10.8,
      r = Math.sqrt(dx * dx + dy * dy),
      theta = Math.atan2(dy, dx);
    // Warm-white sclera, limbal ring, pupil, and several scales of radial iris
    // filaments. No painted catchlight: highlights must move when lights move.
    c = [180, 164, 150];
    if (r < 1.1) {
      const rays =
        sin(theta * 27 + 0.77 * sin(7 * r + theta * 6)) + 0.41 * sin(53 * theta - 13 * r);
      const inner = soft(0.42, 0.64, r) * soft(0.96, 0.75, r);
      c = mix([51, 67, 86], [78 + 13 * rays, 104 + 11 * rays, 129 + 13 * rays], inner);
      c = mix(c, [35, 42, 49], soft(0.52, 0.36, r));
      c = mix(c, [59, 57, 60], soft(0.96, 1.09, r));
    }
    const t = (u - 45.5) / 24.7,
      almond = Math.max(0, 1 - t * t),
      up = 317 - 9 * almond - 1.6 * t,
      lo = 317 + 6.6 * almond - 1.6 * t;
    c = mix(c, [75, 43, 38], soft(up + 1.1, up - 1.4, v) * 0.92);
    c = mix(c, [157, 87, 74], soft(lo - 0.4, lo + 1.3, v) * 0.78);
  } else if (draw === "skin") {
    f = 1 + 0.015 * pore;
  } else if (draw === "metal") {
    const dx = a / 0.144,
      dy = abs(y - 4.067) / 0.124,
      rim = Math.max(dx, dy, (dx + dy) * 0.64);
    c =
      rim > 1.0
        ? [103, 44, 50]
        : rim > 0.88 || abs(rim - 0.72) < 0.026
          ? [145, 144, 141]
          : [173, 170, 164];
    f = 1 + 0.018 * sin(119 * y + z * 47);
  } else if (draw === "hide") {
    f = 1 + 0.093 * sin(y * 49 + cos(a * 39)) * sin(x * 72 + z * 28) + 0.039 * pore;
    if (is(s, "_leg")) {
      const rim = 2.14 - 0.6 * abs(a - 0.78),
        stitch = abs(y - rim);
      if (stitch < 0.03 || abs(y - 0.63 - 0.19 * (a - 0.98)) < 0.015) c = [111, 58, 51];
      if (z < -0.12 && abs(a - 1.1) < 0.033 && abs(((y + 0.05) % 0.34) - 0.17) < 0.027)
        c = base.brass;
    }
    if (
      is(s, "_hand") &&
      z < -0.1 &&
      abs(a - (2.02 - (y - 3.73) * 0.64)) < 0.031 &&
      abs(((y + 0.01) % 0.24) - 0.12) < 0.032
    )
      c = base.brass;
    if (s === "hips_pouch" && abs(y - 4.24 + 0.24 * a) < 0.018) c = [112, 60, 55];
  } else if (draw === "fabric" || draw === "tight") {
    f =
      1 +
      0.082 * sin(y * 102 + z * 22) * sin(x * 112 + z * 51) +
      0.035 * cos(x * 28 - z * 2) * sin(y * 14);
    if (s === "torso" && z > 0.12) {
      const seam = 0.145 + 0.15 * sq(y - 4.48) + 0.09 * Math.max(0, y - 4.95);
      if (abs(a - seam) < 0.014) c = [118, 54, 60];
      if (y > 5.32 && y < 5.56) {
        const hole0 = sq(a / 0.032) + sq((y - 5.383) / 0.037),
          hole1 = sq((a - 0.084) / 0.039) + sq((y - 5.402 - 0.8 * (a - 0.084)) / 0.025);
        if (Math.min(hole0, hole1) < 1.23)
          c = Math.min(hole0, hole1) < 0.88 ? base.skin : [72, 33, 40];
      }
    }
    if (s === "hips_skirt" && z > 0.25) {
      const w = 0.12 + 0.105 * (4.15 - y);
      if (abs(a - w) < 0.018) c = [124, 55, 64];
      if (a < w && y < 4.09) {
        const q = (y - 3.1) / 0.9;
        if (abs(a - 0.045 - 0.04 * cos(q * 12)) < 0.011 || abs(a - 0.084 * sin(q * 8)) < 0.008)
          c = [67, 30, 39];
      }
    }
  }
  return [c[0] * f, c[1] * f, c[2] * f];
}
/** Mapless fallback, suitable for tiny distant triangles. RGB channels are linear;
 * the textured path instead encodes the original pigment as sRGB bytes. */
export function vertexColor(
  s: string,
  _u: number,
  _v: number,
  p: Point,
  k = 0,
): readonly [number, number, number, number] {
  const c = pigment(s, k, ...p);
  return [linear(c[0]), linear(c[1]), linear(c[2]), 1];
}
