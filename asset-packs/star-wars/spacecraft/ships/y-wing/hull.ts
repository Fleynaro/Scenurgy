import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mid, mul, up } from "../../shared/sheet-metal";
import { astromechBay } from "../../shared/astromech-well";
import { block, mix, pipe, sides, type Frame, type Put } from "./frame";
import type { YWingControls } from "./parameters";

/** @param p - Independent command pod proportions and paint.
 * @param f - Shared assembly frame. @param put - Owner-aware cut list.
 * The command shell has two open cheek lofts. The centre is only bridged
 * ahead of the windscreen and below the pilot's floor: no hidden solid
 * through the cabin. Bent squadron stripes are trimmed to their host panels. */
export function commandPod(p: YWingControls, f: Frame, put: Put) {
  const { at } = f,
    beam = p.noseWidth / 2,
    nose = (beam * p.brow) / 100,
    trim = p.stripe / 100;
  const roof = (z: number) => 0.46 - 0.251 * Math.max(0, (z - 5.64) / 1.31);
  // Side stations: Z and half-width in nominal metres, then the outboard
  // boundary of the swept stripe as a fraction of available shoulder. It
  // turns through a shallow elbow and merges with the forward chevron.
  const rows = [
    [3.02, beam * 0.664, 0],
    [3.27, beam * 0.83, 0.09],
    [3.56, beam * 0.99, 0.31],
    [3.79, beam, 0.68],
    [4.04, beam, 0.96],
    [4.47, beam, 0.95],
    [4.84, beam * 0.986, 0.6],
    [5.24, beam * 0.949, 0.23],
    [5.64, beam * 0.898, 0.15],
    [6.12, beam * 0.84, 0.087],
    [6.54, (beam * 0.84 + nose) / 2, 0.044],
    [6.95, nose, 0.025],
  ] as const;
  const centre = at(0, -0.388, 4.335);
  put("pod", "shell", "keel", centre, "ivory", (m) => {
    m.box(centre, [1.28, 0.187, 2.63]);
  });
  block(put, "pod.back", "frame", "pod", "graphite", at(0, 0.047, 3.03), [1.29, 0.828, 0.08]);
  block(put, "pod.floor", "bath", "pod", "dark", at(0, -0.28, 4.35), [1.278, 0.036, 2.58]);
  // Sloped forward cap, with a physical centreline from the windscreen to
  // the nose. The cap closes the hull, not the pilot's sightline.
  const nw = at(0, -0.065, 6.29);
  put("pod.nose", "nose", "pod", nw, "ivory", (m) => {
    for (const d of sides) {
      const x = d * 0.64;
      m.sheet(
        mul(across, d),
        at(x, -0.476, 5.64),
        at(x, -0.275, 6.95),
        at(x, roof(6.95), 6.95),
        at(x, 0.46, 5.64),
      );
    }
    for (const [z, lo, d] of [
      [5.64, -0.476, -1],
      [6.95, -0.275, 1],
    ] as const)
      m.sheet(
        mul(front, d),
        at(-0.64, lo, z),
        at(0.64, lo, z),
        at(0.64, roof(z), z),
        at(-0.64, roof(z), z),
      );
    m.sheet(
      mul(up, -1),
      at(-0.64, -0.476, 5.64),
      at(0.64, -0.476, 5.64),
      at(0.64, -0.275, 6.95),
      at(-0.64, -0.275, 6.95),
    );
  });
  put(
    "pod.brow",
    "stripe",
    "pod.nose",
    at(0, 0.34, 6.3),
    p.markings && p.stripe > 0 ? "accent" : "ivory",
    (m) => {
      m.sheet(
        up,
        at(-0.64, 0.46, 5.64),
        at(0.64, 0.46, 5.64),
        at(0.64, roof(6.95), 6.95),
        at(-0.64, roof(6.95), 6.95),
      );
    },
  );
  block(
    put,
    "pod.belt",
    "band",
    "pod.nose",
    "graphite",
    at(0, -0.021, 6.951),
    [1.284, 0.133, 0.012],
  );
  for (const d of sides) {
    const id = d < 0 ? "port.cheek" : "starboard.cheek";
    // Eight points around each section, travelling from the inboard top
    // around the bevel and belt down to the inboard bottom.
    function section([z, w, t]: readonly [number, number, number]) {
      const y = roof(z),
        bevel = w * 0.847,
        drop = y * 0.073;
      const a = at(d * 0.64, y, z),
        b = at(d * bevel, y - drop, z),
        c = at(d * w, y * 0.54, z);
      const stripe = Math.min(0.985, Math.max(0.012, t * trim));
      const inner = Math.max(0.006, stripe - 0.304 * trim);
      const top = (u: number) => mix(a, b, u);
      return {
        a,
        b,
        c,
        inner: top(inner),
        outer: top(stripe),
        belt: at(d * w, 0.041, z),
        sill: at(d * w, -0.087, z),
        bottom: at(d * w, -0.6 * y, z),
        low: at(d * bevel, -y - 0.055, z),
        base: at(d * 0.64, -y - 0.055, z),
      };
    }
    const bands = rows.map(section);
    const each = (fn: (a: ReturnType<typeof section>, b: ReturnType<typeof section>) => void) => {
      for (let i = 1; i < bands.length; i++) {
        const a = bands[i - 1],
          b = bands[i];
        if (a && b) fn(a, b);
      }
    };
    const origin = at(d * 0.603 * beam, 0.018, 4.89),
      out = mul(across, d);
    const painted = p.markings && trim > 0;
    put(id, "cheek", "pod", origin, "ivory", (m) => {
      each((a, b) => {
        if (painted) {
          m.sheet(up, a.a, a.inner, b.inner, b.a);
          m.sheet(up, a.outer, a.b, b.b, b.outer);
        } else m.sheet(up, a.a, a.b, b.b, b.a);
        m.sheet(up, a.b, a.c, b.c, b.b);
        m.sheet(out, a.c, a.belt, b.belt, b.c);
        m.sheet(out, a.sill, a.bottom, b.bottom, b.sill);
        m.sheet(out, a.bottom, a.low, b.low, b.bottom);
        m.sheet(mul(up, -1), a.low, a.base, b.base, b.low);
        m.sheet(mul(out, -1), a.base, a.a, b.a, b.base);
      });
      for (const i of [0, bands.length - 1]) {
        const a = bands[i];
        if (!a) continue;
        const n = mul(front, i === 0 ? -1 : 1);
        m.sheet(n, a.a, a.b, a.low, a.base);
        m.sheet(n, a.b, a.c, a.bottom, a.low);
      }
    });
    put(id + ".belt", "band", id, origin, "graphite", (m) => {
      each((a, b) => {
        m.sheet(out, a.belt, a.sill, b.sill, b.belt);
      });
    });
    if (painted)
      put(id + ".mark", "stripe", id, at(d * 0.93, 0.438, 4.78), "accent", (m) => {
        each((a, b) => {
          m.sheet(up, a.inner, a.outer, b.outer, b.inner);
        });
      });
    // Real millimetre stand-off seam returns across the bevel. One shared
    // finish instead of a new texture asset for every modified nose width.
    for (const i of [1, 3, 5, 7, 8, 9, 10]) {
      const a = bands[i];
      if (!a) continue;
      put(
        id + ".seam" + String(i),
        "seam",
        id,
        mid(a.a, a.b),
        "graphite",
        (m) => {
          for (const [u, v, n] of [
            [a.a, a.b, up],
            [a.b, a.c, up],
            [a.c, a.belt, out],
          ] as const) {
            const corner = (x: Vec3, t: number) => add(add(x, mul(n, 0.003)), mul(front, t));
            m.sheet(n, corner(u, -0.006), corner(v, -0.006), corner(v, 0.006), corner(u, 0.006));
          }
        },
        1,
      );
    }
    for (const i of [2, 6, 9]) {
      const a = bands[i];
      if (!a) continue;
      const pos = mix(a.a, a.b, 0.65);
      block(put, id + ".clip" + String(i), "fixture", id, "shell", pos, [0.145, 0.027, 0.054], 0);
    }
    if (p.noseTips) {
      const x = d * 0.433,
        base = id + ".tip";
      pipe(put, base, "fixture", "pod.nose", "steel", at(x, -0.018, 6.94), at(x, -0.018, 8), 0.056);
      for (const [i, z, r] of [
        [0, 6.97, 0.089],
        [1, 7.76, 0.066],
      ] as const)
        pipe(
          put,
          base + ".trim" + String(i),
          "band",
          base,
          "graphite",
          at(x, -0.018, z),
          at(x, -0.018, z + 0.21),
          r,
          1,
        );
    }
  }
}

