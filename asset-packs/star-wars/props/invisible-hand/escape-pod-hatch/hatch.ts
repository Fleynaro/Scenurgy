import type { Vec3 } from "@scenurgy/contracts";
import { arc, block, medallion, slab } from "../../shared/profiles";
import { cabin, threshold } from "./interior";
import { PodStock, cabinZ } from "./stock";
import type { EscapePodControls } from "./settings";
import { fullLeafTravel } from "./mechanism";

const tau = 2 * Math.PI;
/** A thin annular front and rear plate hide the two sliding pockets. Outer
 * stations follow a rectangular rail envelope, inner stations a circular
 * hole. A solid background plane here would make an apparently open hatch
 * completely impassable. The cassette lives *behind* the wall, not in it. */
function cassette(d: PodStock, r: number) {
  // Fully folded leaf tips reach 1.5(r + 8 mm). A 46 mm rail
  // allowance covers that overrun, 16 mm side rail and 18 mm play.
  const x = 1.5 * r + 0.046,
    y = r + 0.046,
    opening = r + 0.018;
  for (const [name, z] of [
    ["front", -0.19],
    ["back", cabinZ],
  ] as const) {
    const rows = Array.from({ length: 65 }, (_, i): Vec3[] => {
      const a = (i * tau) / 64,
        c = Math.cos(a),
        s = Math.sin(a),
        factor = Math.max(Math.abs(c), Math.abs(s));
      const u = (x * c) / factor,
        v = (y * s) / factor;
      return [
        [opening * c, opening * s, z],
        [u, v, z],
        [u, v, z + 0.01],
        [opening * c, opening * s, z + 0.01],
      ];
    });
    d.add("pocket." + name, "pocket", "shadow", { rows, bend: true });
  }
  for (const sign of [-1, 1]) {
    const side = sign > 0 ? "right" : "left";
    d.add(
      "pocket." + side,
      "rail",
      "shell",
      block(sign * (x - 0.008), 0, -0.24, 0.016, 2 * y, 0.1),
      { solid: true },
    );
    d.add(
      "pocket." + (sign > 0 ? "head" : "foot"),
      "rail",
      "shell",
      block(0, sign * (y - 0.008), -0.24, 2 * x - 0.032, 0.016, 0.1),
      { solid: true },
    );
  }
}

/** Split each half-disc lengthwise. The two bands translate independently
 * in parallel planes: when fully retracted both occupy one half-radius
 * pocket, leaving a clear diameter without swinging into another station.
 * Never scale, hide, or discard a panel. Colliders use the same offset and
 * depth as its optical strip and retain their identities through the stroke. */
function shutters(d: PodStock, p: EscapePodControls) {
  const r = p.diameter / 2,
    round = r + 0.012,
    { floor } = threshold(p.diameter);
  // y(x) = sqrt(R² − x²); the extra 12 mm runs behind the ring.
  const cap = (u: number) => Math.sqrt(round * round - u * u);
  for (const side of [-1, 1])
    for (const outer of [false, true]) {
      const name = (side > 0 ? "right" : "left") + (outer ? ".trailing" : ".leading");
      // Rails separated by 50 mm leave a gap even for 40 mm panels.
      // Both remain behind the 180 mm wall; z=−.30 starts the cabin.
      const z = outer ? -0.265 : -0.215,
        travel = fullLeafTravel(r, outer) * p.openFraction;
      const from = outer ? 0.5 * (r + 0.008) : 0,
        to = outer ? r + 0.008 : 0.5 * (r + 0.008);
      const x = (u: number) => side * (u + travel);
      const start = Math.asin(from / round),
        end = Math.asin(to / round);
      const samples = Array.from(
        { length: 11 },
        (_, k) => Math.sin(start + ((end - start) * k) / 10) * round,
      );
      // Clip against the deck exactly. Insert the break point rather than
      // bridging it with a diagonal sliver at a changing bore diameter.
      const corner = cap(floor);
      if (corner > from && corner < to && !samples.some((u) => Math.abs(u - corner) < 1e-6))
        samples.push(corner);
      samples.sort((a, b) => a - b);
      const top = samples.map((u) => [x(u), cap(u)] as const);
      const bottom = samples.reverse().map((u) => [x(u), Math.max(floor, -cap(u))] as const);
      d.add(
        name,
        "leaf",
        "skin",
        slab([...top, ...bottom], z - p.leafThickness / 2, z + p.leafThickness / 2),
      );
      d.add(
        name + ".joint",
        "seam",
        "shadow",
        block(x((from + to) / 2), 0, z + p.leafThickness / 2 + 0.001, to - from, 0.007, 0.002),
        { last: 1 },
      );
      const slices = 6,
        width = (to - from) / slices;
      for (let i = 0; i < slices; i++) {
        const u = from + i * width,
          height = cap(u),
          low = Math.max(floor, -height);
        d.box(
          name,
          i,
          [x(u + width / 2), (height + low) / 2, z],
          [width, height - low, p.leafThickness],
        );
      }
    }
}

/** Reference arrangement: graphite face, silver double reveal, a pair of
 * yellow locating discs, a striped lower shoe and an overhead clevis. */
