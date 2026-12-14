import { offset, shift } from "../core/index.js";
import type { RouteFrame } from "../core/index.js";
import type { RouteFinish, RouteSkin } from "../core/skin.js";
import { advance, prism } from "../core/sweep.js";
import type { RailParameters } from "./parameters";
import { lateral } from "./plan";
import type { RailPlan, RailRun } from "./plan";

/** @param a - Base sRGB8. @param b - Secondary colour. @param t - Bounded
 * tint fraction. @returns A packed palette colour, never a per-part draw. */
function mix(a: number, b: number, t: number) {
  const channel = (bits: number) =>
    Math.round(((a >> bits) & 255) * (1 - t) + ((b >> bits) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
/** @param p - Resolved assignment. @returns Bounded batch palette. Worn
 * tread may be polished while the web underneath remains heavily oxidized.
 * Presets never change the mapping from substance to semantic part. */
export function railPalette(p: RailParameters): Readonly<Record<string, RouteFinish>> {
  const { rust, weathering, wear } = p;
  const tie = {
    substance: p.sleeper,
    metallic: p.sleeper === "steel" ? 0.67 : 0,
    weathering,
    roughness: p.sleeper === "steel" ? 0.5 : 0.84,
  };
  const metal = {
    substance: "steel",
    metallic: 0.85 - rust * 0.64,
    roughness: 0.43 + 0.46 * rust,
    weathering,
  };
  const mineral = { substance: "stone", roughness: 0.94, weathering };
  return {
    ballast: { ...mineral, color: p.ballastColor },
    chips: { ...mineral, color: mix(p.ballastColor, 0xe2d5b2, 0.34) },
    shale: { ...mineral, color: mix(p.ballastColor, 0x211c1b, 0.43) },
    timber: { ...tie, color: p.tieColor },
    dark: { ...tie, color: mix(p.tieColor, 0x19140e, p.variance * 0.64) },
    pale: { ...tie, color: mix(p.tieColor, 0xeee3cd, p.variance * 0.44) },
    iron: { ...metal, color: mix(p.bodyColor, 0x914323, rust) },
    polish: {
      ...metal,
      color: mix(p.headColor, 0x84371f, rust * (1 - wear)),
      roughness: 0.61 - 0.45 * wear,
      metallic: 0.52 + 0.44 * wear,
    },
    clips: { ...metal, color: mix(p.clipColor, 0x814123, 0.52 * rust) },
    planking: { color: p.boardColor, substance: "timber", roughness: 0.81, weathering },
    light: { color: p.markerColor, emission: p.lighting, substance: "ceramic", roughness: 0.36 },
    blades: { color: p.weedColor, substance: "plant", roughness: 1 },
  };
}
/** @param seed - Design seed. @param i - Stable bay address. @param channel -
 * Independent decision. @returns A deterministic fraction. Omitting all the
 * stones at a distance must not change the wear of the next sleeper. */
export function fraction(seed: number, i: number, channel: number) {
  let v =
    (Math.imul(seed + 11, 0x35d0ba77) ^
      Math.imul(i + 1, 0x9e3779b9) ^
      Math.imul(channel + 1, 0x7feb352d)) >>>
    0;
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
/** @param skin - Batch writer. @param plan - Physical datums. @param run -
 * Alignment. @param f - Tie centre frame. @param i - Bay address.
 * @param seed - Stable run stream. End lighting and clips are optical:
 * a lost fastener changes what can be seen, not the structural bed mesh. */
export function fittings(
  skin: RouteSkin,
  plan: RailPlan,
  run: RailRun,
  f: RouteFrame,
  i: number,
  seed: number,
) {
  const { p, d, base } = plan;
  const near = skin.lod === 0;
  const foot = (p.headWidth * p.footRatio) / 2;
  const h = -p.railHeight;
  for (const side of [-1, 1]) {
    const x = side * d.railCenter;
    const label = run.id + "." + (side < 0 ? "left" : "right") + "." + String(i);
    const clear = (at: number, r: number) =>
      run.yieldTo.every((c) => Math.abs(lateral(base, offset(f, at)) - c) > d.tieHalf + r);
    const toe = side * (d.tieHalf - p.overhang * 0.21);
    if (p.lighting > 0 && i % p.markerPitch === 0 && clear(toe, 0.11)) {
      const radius = Math.min(0.045, p.overhang * 0.14);
      prism(
        skin,
        label + ".beacon",
        "light",
        advance(f, -p.sleeperWidth * 0.29),
        advance(f, p.sleeperWidth * 0.29),
        toe - radius,
        toe + radius,
        h,
        h + 0.022,
        { start: true, end: true },
      );
    }
    if (!near || !clear(x, foot + 0.08) || fraction(seed, i, side + 3) >= p.fasteners) continue;
    const clamp = (0.85 * p.sleeperWidth) / 2;
    const pad = Math.min(0.017, p.railHeight * 0.11);
    for (const sign of [-1, 1]) {
      const at = x + sign * (foot + 0.018);
      const id = label + "." + (sign < 0 ? "a" : "b");
      prism(
        skin,
        id + ".clamp",
        "clips",
        advance(f, -clamp),
        advance(f, clamp),
        at - 0.024,
        at + 0.024,
        h,
        h + pad,
        { start: true, end: true },
      );
      // The raised bolt is deliberately a different semantic occurrence:
      // a hit on it must not resolve to the rail head or the bearer below.
      prism(
        skin,
        id + ".bolt",
        "iron",
        advance(f, -0.014),
        advance(f, 0.014),
        at - 0.014,
        at + 0.014,
        h + pad,
        h + pad + 0.017,
        { start: true, end: true },
      );
    }
  }
}
/** @param skin - Batch writer. @param plan - Bed heights. @param run -
 * Current sweep. @param f - Frame sampled within the bay. @param i - Bay
 * address. @param seed - Stable stream. Small aggregate is one addressable
 * patch per bay. No colliders or render objects are allocated per stone. */
export function ballastDetails(
  skin: RouteSkin,
  plan: RailPlan,
  run: RailRun,
  f: RouteFrame,
  i: number,
  seed: number,
) {
  if (skin.lod === 2) return;
  const { base, d, p } = plan;
  const clear = (x: number) =>
    run.yieldTo.every((c) => Math.abs(lateral(base, offset(f, x)) - c) > d.shelf + 0.13);
  const near = skin.lod === 0;
  for (const side of [-1, 1]) {
    const rng = (n: number) => fraction(seed, i, (side + 2) * 334 + n);
    const id = run.id + "." + (side < 0 ? "left" : "right") + "." + String(i);
    const margin = Math.min(0.08, p.shoulder * 0.29);
    const a = side * (d.tieHalf + margin + rng(0) * (p.shoulder - 2 * margin));
    if (clear(a) && rng(1) < p.vegetation) {
      // A tuft is a fan of angled folded blades, not a vertical billboard.
      const root = offset(f, a, -d.height);
      for (let k = 0; k < (near ? 8 : 3); k++) {
        const phase = k * 2.39996;
        const end = shift(
          shift(root, f.right, Math.sin(phase) * 0.094),
          f.forward,
          Math.cos(phase) * 0.094,
        );
        const tip = shift(end, f.up, (0.38 + 0.62 * rng(2 + k)) * p.bladeHeight);
        const spread = shift(
          shift(root, f.right, Math.cos(phase) * 0.021),
          f.forward,
          -Math.sin(phase) * 0.021,
        );
        skin.tri(id + ".tuft", "blades", root, tip, spread);
      }
    }
    if (!near) continue;
    for (let k = 0; k < Math.round(p.grit * 28); k++) {
      const r =
        Math.min(p.grain, p.shoulder * 0.34, p.sleeperHeight * 0.6) *
        (0.54 + rng(14 + 5 * k) * 0.61);
      const x = side * (d.tieHalf + r + rng(15 + 5 * k) * (p.shoulder - 2 * r));
      if (!clear(x)) continue;
      const z = (rng(16 + 5 * k) - 0.5) * (p.pitch * 0.7);
      const m = shift(offset(f, x, -d.height + 0.003), f.forward, z);
      const top = shift(shift(m, f.up, r * (0.57 + rng(17 + 5 * k) * 0.51)), f.right, 0.28 * r);
      const paint = rng(18 + 5 * k) < 0.5 ? "chips" : "shale";
      const A = shift(m, f.right, r),
        B = shift(m, f.forward, -r * 0.77),
        C = shift(m, f.right, -r),
        D = shift(m, f.forward, r * 0.96);
      // +X to -Z winds up in the rail frame (right cross up = forward).
      skin.tri(id + ".aggregate", paint, A, B, top);
      skin.tri(id + ".aggregate", paint, B, C, top);
      skin.tri(id + ".aggregate", paint, C, D, top);
      skin.tri(id + ".aggregate", paint, D, A, top);
    }
  }
}