/** @param p - Service layout and beam. @param f - Drawing frame.
 * @param put - Shared list. The narrow neck is fabricated around a
 * dimensioned through-well. None of its service lines cross the swept
 * clearance above the two optical feet or the resident's head. */
export function machinery(p: YWingControls, f: Frame, put: Put) {
  const { at, beam, lip, floor } = f,
    { halfLength: l, halfWidth: w } = astromechBay;
  const z = lip[2],
    y = lip[1] - f.h;
  const root = at(0, -0.348, -0.04);
  put("keel", "keel", undefined, root, "graphite", (m) => {
    m.box(root, [beam * 1.57, 0.32, 6.15]);
  });
  // A central trunk with an exposed upper equipment tray, a narrower neck
  // and a pair of rails outside the droid aperture.
  block(put, "spar", "spine", "keel", "cast", at(0, 0.021, (-3.09 + z - l) / 2), [
    beam * 1.66,
    1.089,
    3.09 + z - l,
  ]);
  block(put, "throat", "spine", "keel", "cast", at(0, 0.005, (3.02 + z + l) / 2), [
    1.36,
    1.015,
    3.02 - z - l,
  ]);
  block(put, "well", "socket", "keel", "dark", add(floor, [0, -0.036, 0]), [2 * w, 0.072, 2 * l]);
  for (const d of sides) {
    const id = d < 0 ? "port" : "starboard";
    const key = id + ".ledge";
    const wall = 0.677 - w;
    block(put, key, "ledge", "well", "shell", at(d * (w + wall / 2), 0.2325, z), [
      wall,
      0.825,
      2 * l,
    ]);
    block(put, key + ".seal", "gasket", key, "graphite", at(d * (w + 0.023), y + 0.011, z), [
      0.045,
      0.022,
      2 * l,
    ]);
    block(
      put,
      key + ".rim",
      "ledge",
      "well",
      "shell",
      at(0, y - 0.072, z + d * (l + 0.059)),
      [1.35, 0.144, 0.118],
    );
    for (let i = 0; i < 5; i++)
      block(
        put,
        key + ".slat" + String(i),
        "vent",
        key,
        "cast",
        at(d * 0.568, y + 0.018, z + 0.096 * (i - 2)),
        [0.129, 0.036, 0.046],
        1,
      );
    // Two removable shutters bridge the wide foot aperture to a close
    // circular neck clearance. The lower shoulders are wider than the neck:
    // hold the collar ABOVE the lip so it never cuts through the side arms.
    if (p.retainer) {
      const hub = at(0, y + 0.096, z);
      put(key + ".collar", "ledge", key, at(d * 0.375, y + 0.096, z), "cast", (m) => {
        // Split at rectangle corners rather than stretching a radial sample
        // across one. The actual tangent (not just the polygon's radius)
        // must clear every head at every LOD, including yawed lens covers.
        const theta = Math.atan2(l, w),
          segments = m.n(6, 4, 3);
        const point = (angle: number, height: number, radius?: number): Vec3 => {
          const c = d * Math.cos(angle),
            s = Math.sin(angle),
            r = radius ?? Math.min(w / Math.abs(c), l / Math.abs(s));
          return at(c * r, y + height, z + s * r);
        };
        for (const [start, end] of [
          [-Math.PI / 2, -theta],
          [-theta, theta],
          [theta, Math.PI / 2],
        ] as const) {
          for (let i = 0; i < segments; i++) {
            const a = start + ((end - start) * i) / segments,
              b = start + ((end - start) * (i + 1)) / segments;
            const ia = point(a, 0.096, 0.277),
              ib = point(b, 0.096, 0.277);
            m.sheet(up, ia, ib, point(b, 0.096), point(a, 0.096));
            m.sheet(
              [-d * Math.cos(a), 0, -Math.sin(a)],
              ia,
              ib,
              point(b, 0.074, 0.277),
              point(a, 0.074, 0.277),
            );
            m.sheet(
              mul(up, -1),
              point(a, 0.074, 0.277),
              point(b, 0.074, 0.277),
              point(b, 0.074),
              point(a, 0.074),
            );
          }
        }
        m.box(at(d * (w + 0.024), y + 0.059, z), [0.05, 0.074, 2 * l]);
        m.box(at((d * w) / 2, y + 0.048, z + d * (l + 0.028)), [w, 0.096, 0.056]);
        m.box(at((d * w) / 2, y + 0.048, z - d * (l + 0.028)), [w, 0.096, 0.056]);
      });
      put(
        key + ".bezel",
        "gasket",
        key + ".collar",
        hub,
        "graphite",
        (m) => {
          m.ring(
            add(hub, [0, 0.002, 0]),
            front,
            across,
            0.299,
            0.277,
            m.n(22, 14, 9),
            d < 0 ? Math.PI : 0,
            Math.PI,
          );
        },
        1,
      );
      for (const sign of sides)
        pipe(
          put,
          key + ".bolt" + String(sign + 1),
          "fixture",
          key + ".collar",
          "steel",
          at(d * 0.359, y + 0.094, z + sign * 0.212),
          at(d * 0.359, y + 0.108, z + sign * 0.212),
          0.029,
          1,
        );
    }
    // The service fins flank the well. Only the terminal flanges at z=.77
    // and the port receiver are structural; fine conduits drop at distance.
    const bx = d * 0.741;
    block(
      put,
      id + ".backing",
      "panel",
      "keel",
      "graphite",
      at(d * 0.681, 0.006, 1.97),
      [0.09, 0.78, 2.095],
    );
    for (let i = 0; i < p.conduitCount; i++) {
      const a = i / (p.conduitCount - 1),
        r = 0.031 + (i % 3 === 0 ? 0.013 : 0);
      pipe(
        put,
        id + ".line" + String(i),
        "conduit",
        id + ".backing",
        i % 4 === 0 ? "copper" : "shell",
        at(bx, -0.37 + 0.756 * a, 0.78),
        at(bx, -0.37 + 0.756 * a, 3.04),
        r,
        1,
      );
    }
    for (const i of [0, 1, 2])
      block(
        put,
        id + ".flange" + String(i),
        "rib",
        id + ".backing",
        "cast",
        at(d * 0.79, -0.02, 1.3 + i * 0.732),
        [0.065, 0.865, 0.116],
        1,
      );
    for (const sign of sides) {
      const side = sign < 0 ? "lower" : "upper";
      pipe(
        put,
        id + "." + side,
        "conduit",
        "spar",
        "steel",
        at(d * beam, sign * 0.367, -2.96),
        at(d * beam, sign * 0.367, 0.74),
        0.061,
        1,
      );
      pipe(
        put,
        id + "." + side + ".bend",
        "conduit",
        "spar",
        "steel",
        at(d * beam, sign * 0.367, -2.96),
        at(d * 0.717, sign * 0.367, -3.264),
        0.061,
        1,
      );
    }
    for (const i of [0, 1]) {
      const side = i === 0 ? "fore" : "aft";
      const start = at(d * 0.594, 0.578, 0.767),
        end = at(d * 0.725, 0.737, 0.424);
      const a = i === 0 ? start : end,
        b = i === 0 ? end : at(d * 0.725, 0.737, -0.68);
      pipe(
        put,
        id + "." + side + ".lead",
        "conduit",
        "spar",
        d > 0 ? "copper" : "steel",
        a,
        b,
        0.032,
        1,
      );
    }
  }
  // The midship block, engine beams and exposed machinery have individual
  // optical identities. Large pieces remain even after seam trim disappears.
  block(put, "cross", "brace", "spar", "shell", at(0, 0.015, 0.85), [
    2 * beam + 0.184,
    1.301,
    0.435,
  ]);
  block(put, "shoulder", "shoulder", "spar", "shell", at(0, 0.014, -1.837), [
    2 * beam + 0.07,
    1.279,
    2.1,
  ]);
  block(put, "stern", "module", "spar", "graphite", at(0, 0.015, -3.057), [1.64, 1.082, 0.583]);
  for (const d of sides) {
    const id = d < 0 ? "port" : "starboard";
    pipe(
      put,
      id + ".rotor",
      "tank",
      "stern",
      "cast",
      at(d * 0.447, 0.04, -3.32),
      at(d * 0.447, 0.04, -3.409),
      0.269,
    );
    pipe(
      put,
      id + ".flange",
      "band",
      id + ".rotor",
      "steel",
      at(d * 0.447, 0.04, -3.4),
      at(d * 0.447, 0.04, -3.432),
      0.148,
      1,
    );
    pipe(
      put,
      id + ".ridge",
      "conduit",
      "shoulder",
      "graphite",
      at(d * 0.413, 0.674, -2.75),
      at(d * 0.413, 0.674, -1.053),
      0.083,
    );
    for (let i = 0; i < p.hatches; i++) {
      const dz = 1.836 / p.hatches;
      block(
        put,
        id + ".service" + String(i),
        "skin",
        "shoulder",
        i % 2 === 0 ? "cast" : "steel",
        at(d * 0.681, 0.673, -2.784 + dz * (i + 0.5)),
        [0.228, 0.051, dz * 0.896],
        1,
      );
    }
    for (const n of [0, 1, 2, 3])
      block(
        put,
        id + ".side" + String(n),
        "rib",
        "cross",
        "cast",
        at(d * (beam + 0.097), 0.007, 0.68 + 0.112 * n),
        [0.035, 1.11, 0.04],
        1,
      );
  }
  pipe(put, "tank", "tank", "shoulder", "steel", at(0, 0.708, -2.93), at(0, 0.708, -1.95), 0.238);
  pipe(put, "hub", "module", "shoulder", "cast", at(0, 0.649, -1.37), at(0, 0.82, -1.37), 0.314);
  pipe(put, "hub.cap", "skin", "hub", "shell", at(0, 0.81, -1.37), at(0, 0.867, -1.37), 0.216, 1);
  for (let i = 0; i < 4; i++) {
    const x = 0.293 * (i - 1.5);
    pipe(
      put,
      "cell" + String(i),
      "tank",
      "spar",
      i === 1 ? "copper" : "shell",
      at(x, 0.553, -0.66),
      at(x, 0.553, 0.694),
      0.116,
    );
    for (const j of [0, 1, 2])
      pipe(
        put,
        "cell" + String(i) + ".rib" + String(j),
        "rib",
        "cell" + String(i),
        "steel",
        at(x, 0.553, -0.53 + 0.383 * j),
        at(x, 0.553, -0.48 + 0.383 * j),
        0.126,
        0,
      );
  }
  for (let i = 0; i < 7; i++)
    block(
      put,
      "slat" + String(i),
      "vent",
      "spar",
      "shell",
      at(0, 0.581, 1.099 + i * 0.058),
      [0.858, 0.052, 0.031],
      1,
    );
}

/** @param f - Common shoe locations in art metres. @param put - Parts.
 * The three flat soles lie on the same Y=0 plane for every admitted stance. */
export function landingGear(f: Frame, put: Put) {
  for (const { id, top } of f.feet) {
    const foot: Vec3 = [top[0], 0.106, top[2]];
    pipe(put, id + ".post", "leg", "keel", "steel", foot, top, 0.081);
    pipe(put, id + ".sleeve", "band", id + ".post", "shell", mix(foot, top, 0.41), top, 0.134, 1);
    block(
      put,
      id + ".shoe",
      "shoe",
      id + ".post",
      "graphite",
      [top[0], 0.053, top[2]],
      [0.44, 0.106, 0.596],
    );
  }
}
