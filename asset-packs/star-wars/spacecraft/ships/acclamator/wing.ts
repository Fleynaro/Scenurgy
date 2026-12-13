import { across, front, mul, tau, up } from "../../shared/sheet-metal";
import { stern, bow, grain, mix, sides, tile, type Frame, type Put, type Chart } from "./drawing";
import type { AcclamatorControls as P } from "./parameters";

/** @param p - Bounded plan. @param f - Shared deck equations. @param put - Assembly sink.
 * Both sides have an actual setback: horizontal armour returns span the gap
 * to a dark vertical wall, not a black line on an otherwise flat triangle. */
export function shoulders(p: P, f: Frame, put: Put) {
  const { rim, skin, half } = f;
  const intervals = [
    [stern, p.shoulder],
    [p.shoulder, bow],
  ] as const;
  const rail = 4;
  // Central end plates close the two trapezoids at the nose and transom.
  put("body", "body", undefined, [0, 0, 0], "rim", (s) => {
    for (const z of [stern, bow])
      for (const side of sides) {
        const w = half(z),
          n = mul(front, z === stern ? -1 : 1);
        for (const face of sides) {
          const h = face * rim;
          s.sheet(
            n,
            [0, h, z],
            [w * side, h, z],
            [w * side, skin(w, z, face), z],
            [0, skin(0, z, face), z],
          );
        }
        const x = side * (w - p.recess);
        s.sheet(n, [0, -rim, z], [x, -rim, z], [x, rim, z], [0, rim, z]);
      }
  });
  for (const side of sides) {
    const id = side < 0 ? "port" : "starboard";
    const out = mul(across, side);
    for (const face of sides) {
      const top = face > 0,
        name = id + (top ? ".deck" : ".belly");
      const at: Chart = (x, z, h) => [side * x, skin(x, z, face) + face * h, z];
      const normal = mul(up, face);
      put(name, top ? "wing" : "skin", "body", at(92, -30, 0), "shell", (s) => {
        for (const [a, b] of intervals) {
          s.sheet(normal, at(0, a, 0), at(half(a), a, 0), at(half(b), b, 0), at(0, b, 0));
        }
      });
      put(name + ".edge", "rail", name, at(half(0) - rail, 0, 0), "rim", (s) => {
        for (const [a, b] of intervals) {
          const x = half(a) * side,
            w = half(b) * side,
            h = rim * face;
          s.sheet(out, [x, h, a], [w, h, b], at(half(b), b, 0), at(half(a), a, 0));
          s.sheet(
            mul(normal, -1),
            [x, h, a],
            [w, h, b],
            [w - side * p.recess, h, b],
            [x - side * p.recess, h, a],
          );
          s.sheet(
            normal,
            at(half(a) - rail, a, 0.18),
            at(half(a), a, 0.18),
            at(half(b), b, 0.18),
            at(half(b) - rail, b, 0.18),
          );
        }
      });
      // Longitudinal breaks follow the leading edge; do not interpolate
      // across the shoulder crease or the sheet would hover off the skin.
      for (const [segment, [a, b]] of intervals.entries()) {
        const chart: Chart = (u, z, h) => at(half(z) * u, z, h);
        const n = segment === 0 ? 4 : 12;
        const root = name + ".s" + String(segment);
        put(
          root,
          "seam",
          name,
          chart(0.6, (a + b) / 2, 0),
          "rim",
          (s) => {
            for (const u of [0.22, 0.56, 0.85, 0.956])
              tile(s, chart, normal, [u - 0.002, u + 0.002], [a, b], 0.21);
            for (let i = 1; i < n; i++) {
              const z = mix(a, b, i / n);
              tile(s, chart, normal, [0.03, 0.974], [z - 0.29, z + 0.29], 0.23);
            }
          },
          1,
        );
        for (let row = 0; row < n; row++) {
          const z = mix(a, b, (row + 0.5) / n),
            dz = (b - a) / n;
          const g = (salt: number) =>
            grain(
              p.detailSeed,
              1000 * segment + row * 53 + salt + (side < 0 ? 3200 : 0) + (top ? 7300 : 0),
            );
          // Replaceable plates retain addresses when a neighbouring one
          // is removed. Half-rows stagger the strong horizontal seams.
          for (let column = 0; column < 6; column++) {
            const tag = root + ".p" + String(row) + "." + String(column);
            if (g(4 * column) * 100 >= p.plateDensity) continue;
            const u = 0.125 + 0.15 * column + 0.014 * g(4 * column + 1);
            const v = z + (g(4 * column + 2) - 0.5) * 0.33 * dz;
            const w = 0.027 + 0.033 * g(4 * column + 3);
            const length = dz * (0.1 + 0.21 * g(4 * column + 25));
            const h = 0.28 + g(4 * column + 24) * 0.53;
            put(
              tag,
              "patch",
              name,
              chart(u, v, h),
              g(4 * column + 26) > 0.49 ? "light" : "plate",
              (s) => {
                tile(s, chart, normal, [u - w, u + w], [v - length, v + length], h, 0);
              },
              column % 2 === row % 2 ? 1 : 0,
            );
            if (g(4 * column + 38) > 0.42)
              put(
                tag + ".tabs",
                "panel",
                tag,
                chart(u, v, h),
                "rim",
                (s) => {
                  for (let j = 0; j < 3; j++) {
                    const start = u - w * 0.66 + 0.32 * w * j;
                    tile(
                      s,
                      chart,
                      normal,
                      [start, start + 0.21 * w],
                      [v - length * 0.7, v - length * 0.34],
                      h + 0.13,
                    );
                  }
                },
                0,
              );
          }
        }
      }
      if (top) insignia(p, f, put, name, at);
    }
    // The trailing edge has a deeper machinery gallery, rising inboard.
    // Keep it on the transom plane so the broadside and stern meet
    // even when a director changes the width or the belt elevation.
    const aftChart: Chart = (x, v, h) => [
      x * side,
      mix(-rim, f.skin(x, stern, 1) - 2, v),
      stern - h,
    ];
    const rear = mul(front, -1);
    const tail = id + ".transom";
    put(tail, "trench", "body", aftChart(130, 0.5, 1), "recess", (s) => {
      tile(s, aftChart, rear, [65, 230 - p.recess], [0, 1], 0.4, 0);
      tile(s, aftChart, rear, [65, 230 - p.recess], [0.98, 1.07], 3.8, 0);
      tile(s, aftChart, rear, [65, 230 - p.recess], [-0.03, 0.035], 3.8, 0);
    });
    for (let j = 0; j < 8; j++) {
      const a = 66 + j * 19.7,
        b = a + 18;
      const panel = tail + ".cell" + String(j);
      put(
        panel,
        "service",
        tail,
        aftChart(a + 9, 0.5, 2),
        "graphite",
        (s) => {
          tile(s, aftChart, rear, [a, b], [0.12, 0.91], 1.62, 0.4);
          tile(s, aftChart, rear, [a, a + 1.2], [0.02, 0.99], 4.7, 0.4);
          tile(s, aftChart, rear, [a + 2, b - 2], [0.31, 0.45], 2.2, 1.3);
        },
        1,
      );
      put(
        panel + ".panel",
        "panel",
        panel,
        aftChart(a + 5, 0.6, 2),
        "nickel",
        (s) => {
          tile(s, aftChart, rear, [a + 1.4, a + 6], [0.53, 0.81], 3.8, 1.4);
          for (let k = 0; k < 3; k++)
            tile(s, aftChart, rear, [a + 7, b - 0.5], [0.55 + k * 0.12, 0.59 + k * 0.12], 1.96);
        },
        0,
      );
      put(
        panel + ".lights",
        "light",
        panel,
        aftChart(a + 9, 0.5, 2),
        j === 4 ? "warm" : "cyan",
        (s) => {
          for (let k = 0; k < 4; k++) {
            if ((j + k * 2) % 5 > 2) continue;
            tile(s, aftChart, rear, [a + 2 + k * 3.85, a + 4.3 + k * 3.85], [0.18, 0.237], 1.9);
            tile(s, aftChart, rear, [a + 2 + k * 3.85, a + 3.6 + k * 3.85], [0.38, 0.42], 2.6);
          }
        },
        1,
      );
    }
    if (p.pipes)
      put(
        tail + ".riser",
        "conduit",
        tail,
        aftChart(93, 0.42, 6),
        "nickel",
        (s) => {
          for (let j = 0; j < 4; j++) {
            const x = 86 + 4.65 * j;
            s.tube(aftChart(x, 0, 4.2), aftChart(x + 5, 1, 2.25), 1.85, 1.33, 7);
          }
        },
        0,
      );
    const wall: Chart = (z, y, h) => [(half(z) - p.recess + h) * side, y, z];
    put(id + ".belt", "trench", "body", wall(0, 0, 0), "recess", (s) => {
      for (const [a, b] of intervals) tile(s, wall, out, [a, b], [-rim, rim], 0);
    });
    for (const [seg, [a, b]] of intervals.entries()) {
      // Round the aft share once and give the exact remainder to the bow.
      // No cassette or rib can bridge a change of tangent at the knuckle.
      const aft = Math.round((p.cassettes * (p.shoulder - stern)) / (bow - stern));
      const n = seg === 0 ? aft : p.cassettes - aft,
        pitch = (b - a) / n;
      // A single recessed wall backs the whole run. Braces are structural
      // stations, NOT cassette edges. Both shoulders use the same station
      // plan; port and starboard equipment still vary independently.
      // Reserve 64 hash addresses per straight run (at most 46 cassettes).
      const station = (index: number) => grain(p.detailSeed, 36000 + 64 * seg + index);
      // Start in one of the first three interior gaps. An abbreviated
      // afterbody can have just two cassettes, hence only one legal gap.
      let cut = 1 + Math.floor(station(0) * Math.min(3, n - 1));
      let previous = 0;
      while (cut < n) {
        const z = a + cut * pitch;
        // The nearest pipe ends 10% of a pitch before the boundary.
        // Keep plenty of clearance, capping each half-section at 0.75 m
        // so a low-density drawing cannot inflate a brace into a wall.
        const halfBrace = Math.min(0.75, 0.035 * pitch);
        const depth = p.recess * 0.85;
        put(
          id + ".belt.s" + String(seg) + "." + String(cut) + ".rib",
          "frame",
          id + ".belt",
          wall(z, 0, depth * 0.5),
          "rim",
          (s) => {
            tile(s, wall, out, [z - halfBrace, z + halfBrace], [-rim, rim], depth, 0);
          },
        );
        // Separate supports by three to six service lengths. Never
        // repeat the last stride, even if two adjacent hashes agree.
        // No LOD-dependent decimation: the same braces survive at far.
        const stride = 3 + Math.floor(station(cut) * 4);
        previous = stride === previous ? (stride === 6 ? 3 : stride + 1) : stride;
        cut += previous;
      }
      for (let i = 0; i < n; i++) {
        const z = a + (i + 0.5) * pitch,
          name = id + ".belt.s" + String(seg) + "." + String(i);
        // Independent hashed channels prevent an endless lit strip, yet a
        // neighbouring row never changes merely because one lamp is removed.
        const channel = (c: number) =>
          grain(p.detailSeed, 22000 + (side < 0 ? 600 : 0) + seg * 300 + i * 6 + c);
        const live = channel(0) * 100 < p.signalDensity;
        const d = live ? 0.26 + channel(1) * 0.4 : 0.1 + channel(1) * 0.2,
          reach = p.recess * d;
        const y = (channel(2) - 0.5) * rim * 0.63;
        const bayWidth = 0.282 + channel(3) * 0.1;
        put(
          name,
          "service",
          id + ".belt",
          wall(z, y, reach),
          "graphite",
          (s) => {
            tile(
              s,
              wall,
              out,
              [z - pitch * bayWidth, z + pitch * bayWidth],
              [y - rim * 0.55, y + rim * 0.55],
              reach,
              0,
            );
          },
          1,
        );
        if (!live && p.pipes && channel(4) > 0.42) {
          put(
            name + ".manifold",
            "conduit",
            name,
            wall(z, y, reach),
            "nickel",
            (s) => {
              for (const r of [-0.28, 0.28]) {
                const centre = z + pitch * r;
                s.tube(wall(centre, y, reach), wall(centre, y, p.recess * 0.92), 1.65, 1.46, 7);
              }
              for (const h of [-1, 1]) {
                const low = wall(z - pitch * 0.28, y + 0.7 * h, p.recess * 0.73);
                const high = wall(z + pitch * 0.28, y + 0.7 * h, p.recess * 0.73);
                s.tube(low, high, 0.51, 0.51, 5);
              }
            },
            0,
          );
        } else if (!live) {
          put(
            name + ".grille",
            "grille",
            name,
            wall(z, y, reach),
            "nickel",
            (s) => {
              for (let row = -2; row <= 2; row++)
                tile(
                  s,
                  wall,
                  out,
                  [z - pitch * 0.28, z + pitch * 0.28],
                  [y + (row - 0.24) * rim * 0.16, y + (row + 0.24) * rim * 0.16],
                  reach + 0.22,
                );
            },
            0,
          );
        } else {
          for (let row = 0; row < p.windowRows; row++) {
            const v = y + (row - (p.windowRows - 1) * 0.5) * rim * 0.34;
            put(
              name + ".row" + String(row),
              "light",
              name,
              wall(z, v, reach),
              channel(5) < 0.13 ? "warm" : "cyan",
              (s) => {
                const windows = s.n(2 + ((i * 3 + row) % 4), 2, 1);
                for (let k = 0; k < windows; k++) {
                  if ((k * 11 + i * 5 + row) % 8 < 3) continue;
                  const from = z - 0.27 * pitch + (0.54 * pitch * k) / windows;
                  tile(
                    s,
                    wall,
                    out,
                    [from, from + ((row === 0 ? 0.43 : 0.28) * pitch) / windows],
                    [v - 0.066 * rim, v + 0.066 * rim],
                    reach + 0.14,
                  );
                }
              },
              row === 0 ? 1 : 0,
            );
          }
        }
        if (p.pipes && i % 3 === 0)
          put(
            name + ".duct",
            "conduit",
            name,
            wall(z, -rim * 0.76, 0),
            "nickel",
            (s) => {
              const end = (sign: number) =>
                wall(z + sign * pitch * 0.4, -rim * 0.8, p.recess * 0.8);
              s.tube(end(-1), end(1), 0.5, 0.5, 6);
            },
            0,
          );
      }
    }
  }
}

