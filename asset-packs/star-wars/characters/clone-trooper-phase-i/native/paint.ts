import type { MotionVec as V, AssetRig } from "@scenurgy/asset-sdk";
import type { SourcePart } from "./native-types";
import type { Controls } from "../recipe";
type RGB = readonly [number, number, number];
const tau = Math.PI * 2;
const diff = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const inner = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: V): V => {
  const n = Math.hypot(...a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
const unpack = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** Axial charts are generated from each physical shell, independently of any original UVs.
 * Helmet parts deliberately share one chart so the markings meet along the source seams. */
export function chart(parts: readonly SourcePart[], basis: V = [0, 1, 0]) {
  const y = norm(basis),
    x = norm(cross(y, [0, 0, 1])),
    z = norm(cross(x, y));
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts)
    for (let i = 0; i < p.p.length; i += 3) {
      const v: V = [p.p[i]!, p.p[i + 1]!, p.p[i + 2]!];
      for (const [k, a] of [x, y, z].entries()) {
        const val = inner(v, a);
        lo[k] = Math.min(lo[k]!, val);
        hi[k] = Math.max(hi[k]!, val);
      }
    }
  const co = (i: number, b: V, p: V) => (inner(p, b) - lo[i]!) / Math.max(0.00025, hi[i]! - lo[i]!);
  return (p: V): readonly [number, number] => {
    const dx = co(0, x, p) * 2 - 1,
      dz = co(2, z, p) * 2 - 1;
    return [0.5 + Math.atan2(dx, dz) / tau, clamp(co(1, y, p))];
  };
}
export function limbAxis(p: SourcePart, joints: AssetRig["joints"]): V {
  const side = p.id.startsWith("left-") ? "left" : p.id.startsWith("right-") ? "right" : "";
  const name = p.chart;
  const chain = name.endsWith("thigh")
    ? ["Thigh", "Shin"]
    : name === "shin" || name === "knee" || name === "strap"
      ? ["Shin", "Foot"]
      : name === "forearm" || name === "instrument"
        ? ["Forearm", "Hand"]
        : name === "bicep" || name.endsWith("bell")
          ? ["UpperArm", "Forearm"]
          : undefined;
  if (!chain || !side) return [0, 1, 0];
  return diff(
    joints.find((j) => j.id === side + chain[0])!.at,
    joints.find((j) => j.id === side + chain[1])!.at,
  );
}
const h = (x: number, y: number, n: number) => {
  let a = Math.imul(x + 41, 73856093) ^ Math.imul(y + 71, 19349663) ^ Math.imul(n + 13, 83492791);
  a = Math.imul(a ^ (a >>> 13), 0x6bb73e13);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
};
/** Continuous value noise; wrapping the angular coordinate keeps the chart seam
 * invisible. Octave colours represent bare grey primer, dust, and small chips,
 * not normals, shadows, highlights, or any of the reference's texture pixels. */
function field(x: number, y: number, n: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = x - i,
    fy = y - j,
    a = fx * fx * (3 - 2 * fx),
    b = fy * fy * (3 - 2 * fy);
  const lo = h(i, j, n) * (1 - a) + h(i + 1, j, n) * a,
    hi = h(i, j + 1, n) * (1 - a) + h(i + 1, j + 1, n) * a;
  return lo * (1 - b) + hi * b;
}
const smooth = (a: number, b: number, x: number) => {
  const s = clamp((x - a) / (b - a));
  return s * s * (3 - 2 * s);
};
const band = (x: number, lo: number, hi: number, w: number) =>
  smooth(lo - w, lo + w, x) * (1 - smooth(hi - w, hi + w, x));
export function makePigment(part: SourcePart, size: number, p: Controls) {
  const pixels = new Uint8Array(size * size * 4),
    white = unpack(p.armorColor),
    green = unpack(p.unitColor),
    charcoal: RGB = [36, 39, 39],
    silver: RGB = [122, 122, 115],
    red: RGB = [112, 50, 45],
    brown: RGB = [72, 59, 48];
  const side = part.id.startsWith("right") ? -1 : 1,
    kind = part.chart,
    seed = p.seed + ([...kind].reduce((a, c) => a + c.charCodeAt(0), 0) % 131);
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      const u = (col + 0.5) / size,
        t = (row + 0.5) / size,
        a = (u - 0.5) * tau,
        ang = Math.abs(a),
        sx = Math.sin(a),
        fw = Math.cos(a),
        x = Math.abs(sx),
        w = 1 / size;
      let ink = part.finish === "green" ? 1 : 0,
        c: RGB = part.finish === "fabric" ? charcoal : part.finish === "iron" ? silver : white,
        mul = 1,
        patina = 1;
      if (kind === "visor") {
        c = [25, 38, 43];
        ink = 0;
        patina = 0;
      } else if (kind === "helmet") {
        patina = 0.52;
        if (part.id === "faceplate") {
          // One broad, dipped chevron on each cheek. The swept lower edge wraps
          // the inset cheek plane before returning into the central rebreather.
          ink = ang < 1.36 ? band(t, 0.031 + 0.203 * ang, 0.33 + 0.193 * ang, 1.3 * w) : 0;
          if (ang > 0.4 && ang < 1.34) {
            const fold = 0.232 + 0.188 * ang,
              crease =
                (1 - smooth(0.002, 0.016, Math.abs(t - fold))) * band(ang, 0.438, 1.34, 0.009);
            const returnLip =
              (1 - smooth(0.003, 0.019, Math.abs(ang - (0.395 + (t - 0.24) * 0.63)))) *
              band(t, 0.235, 0.312, 0.008);
            const rail = Math.max(crease, returnLip);
            if (rail > 0) {
              ink *= 1 - rail;
              c = [47, 53, 45];
              mul = 1 - 0.18 * rail;
            }
            if (t > 0.16 + 0.11 * ang && t < fold - 0.008) mul *= 0.89;
          }
          if (ang < 0.805 && ang > 0.062 && Math.abs(t - (0.352 - 0.326 * ang)) < 0.0044) {
            ink = 0;
            c = brown;
            mul = 0.84;
          }
          const mid = 0.319 - 0.15 * ang - 0.2 * ang * ang,
            half = 0.0305 * Math.max(0, 1 - (ang / 0.244) ** 1.4);
          if (ang < 0.12 && t > 0.327 && t < 0.355) ink = 1;
          if (ang < 0.244 && t > mid - half && t < mid + half) {
            ink = 0;
            c = [83, 67, 54];
            if (
              ((ang - 0.062) / 0.021) ** 2 + ((t - 0.315) / 0.019) ** 2 < 1 ||
              ((ang - 0.153) / 0.022) ** 2 + ((t - 0.285) / 0.02) ** 2 < 1
            )
              c = [101, 98, 87];
          }
          if (t < 0.035 + 0.042 * Math.min(ang, 1.9)) {
            ink = 0;
            c = [121, 121, 112];
          }
          if (t > 0.581 && t < 0.609 && ang < 1.37) {
            ink = 0;
            c = [84, 83, 79];
          }
          // Brown enamel vents under both temples are narrow rounded slits, not grey stripes.
          if (t > 0.139 && t < 0.22 && ang > 1.16 && ang < 1.92) {
            const d = (ang - (1.26 + (t - 0.18) * 0.63)) / 0.112,
              n = Math.round(d);
            if (n >= 0 && n < 6 && ((d - n) / 0.15) ** 2 + ((t - 0.181) / 0.034) ** 2 < 1) {
              ink = 0;
              c = [75, 62, 49];
            }
          }
        } else if (part.id === "helmet-crown") {
          if (t > 0.595 && t < 0.62 && ang < 1.31) {
            c = [86, 86, 80];
          }
          const rim = ((ang - 1.55) / 0.3) ** 2 + ((t - 0.51) / 0.144) ** 2;
          if (ang > 1.16 && ang < 2.0 && t > 0.57 && rim > 0.92 && rim < 1.12) c = [94, 94, 85];
          if (ang > 1.3 && ang < 1.91 && t < 0.612 && t > 0.272) {
            c = [200, 200, 192];
            const circle = ((ang - 1.532) / 0.064) ** 2 + ((t - 0.59) / 0.029) ** 2;
            if (circle < 1.22) c = circle > 0.63 ? [90, 88, 82] : [158, 156, 148];
          }
          if (fw < -0.58 && ang > 2.9 && t > 0.095 && t < 0.6) {
            c = [126, 123, 112];
          }
          if (fw < -0.6 && t > 0.58 && t < 0.621) {
            c = [84, 83, 75];
          }
          // Asymmetric burgundy unit emblem: disc with a negative arrow cut and
          // three separate swept tail feathers; hand-authored on our own chart.
          const d = a - 0.466,
            v = t - 0.675;
          if (
            (d / 0.101) ** 2 + (v / 0.032) ** 2 < 1 &&
            !(d < 0.054 && Math.abs(v) < (0.057 - d) * 0.086)
          )
            c = red;
          if (a > 0.155 && a < 0.455) {
            const f = (a - 0.155) / 0.3;
            for (const k of [-1, 0, 1])
              if (
                Math.abs(v - k * 0.03 * (1 - f)) <
                (0.0065 * (1 - f) + 0.0018) * Math.min(1, (a - 0.155) / 0.028)
              )
                c = red;
          }
        } else {
          ink = 0;
          c = [76, 64, 52];
        }
      } else if (kind === "fin") {
        // Along the spine the same fractions represent the two co-moulded edges
        // irrespective of local dome height, thanks to the fin's swept chart.
        patina = 0.65;
        mul = 1 - 0.24 * smooth(0.9, 1.57, ang);
        if (ang > 0.89 && ang < 1.13) mul *= 0.8;
        if (ang > 1.13 && ang < 1.22) mul *= 1.08;
      } else if (kind === "chest") {
        if (fw >= 0) {
          ink = band(x, -0.09 + 1.15 * t, 0.35 + 1.15 * t, 0.013) * band(t, 0.1, 0.7, 0.012);
          if (ang < 0.014 && t > 0.53) c = [96, 89, 79];
          if (sx < -0.76 && sx > -0.93 && ((t > 0.47 && t < 0.486) || (t > 0.507 && t < 0.523))) {
            c = charcoal;
            ink = 0;
          }
        } else ink = band(t, 0.41 + 0.14 * x, 0.56 + 0.17 * x, 0.012) * band(x, 0.26, 0.99, 0.02);
        patina = 0.47;
      } else if (kind === "abdomen") {
        if (fw > 0) {
          ink = band(ang, 0.17 + 0.14 * t, 0.36 + 0.23 * t, 0.016);
          if (Math.abs(ang - (0.28 + 0.17 * t)) < 0.037) {
            ink = 0;
            c = [77, 82, 73];
          }
          if (Math.abs(ang - (0.29 + 0.17 * t)) < 0.016 && Math.cos(28 * t) > 0.34) {
            ink = 0;
            c = silver;
          }
        }
      } else if (kind.endsWith("-bell")) {
        ink = band(t, -1, 0.43 - 0.31 * side * sx, 0.015);
        if (side === 1 && t > 0.54 && t < 0.96) {
          const u = side * sx;
          if (
            (u > -0.69 &&
              u < 0.52 &&
              Math.abs(t - (0.81 - 0.13 * Math.cos((u + 0.13) * 4.7))) < 0.027) ||
            (u > -0.28 && u < 0.39 && Math.abs(t - (0.79 + 0.15 * (u + 0.1))) < 0.021)
          )
            ink = 1;
        }
      } else if (kind.endsWith("-thigh")) {
        // The stroke runs from the outer hip down to the inside of the thigh,
        // not down its front centre. Parameterize it in circumferential radians.
        const edge = (t - 0.6) * 6.15 - 0.22;
        ink = band(side * a, edge - (1.46 + 0.47 * t), edge, 0.035) * band(t, 0.45, 1.1, 0.01);
        if (fw < -0.42 && t > 0.15 && t < 0.78 && Math.abs(x - (0.68 - 0.28 * t)) < 0.022)
          c = silver;
        patina = 1.38;
      } else if (kind === "boot" || kind === "ankle") {
        if (kind === "boot" && t < 0.063) c = [74, 73, 69];
        if (t > 0.15 && t < 0.8 && fw > -0.8) {
          for (const y of [0.27, 0.43, 0.63]) {
            const dy = Math.abs(t - y + 0.038 * x * x);
            if (dy < 0.011) c = [126, 124, 111];
            else if (dy < 0.027) c = [193, 191, 180];
          }
        }
        patina = 1.6;
      } else if (kind === "pouch" || kind === "instrument") {
        if (fw > 0.06) {
          const k = Math.max(ang / 0.782, Math.abs((t - 0.59) / 0.251)),
            k2 = Math.max(ang / 0.52, Math.abs((t - 0.6) / 0.183));
          if (k < 1.12 && k > 0.96) c = [100, 99, 89];
          else if (k < 0.96) c = [201, 199, 186];
          if (k2 < 1 && k2 > 0.75) c = [113, 110, 97];
          else if (k2 < 0.75) c = [171, 171, 156];
          if (ang < 0.34 && t > 0.31 && t < 0.35) c = brown;
        }
      } else if (kind === "cod") {
        if (fw > 0.64 && part.id === "pelvic-cup") {
          const dist = Math.max(ang / (0.22 + 0.24 * t), Math.abs((t - 0.263) / 0.147));
          if (dist < 1.1 && dist > 0.93) c = [119, 115, 105];
        }
      } else if (kind === "backPanel") {
        if (fw < -0.16) {
          if (t < 0.13 || t > 0.94 || x > 0.86) c = [152, 150, 137];
          for (const cen of [-0.63, -0.23, 0.23, 0.63]) {
            const r = ((sx - cen) / 0.097) ** 2 + ((t - 0.73) / 0.099) ** 2;
            if (r < 1) c = r > 0.38 ? [111, 107, 94] : [165, 162, 143];
          }
          if (x < 0.72 && t > 0.2 && t < 0.48) {
            c = [119, 114, 94];
            if (Math.cos(sx * 58) > 0.22 && t > 0.24 && t < 0.44) c = [179, 179, 164];
          }
        }
      } else if (kind === "canister") {
        if (x > 0.56 && Math.cos(a * 98) > 0.1) c = [132, 130, 114];
        if (fw < -0.25 && x < 0.58 && t > 0.33 && t < 0.76 && Math.cos(a * 42) > 0.57)
          c = [125, 124, 117];
      } else if (kind === "belt" || kind === "strap") {
        if (fw < 0.24 && Math.cos(t * 79) > 0.2 && t > 0.14 && t < 0.88) c = silver;
      }
      if (kind === "shin" || kind === "forearm")
        patina = 1.02 + 0.56 * (1 - smooth(0.06, 0.3, t)) + 0.18 * smooth(0.7, 0.9, t);
      const f0 = field(u * 41.7, t * 23.4, seed),
        f1 = field(u * 146.4, t * 78.8, seed + 43),
        f2 = field(u * 337.3, t * 215.4, seed + 72);
      const irregular = h(col, row, seed + 6),
        macro = 0.37 * f0 + 0.38 * f1 + 0.25 * f2;
      const fog = smooth(0.46, 0.79, macro + 0.07 * (irregular - 0.5)),
        speck = smooth(0.625, 0.77, macro + 0.18 * (irregular - 0.5));
      const rough = p.wear * patina,
        grime = clamp(rough * (0.012 + 0.18 * fog + 0.37 * speck));
      const chip = ink
        ? smooth(0.61, 0.8, macro + 0.12 * (irregular - 0.5)) * p.wear * 0.38
        : c === red
          ? smooth(0.52, 0.76, macro + 0.11 * (irregular - 0.5)) * p.wear * 0.42
          : 0;
      const fabric = part.finish === "fabric";
      const cloth = fabric
        ? 1 +
          0.052 * Math.sin((u * 186 + t * 86) * Math.PI) * Math.sin((u * 173 - t * 73) * Math.PI) +
          0.1 * (irregular - 0.5)
        : 1;
      const i = (row * size + col) * 4;
      for (let k = 0; k < 3; k++) {
        const coat = (c[k]! * (1 - ink) + green[k]! * ink) * (1 - chip) + white[k]! * chip;
        pixels[i + k] = Math.round(
          (coat * mul * (1 - grime) + (fabric ? 37 : [110, 108, 99][k]!) * grime) * cloth,
        );
      }
      pixels[i + 3] = 255;
    }
  return pixels;
}
/** A separate cylindrical chart along the crest's longitudinal axis. Windowed
 * cross-sections follow the top bend and vertical rear fin rather than stretching
 * a forehead chart over a nearly edge-on blade. No reference UV data is used. */
