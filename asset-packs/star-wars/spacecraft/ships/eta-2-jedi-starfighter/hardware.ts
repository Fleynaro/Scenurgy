import type { Vec3 } from "@scenurgy/contracts";
import type { Eta2Controls } from "./parameters";
import type { Put } from "./surfaces";
import { across, add, front, mid, mul, sub, tau, up } from "./surfaces";
import { berth } from "./refit/berth";
import { altitude, halfDepth } from "./wings";

/** @param p - Span and chosen socket flank. @returns Seating plane on the shoulder.
 * A blank cap is an optional mechanical cover, not a character or autonomous droid. */
export const socketPoint = (p: Eta2Controls): Vec3 => [
  ((p.portSocket ? -1 : 1) * 1.105 * p.span) / 100,
  altitude(p, -0.365) + halfDepth(p) + 0.078,
  -0.365,
];
/** @param p - Admitted shape and equipment. @param put - Occurrence sink. */
export function socket(p: Eta2Controls, put: Put) {
  const a = socketPoint(p),
    b = add(a, [0, 0.025, 0]),
    back = mul(front, -1);
  put("socket", "socket", p.portSocket ? "port" : "starboard", a, "metal", (s) => {
    s.tube(sub(a, [0, 0.098, 0]), a, 0.308, 0.291, s.n(32, 16, 10), false);
    s.ring(a, across, back, 0.291, 0.239, s.n(32, 16, 10));
  });
  put("socket.seal", "seal", "socket", a, "shadow", (s) => {
    s.tube(sub(a, [0, 0.062, 0]), sub(a, [0, 0.007, 0]), 0.25, 0.249, s.n(24, 16, 8));
  });
  if (!p.cover) return;
  // Concentric latitude rings converge to a fan at the pole. No collapsed
  // triangles, and the metal lip keeps a real silhouette at the coarsest LOD.
  const pt = (u: number, v: number, r = 0.23): Vec3 =>
    add(b, [r * Math.cos(u) * Math.cos(v), r * Math.sin(v), r * Math.sin(u) * Math.cos(v)]);
  put("socket.cover", "cover", "socket", b, "body", (s) => {
    const m = s.n(28, 16, 8),
      n = s.n(9, 5, 3),
      normal = (v: Vec3) => sub(v, b);
    s.tube(sub(b, [0, 0.032, 0]), b, 0.232, 0.23, m, false);
    for (let i = 0; i < m; i++) {
      const u = (tau * i) / m,
        v = (tau * (i + 1)) / m;
      for (let j = 0; j < n; j++) {
        const start = (tau * j) / (4 * n),
          end = (tau * (j + 1)) / (4 * n);
        const l = pt(u, start),
          q = pt(v, start);
        if (j === n - 1) s.sheet(up, l, q, add(b, [0, 0.23, 0]), undefined, normal);
        else s.sheet(normal(l), l, q, pt(v, end), pt(u, end), normal);
      }
    }
  });
  put("socket.belt", "insert", "socket.cover", b, "inset", (s) => {
    s.tube(b, add(b, [0, 0.04, 0]), 0.235, 0.234, s.n(32, 16, 10), false);
  });
  for (let i = 0; i < 9; i++)
    put(
      "socket.tile" + String(i),
      "insert",
      "socket.cover",
      pt((i * tau) / 9, 0.6),
      "inset",
      (s) => {
        for (const v of [0.264, 1.033])
          for (let j = 0; j < 4; j++) {
            const u = (i * tau) / 9 + 0.064 + j * 0.135;
            const l = pt(u, v, 0.237);
            s.sheet(
              sub(l, b),
              l,
              pt(u + 0.135, v, 0.237),
              pt(u + 0.135, v + 0.32, 0.237),
              pt(u, v + 0.32, 0.237),
            );
          }
      },
      1,
    );
}
/** @param p - Stance and wing controls. @returns Common source for drawn
 * feet, individual contact proxies and the hangar's four named anchors. */
export function supports(p: Eta2Controls) {
  const result: { name: string; foot: Vec3; head: Vec3 }[] = [];
  for (const k of [-1, 1])
    for (const nose of [false, true]) {
      const z = nose ? 1.51 : -1.29,
        x = ((nose ? 0.43 : 0.53) * p.stance) / 100;
      result.push({
        name: (k === 1 ? "starboard" : "port") + (nose ? ".fore" : ".aft"),
        foot: [k * x, 0, z],
        head: [k * (nose ? 0.485 : 0.464), altitude(p, z) - halfDepth(p) + 0.032, z],
      });
    }
  return result;
}
/** @param p - Installed equipment. @param put - Assembly occurrence sink.
 * @param refit - Fit a real recessed bay instead of the archived trim cap. */
export function hardware(p: Eta2Controls, put: Put, refit = false) {
  if (refit) berth(p, put);
  else socket(p, put);
  if (p.gear)
    for (const { name, foot, head } of supports(p)) {
      const a = add(foot, [0, 0.053, 0]),
        pivot = mid(a, head);
      put(
        name,
        "gear",
        name.endsWith(".fore") ? name.slice(0, -5) + ".tine" : "capsule",
        pivot,
        "metal",
        (s) => {
          s.tube(a, head, 0.041, 0.051);
        },
      );
      put(name + ".shoe", "pad", name, add(foot, [0, 0.036, 0]), "shadow", (s) => {
        s.box(add(foot, [0, 0.036, 0]), [0.172, 0.072, 0.295]);
      });
      put(
        name + ".sleeve",
        "mounting",
        name,
        head,
        "joint",
        (s) => {
          s.tube(pivot, head, 0.067, 0.086);
        },
        1,
      );
    }
  for (const k of [-1, 1]) {
    const name = k === 1 ? "right.pod" : "left.pod";
    const a: Vec3 = [k * 0.426, 0.66, -2.735];
    const v = (z: number): Vec3 => add(a, [0, 0, z]);
    put(name, "hub", "capsule", v(0.428), "metal", (s) => {
      const n = s.n(refit ? 24 : 32, 18, 9);
      s.tube(v(0.174), v(0.677), 0.169, 0.242, n);
      s.tube(a, v(0.174), 0.166, 0.169, n, false);
      s.ring(a, across, mul(up, -1), 0.166, 0.128, n);
    });
    put(name + ".well", "throat", name, v(0.052), "shadow", (s) => {
      const n = s.n(refit ? 22 : 28, 16, 8);
      for (let i = 0; i < n; i++) {
        const pt = (j: number, z: number): Vec3 =>
          add(v(z), [0.128 * Math.cos((tau * j) / n), 0.128 * Math.sin((tau * j) / n), 0]);
        s.sheet(sub(a, pt(i, 0)), pt(i, 0), pt(i + 1, 0), pt(i + 1, 0.125), pt(i, 0.125));
      }
    });
    put(name + ".glow", "light", name, v(0.123), p.exhaust > 0 ? "lamp" : "joint", (s) => {
      s.ring(v(0.123), across, mul(up, -1), 0.129, 0, s.n(24, 14, 8));
    });
    for (let j = 0; j < 4; j++) {
      const z = 0.021 + j * 0.084;
      put(
        name + ".ring" + String(j),
        "rim",
        name,
        v(z),
        "joint",
        (s) => {
          s.tube(
            v(z),
            v(z + 0.018),
            0.178 + j * 0.01,
            0.178 + j * 0.01,
            s.n(refit ? 18 : 24, 14, 8),
            false,
          );
        },
        1,
      );
    }
  }
}