/** @param p - Stripe and circle dimensions. @param f - Hull projection.
 * @param put - Stable occurrence sink. @param id - Owning shoulder.
 * @param at - Inclined chart. A bar is a real replaceable panel under the
 * pigment; zero coverage exposes grey stock. The roundels are paint only,
 * so zero roundels has neither a decal nor an invisible construction part. */
function insignia(p: P, f: Frame, put: Put, id: string, at: Chart) {
  const a = p.shoulder - (48 * p.stripeWidth) / 100,
    b = p.shoulder + (46 * p.stripeWidth) / 100;
  const n = p.barCount;
  // Fleet bars run fore/aft. Start with parallel stripes, and shear only
  // those that would otherwise cross the wing edge as the plan narrows.
  // Split the paint and the small service markings at the real knuckle.
  const chart: Chart = (u, z, h) =>
    at(mix(66, f.half(p.shoulder) - 6, u) + (f.half(z) - f.half(p.shoulder)) * u ** 4, z, h);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.31) / n,
      end = (i + 0.99) / n;
    const name = id + ".bar" + String(i);
    const seams = [
      [a, p.shoulder],
      [p.shoulder, b],
    ] as const;
    put(name, "panel", id, chart((u + end) / 2, p.shoulder, 1), "band", (s) => {
      for (const limits of seams) {
        tile(s, chart, up, [u, end], limits, 1, 0);
      }
    });
    // Individual panels have been exchanged; keep painted gaps and
    // graphite inspection tabs at the same addresses on both liveries.
    put(
      name + ".insert",
      "patch",
      name,
      chart(u, p.shoulder, 1),
      "bandPanel",
      (s) => {
        for (const [j, [start, stop]] of seams.entries()) {
          const lower = (i + j) % 2 === 0;
          tile(
            s,
            chart,
            up,
            [mix(u, end, lower ? 0.02 : 0.53), mix(u, end, lower ? 0.39 : 0.96)],
            [mix(start, stop, 0.13), mix(start, stop, 0.68)],
            1.17,
          );
          tile(s, chart, up, [u, end], [mix(start, stop, 0.72), mix(start, stop, 0.88)], 1.2);
        }
      },
      1,
    );
    put(
      name + ".lock",
      "seam",
      name,
      chart(u, p.shoulder, 1),
      "joint",
      (s) => {
        tile(s, chart, up, [u, mix(u, end, 0.045)], [a, p.shoulder], 1.25);
        tile(s, chart, up, [u, mix(u, end, 0.045)], [p.shoulder, b], 1.25);
        tile(s, chart, up, [mix(u, end, 0.56), mix(u, end, 0.64)], [a + 2, a + 9], 1.26);
      },
      0,
    );
  }
  put(
    id + ".closure",
    "rail",
    id,
    chart(0.5, p.shoulder, 1.32),
    "light",
    (s) => {
      for (const z of [a, b]) tile(s, chart, up, [0, 1], [z - 1.25, z + 1.25], 1.31, 0);
    },
    1,
  );
  if (!p.roundels) return;
  const centre = at(97, 48, 1.04),
    R = p.radius;
  const point = (theta: number, r: number) =>
    at(97 + Math.cos(theta) * r, 48 + Math.sin(theta) * r, 1.04);
  for (const outer of [false, true]) {
    put(
      id + (outer ? ".outline" : ".badge"),
      outer ? "roundel" : "disc",
      id,
      centre,
      outer ? "circle" : "disc",
      (s) => {
        const count = s.n(48, 24, 12);
        for (let i = 0; i < count; i++) {
          const a = (i * tau) / count,
            b = ((i + 1) * tau) / count;
          if (outer) s.sheet(up, point(a, R), point(b, R), point(b, R * 0.82), point(a, R * 0.82));
          else s.sheet(up, centre, point(a, R * 0.82), point(b, R * 0.82));
        }
      },
    );
  }
}
