import type { Truck, V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import {
  type Plan,
  sides,
  sweptWingEndStation,
  sweptWingCloseoutOffset,
  sweptWingCloseoutDepth,
} from "./plan";
import { press, turns } from "./press";

/** The short rolled nose blends into the broad, raised cowl. */
function station(a: Plan, u: number) {
  const { mask, cap, cowl, head } = a;
  return {
    z: -0.236 + (cowl + 0.236) * u,
    w: mask + (cap - mask) * u - 0.18 * mask * (1 - u) ** 9,
    h: head + a.hoodRise * (1 - (1 - u) ** 5),
  };
}
/** One hinged bonnet with a finite skin thickness, above fixed side panels. */
export function slopingBonnet(t: Truck, a: Plan) {
  const { p, head, cowl, cap, hoodRise } = a;
  const front = station(a, 0);
  t.add("cab.hood", "Bonnet", [0, head + hoodRise, cowl], ["cab", "white"], (m) => {
    const U = m.level === 2 ? 5 : m.level === 1 ? 10 : turns(m) / 2;
    const Q = m.level === 2 ? 6 : m.level === 1 ? 10 : turns(m);
    const point = (u: number, v: number, skin = true): V => {
      const { w, h, z } = station(a, u);
      return [w * v, h - 0.132 * Math.abs(v) ** 8 - v * v * 0.046 - (skin ? 0 : 0.018), z];
    };
    for (let j = 0; j < Q; j++) {
      const v = (2 * j) / Q - 1,
        w = (2 * (j + 1)) / Q - 1;
      for (let i = 0; i < U; i++) {
        const u = (i / U) ** 1.38,
          s = ((i + 1) / U) ** 1.38;
        for (const skin of [true, false]) {
          const k = skin ? 1 : -1;
          m.face(
            "cab",
            [k * (v + w) * 0.3, k, k * 0.18],
            point(u, v, skin),
            point(u, w, skin),
            point(s, w, skin),
            point(s, v, skin),
          );
        }
      }
      for (const u of [0, 1])
        m.face(
          "cab",
          [0, 0, u ? -1 : 1],
          point(u, v),
          point(u, w),
          point(u, w, false),
          point(u, v, false),
        );
    }
    for (const { s } of sides) {
      for (let i = 0; i < U; i++) {
        const v = (i / U) ** 1.38,
          w = ((i + 1) / U) ** 1.38;
        m.face("cab", [s, 0, 0], point(v, s), point(w, s), point(w, s, false), point(v, s, false));
        if (p.stripe) {
          const [x, y, z] = point(v, s * 0.44),
            [X, Y, Z] = point(w, s * 0.44);
          m.beam("white", [x, y + 0.003, z], [X, Y + 0.003, Z], 0.11, 0.003);
        }
      }
    }
  });
  for (const { s, name } of sides) {
    const id = "cab." + name + ".bonnetSide";
    const section = (u: number, inner: boolean): [V, V] => {
      const { w, h, z } = station(a, u),
        X = s * (w - (inner ? 0.025 : 0));
      return [
        [X, h - 0.188, z],
        [X, a.deck + 0.075 - 0.054 * u, z],
      ];
    };
    t.add(id, "CabPanel", [s * cap, a.deck + 0.27, cowl + 0.71], ["cab", "void"], (m) => {
      const n = m.level === 2 ? 5 : 12;
      for (let i = 0; i < n; i++) {
        const u = (i / n) ** 1.38,
          v = ((i + 1) / n) ** 1.38;
        for (const inner of [false, true]) {
          const [A, B] = section(u, inner),
            [C, D] = section(v, inner);
          m.face("cab", [inner ? -s : s, 0, 0], A, B, D, C);
        }
        const [A] = section(u, false),
          [B] = section(v, false),
          [C] = section(v, true),
          [D] = section(u, true);
        m.face("cab", [0, 1, 0], A, B, C, D);
      }
      for (let i = 0; i < p.vents; i++) {
        const u = 0.33 + (0.55 * (i + 0.5)) / p.vents;
        const { w, z, h } = station(a, u);
        const size = Math.min(0.028, ((front.z - cowl) * 0.35) / p.vents);
        m.box("void", [s * (w + 0.004), h - 0.247, z], [0.012, 0.092, size]);
      }
    });
    const { w, h, z } = station(a, 0.18);
    t.box(
      id + ".catch",
      "BonnetLatch",
      "gunmetal",
      [s * (w + 0.012), h - 0.187, z],
      [0.038, 0.078, 0.031],
      1,
    );
    if (p.lampMount === "wing")
      t.box(
        id + ".runner",
        "DirectionIndicator",
        "amber",
        [s * (cap + 0.014), a.deck + 0.335, -a.front - 0.195],
        [0.021, 0.069, 0.071],
        1,
      );
  }
}

/** Open front wheelhouse. Keep the tyre envelope clear at full suspension stroke. */
export function sweptWing(t: Truck, a: Plan, s: number, name: string) {
  const { p, front, deck, mask, cap } = a;
  const outer = p.width / 2,
    span = p.radius + 0.084;
  const sections = [
    [sweptWingEndStation, 0.277, -0.123],
    [0.77, 0.277, -0.087],
    [0.51, 0.278, 0.17],
    [0.37, 0.279, 0.215],
    [-0.45, 0.279, 0.215],
    [-0.59, 0.265, 0.115],
    [-0.81, 0.102, -0.105],
    [-1.12, -0.48, -0.49],
  ] as const;
  const zAt = (q: number) => -front + span * q;
  const inner = (z: number) =>
    Math.min(cap - 0.02, mask + (cap - mask) * Math.max(0, -z - 0.44) - 0.048);
  t.add("cab." + name + ".wing", "Fender", [s * outer, deck, -front], ["cab", "gear"], (m) => {
    const ring = (q: number, h: number, l: number): V[] => {
      const z = zAt(q),
        y = deck + h;
      const wheel = p.radius + p.stroke + 0.018;
      const cut = p.radius + Math.sqrt(Math.max(0, wheel ** 2 - (span * q) ** 2));
      const low = Math.min(y - 0.061, Math.max(deck + l, Math.abs(span * q) < wheel ? cut : 0));
      const X = outer - (q < -0.55 ? 0.072 * (-q - 0.55) : 0);
      return [
        [s * inner(z), y + 0.014, z],
        [s * (X - 0.049), y, z],
        [s * (X - 0.012), y - 0.011, z],
        [s * X, y - 0.03, z],
        [s * X, low, z],
        [s * (X - 0.031), low, z],
        [s * (X - 0.031), y - 0.049, z],
        [s * inner(z), y - 0.049, z],
      ];
    };
    for (let i = 1; i < sections.length; i++) {
      const A = sections[i - 1],
        B = sections[i];
      if (A === undefined || B === undefined) throw Error("Missing fender station");
      let prev = ring(A[0], A[1], A[2]);
      const N = m.level === 0 ? (m.geometryQuality === "ultra" ? 5 : 3) : 2;
      for (let j = 1; j <= N; j++) {
        const v = j / N;
        const cur = ring(
          A[0] + (B[0] - A[0]) * v,
          A[1] + (B[1] - A[1]) * v,
          A[2] + (B[2] - A[2]) * v,
        );
        for (let k = 0; k < 7; k++) {
          const n: V =
            k < 3
              ? [s * k * 0.4, 1 - k * 0.36, 0]
              : k === 3
                ? [s, 0, 0]
                : k === 5
                  ? [-s, 0, 0]
                  : [0, -1, 0];
          const a = prev[k],
            b = prev[k + 1],
            c = cur[k + 1],
            d = cur[k];
          if (a === undefined || b === undefined || c === undefined || d === undefined)
            throw Error("Missing fender edge");
          m.face(k > 4 ? "gear" : "cab", n, a, b, c, d);
        }
        prev = cur;
      }
    }
    const w = outer - (mask - 0.106);
    press(
      m,
      "cab",
      [s * (outer - 0.5 * w), deck + 0.088, zAt(sweptWingEndStation) + sweptWingCloseoutOffset],
      [w, 0.364, sweptWingCloseoutDepth],
      0.062,
      2,
      0.033,
    );
  });
}
