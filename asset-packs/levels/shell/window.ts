import type { Vec3 } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { apertureDomains } from "../plan/spec";
import type { Finish } from "../plan/spec";
import { mix } from "./surface";
import type { Skin } from "./surface";

/** @param u - Fraction between arc stations. @param v - Height / local
 * soffit. @param depth - Inward reveal distance, m. @returns World vertex. */
export type WallMap = (u: number, v: number, depth?: number) => Vec3;

/** @param f - Resolved channels. @returns Whether the new room opening
 * differs from the old fixed rectangle. Changing tint alone cannot change
 * physical contact or framing. The two passage-only inputs do not affect
 * rooms. */
export function customWindow(f: Finish) {
  for (const [k, domain] of Object.entries(apertureDomains)) {
    if (k === "windowBias" || k === "passageWindows" || k === "glassTint") continue;
    if (f[k as keyof Finish] !== domain[3]) return true;
  }
  return false;
}

/** @param skin - Module scope. @param id - Unique bay side. @param side -
 * Lateral sign relative to the directed arc. @returns A stable sample:
 * bias can disable either side without rerolling the other. */
export function passageWindow(skin: Skin, id: string, side: number) {
  const f = skin.style;
  const coverage = f.passageWindows * (1 + Math.min(0, side * f.windowBias));
  return coverage > 0 && fraction(skin.seed, skin.prefix + id + "glass") < coverage;
}

/** @param a - Entry points ordered bottom to top. @param b - Exit points
 * in the same order. @param knots - Normalized heights of those points.
 * @param inward - Offset along the local bay normal. @returns The original
 * piecewise-linear sweeper at an arbitrary wall fraction. Interpolate first
 * on each end, then along the bay; a taper and a gradient can coexist. */
export function wallMap(
  a: readonly Vec3[],
  b: readonly Vec3[],
  knots: readonly number[],
  inward: (p: Vec3, depth: number) => Vec3,
): WallMap {
  return (u, v, depth = 0) => {
    const hi = Math.max(
      1,
      knots.findIndex((y) => y >= v),
    );
    const low = knots[hi - 1],
      high = knots[hi];
    const A = a[hi - 1],
      B = b[hi - 1],
      C = b[hi],
      D = a[hi];
    if (low === undefined || high === undefined || !A || !B || !C || !D || v < low || v > high)
      throw RangeError("Window outside wall profile");
    const t = (v - low) / (high - low);
    return inward(mix(mix(A, D, t), mix(B, C, t), u), depth);
  };
}

/** @param skin - Actual optical and physical writer. @param id - Stable
 * face address. @param index - Bay ordinal (not a random number).
 * @param p - Local wall parameterization. @param knots - Original profile
 * breakpoints, including 0 and 1. @param width - Lesser chord, metres.
 * @param height - Lesser height, metres. @param reverse - Invert the strip
 * winding on the opposite bank.
 * @returns Structural wall surrounding an actual opening, never a decal on
 * top of an opaque quad. Preserve every original wall landmark along both
 * jambs: straight panes on a curved tube would otherwise leave holes. */