export function crestChart(p: SourcePart) {
  const knots = 22,
    loZ = Math.min(...p.p.filter((_, i) => i % 3 === 2)),
    hiZ = Math.max(...p.p.filter((_, i) => i % 3 === 2));
  const mid: number[] = [],
    radius: number[] = [];
  for (let i = 0; i < knots; i++) {
    const z = loZ + ((hiZ - loZ) * i) / (knots - 1),
      ys: number[] = [];
    for (let k = 0; k < p.p.length; k += 3)
      if (Math.abs(p.p[k + 2]! - z) < 0.0105) ys.push(p.p[k + 1]!);
    if (!ys.length) {
      let d = Infinity,
        anchor = 1.77;
      for (let k = 0; k < p.p.length; k += 3) {
        const e = Math.abs(p.p[k + 2]! - z);
        if (e < d) {
          d = e;
          anchor = p.p[k + 1]!;
        }
      }
      ys.push(anchor);
    }
    const l = Math.min(...ys),
      h = Math.max(...ys);
    mid.push((h + l) * 0.5);
    radius.push(Math.max(0.003, (h - l) * 0.5));
  }
  return (v: V): readonly [number, number] => {
    const t = clamp((v[2] - loZ) / (hiZ - loZ)),
      f = t * (knots - 1),
      i = Math.min(knots - 2, Math.floor(f)),
      w = f - i;
    const c = mid[i]! * (1 - w) + mid[i + 1]! * w,
      r = radius[i]! * (1 - w) + radius[i + 1]! * w;
    return [0.5 + Math.atan2(v[0] / 0.0147, (v[1] - c) / r) / tau, t];
  };
}