function flange(d: PodStock, p: EscapePodControls) {
  const r = p.diameter / 2,
    lip = r + p.lipWidth,
    z = p.collarProjection;
  const band = (r0: number, r1: number, z0: number, z1: number, n = 80) =>
    arc("front", [0, 0], [r1, r1], [0, tau], r0 / r1, z0, z1, n);
  // Fits the D + .15 gallery cut. The reveal never needs a cap across it.
  d.tube("throat", "sleeve", "shadow", r, r + 0.065, -0.18, z - 0.018);
  d.add("flange", "lip", "shell", band(r + 0.05, lip + 0.05, 0, z - 0.035));
  d.add("rim", "lip", "edge", band(r, lip, z - 0.018, z));
  d.add("rim.gasket", "seal", "shadow", band(lip + 0.003, lip + 0.022, z - 0.035, z - 0.014), {
    last: 1,
  });
  d.add("rim.bevel", "seal", "trim", band(r + 0.008, r + 0.019, z, z + 0.003), { last: 0 });
  for (let i = 0; i < p.fastenerPairs; i++) {
    const a = ((i + 1) * Math.PI) / (p.fastenerPairs + 1);
    for (const side of [-1, 1]) {
      const mid = r + p.lipWidth * 0.72;
      const x = side * mid * Math.sin(a),
        y = mid * Math.cos(a);
      d.add(
        "rim.pin" + String(i) + (side > 0 ? "r" : "l"),
        "pin",
        "trim",
        medallion(x, y, 0.009, 0.009, z, z + 0.005),
        { last: 0 },
      );
    }
  }
  // Arc centred straight down (3π/2), not a full halo. Authored width
  // controls the luminous insert independently of the dark reveal.
  const bottom = r + p.markerOffset,
    arcHalf = (p.markerArc * Math.PI) / 360;
  const flag = (mid: number, width: number, lo: number, hi: number, span: number) => {
    const outer = mid + width / 2;
    return arc(
      "front",
      [0, 0],
      [outer, outer],
      [Math.PI * 1.5 - span, Math.PI * 1.5 + span],
      (mid - width / 2) / outer,
      lo,
      hi,
      48,
    );
  };
  d.add(
    "shoe",
    "bracket",
    "shell",
    flag((bottom + lip) / 2, bottom - lip + 0.048, 0.003, 0.049, 1.48),
  );
  d.add(
    "shoe.inset",
    "pad",
    "shadow",
    flag((bottom + lip) / 2, bottom - lip - 0.026, 0.049, 0.061, 1.29),
    { last: 1 },
  );
  d.add(
    "marker.rail",
    "rail",
    "shadow",
    flag(bottom, p.markerWidth + 0.036, 0.003, 0.063, arcHalf + 0.048),
  );
  if (p.showMarker)
    d.add("marker", "band", "marker", flag(bottom, p.markerWidth, 0.063, 0.077, arcHalf));
  // Centre the 63 mm metal bars at an 87 mm pitch: clear 24 mm slots
  // stay visible even when a director requests an even number of bars.
  for (let i = 0; i < p.bracketCount; i++) {
    const dx = (i - (p.bracketCount - 1) / 2) * 0.087;
    d.add(
      "strap" + String(i),
      "bracket",
      i % 2 === 0 ? "trim" : "shell",
      block(dx, -(bottom + r) * 0.5 + 0.023, 0.093, 0.063, p.markerOffset - 0.037, 0.065, 0.24),
    );
  }
  // The gallery overhead arm terminates exactly at radius + 525 mm.
  // Half of 470 mm web plus the 290 mm radial offset meets that plane.
  d.add("clevis", "hinge", "shell", block(0, r + 0.29, 0.085, p.hingeWidth, 0.47, 0.15, 0.16), {
    solid: true,
  });
  d.add(
    "clevis.web",
    "bracket",
    "trim",
    block(0, r + 0.3, 0.16, p.hingeWidth * 0.56, 0.38, 0.024, 0.13),
    { last: 1 },
  );
  for (const side of [-1, 1]) {
    const name = side > 0 ? "top" : "bottom",
      y = side * (r + 0.031);
    d.add(name + ".keeper", "hinge", "shadow", medallion(0, y, 0.131, 0.117, z, 0.134));
    // The upper shoe does reduce the vertical opening. Give the physical
    // throat the same limiting sill-to-head height instead of advertising
    // the full diameter as a clear standing-height doorway.
    d.box(name + ".keeper", 0, [0, y, (z + 0.167) / 2], [0.262, 0.234, 0.167 - z]);
    d.add(name + ".cap", "pin", "marker", medallion(0, y, 0.109, 0.099, 0.134, 0.144));
    d.add(
      name + ".seat",
      "pad",
      "shell",
      medallion(0, y + side * 0.016, 0.095, 0.078, 0.144, 0.155),
      { last: 1 },
    );
    d.add(
      name + ".status",
      "indicator",
      side > 0 ? "indicator" : "standby",
      block(0, y + side * 0.017, 0.161, 0.083, 0.015, 0.012),
    );
  }
  const h = Math.SQRT1_2;
  d.socket("crown", "clevis", [0, r + 0.525, 0.085], [-h, 0, 0, h], "crownMount", false);
}

/** Explicit poses: the caller can reseal with a changed openFraction.
 * No hidden timer or render-only transform can leave an old collider behind. */
export function hatch(p: EscapePodControls) {
  const d = new PodStock("escape-pod-hatch");
  const { floor, width } = threshold(p.diameter);
  cassette(d, p.diameter / 2);
  shutters(d, p);
  flange(d, p);
  d.add(
    "sill",
    "step",
    "trim",
    block(0, floor - 0.045, (cabinZ + 0.2) / 2, width, 0.09, 0.2 - cabinZ),
    { solid: true },
  );
  d.add("sill.nose", "seam", "edge", block(0, floor - 0.019, 0.196, width * 0.95, 0.038, 0.008), {
    last: 1,
  });
  d.socket("rear", "pocket.back", [0, 0, cabinZ], [0, 1, 0, 0], "capsuleMount", !p.withCapsule);
  if (p.withCapsule) cabin(d, p, cabinZ);
  return d;
}