export function windowBay(
  skin: Skin,
  id: string,
  index: number,
  p: WallMap,
  knots: readonly number[],
  width: number,
  height: number,
  reverse = false,
) {
  const f = skin.style,
    lo = f.windowSill,
    hi = f.windowHead;
  const taper = f.windowTaper * (f.alternateTaper && index % 2 ? -1 : 1);
  // Interpolate between the full width and the narrower end; the minimum
  // allowed 26% always leaves a positive area, even at the smallest span.
  const span = (v: number) =>
    f.windowSpan *
    (1 - Math.abs(taper) * (taper > 0 ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo)));
  const x = (u: number, v: number) => 0.5 + (u - 0.5) * span(v);
  const open = fraction(skin.seed, skin.prefix + id + "unglazed") < f.unglazed;
  const bars = Array.from(
    { length: f.transoms },
    (_, i) => lo + ((hi - lo) * (i + 1)) / (f.transoms + 1),
  );
  const levels = Array.from(new Set([...knots, lo, ...bars, hi])).sort((a, b) => a - b);
  // The frame is a dimensional reveal, not an artificial opaque pane.
  // Cap the bar width relative to each *narrow* light, not the parent bay.
  const dx = Math.min(
    0.19 / (f.mullions + 1),
    (f.trim * 0.42) / width / Math.max(span(lo), span(hi)),
  );
  const dy = Math.min(((hi - lo) * 0.18) / (f.transoms + 1), (f.trim * 0.42) / height);
  const depth = Math.min(f.trim * 0.66, width * 0.055);
  const plate = (name: string, a: Vec3, b: Vec3, c: Vec3, d: Vec3, glass = false) => {
    if (reverse) skin.quad(id + "." + name, glass ? "glass" : "wall", d, c, b, a, true);
    else skin.quad(id + "." + name, glass ? "glass" : "wall", a, b, c, d, true);
  };
  for (let j = 1; j < levels.length; j++) {
    const bottom = levels[j - 1],
      top = levels[j];
    if (bottom === undefined || top === undefined) throw RangeError("Open glazing profile");
    const strip = (name: string, a: number, b: number, c: number, d: number, glass = false) => {
      plate(name, p(a, bottom), p(b, bottom), p(c, top), p(d, top), glass);
    };
    if (top <= lo || bottom >= hi) {
      strip(top <= lo ? "sill" : "lintel", 0, 1, 1, 0);
      continue;
    }
    const l = x(0, bottom),
      r = x(1, bottom),
      L = x(0, top),
      R = x(1, top);
    strip("left", 0, l, L, 0);
    strip("right", r, 1, 1, R);
    if (!open) {
      const row = bars.filter((y) => bottom >= y).length;
      for (let k = 0; k <= f.mullions; k++) {
        const a = k / (f.mullions + 1),
          b = (k + 1) / (f.mullions + 1);
        strip(
          "pane." + String(row) + "." + String(k),
          x(a, bottom),
          x(b, bottom),
          x(b, top),
          x(a, top),
          true,
        );
      }
    }

    // Bars are fitted to the glazing surface, including the angled crown.
    // Separate exposed faces have independent semantic owners, not meshes.
    for (let k = 0; k <= f.mullions + 1; k++) {
      const u = k / (f.mullions + 1),
        key =
          id +
          (k === 0 ? ".leftJamb" : k === f.mullions + 1 ? ".rightJamb" : ".mullion." + String(k));
      const a = Math.max(0, u - dx),
        b = Math.min(1, u + dx);
      const frame = (s: number, t: number, d: number) => p(x(s, t), t, d);
      skin.quad(
        key,
        "rib",
        frame(a, bottom, depth),
        frame(b, bottom, depth),
        frame(b, top, depth),
        frame(a, top, depth),
        open && k > 0 && k <= f.mullions,
      );
      if (skin.lod < 2)
        for (const edge of [a, b]) {
          skin.quad(
            key,
            "rib",
            frame(edge, bottom, 0),
            frame(edge, bottom, depth),
            frame(edge, top, depth),
            frame(edge, top, 0),
          );
        }
    }
  }
  for (let k = 0; k <= f.transoms + 1; k++) {
    const v = lo + ((hi - lo) * k) / (f.transoms + 1),
      key =
        id + (k === 0 ? ".sillCap" : k === f.transoms + 1 ? ".headCap" : ".transom." + String(k));
    const a = Math.max(lo, v - dy),
      b = Math.min(hi, v + dy);
    const edge = (u: number, h: number, d: number) => p(x(u, h), h, d);
    skin.quad(
      key,
      "rib",
      edge(0, a, depth),
      edge(1, a, depth),
      edge(1, b, depth),
      edge(0, b, depth),
      open && k > 0 && k <= f.transoms,
    );
    if (skin.lod < 2)
      for (const y of [a, b])
        skin.quad(key, "rib", edge(0, y, 0), edge(1, y, 0), edge(1, y, depth), edge(0, y, depth));
    if (skin.lod === 0)
      skin.quad(
        key + ".bead",
        "steel",
        edge(0, a, depth + 0.002),
        edge(1, a, depth + 0.002),
        edge(1, a + (b - a) * 0.14, depth + 0.002),
        edge(0, a + (b - a) * 0.14, depth + 0.002),
      );
  }
}
