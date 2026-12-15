import { add, front, mid, mul, sub, tau } from "../../shared/sheet-metal";
import { fin, hoop, oval, type Sample, type Sector, type Put } from "./drawing";
import type { TriControls as P } from "./parameters";

/** @param p - Director controls. @param f - Sector. @returns Aft centreline
 * shared by visible nacelles, contact proxies and live decorative rotors. */
export function engineAxis(p: P, f: Sector) {
  const offset = 0.727 * p.pitch;
  return (z: number) => f.at(0, offset, z);
}
/** @param p - Edited proportions. @param put - Delayed surface recorder.
 * @param f - One of three equally spaced housings. @param n - Bounded
 * sampling rule. The apertures inhabit real shadowed wells; the long outer
 * shroud has an oblique rear rim, not a flat ring of painted orange. */
export function engine(p: P, put: Put, f: Sector, n: Sample) {
  const { id, at, tangent: u, radial: v } = f,
    root = id + ".drive",
    c = engineAxis(p, f),
    r = 0.427 * p.bore,
    axis = 0.727 * p.pitch;
  put(root, "drive", id, c(-220), "armour", (s) =>
    { s.tube(c(-282), c(-161), r, r * 0.83, n(s, 24, 16, 10)); },
  );
  put(root + ".cap", "drive", root, c(-163), "trim", (s) =>
    { oval(
      s,
      c(-163),
      mul(u, r * 0.82),
      mul(v, r * 0.82),
      mul(front, 40),
      n(s, 18, 12, 8),
      n(s, 8, 5, 4),
    ); },
  );
  put(root + ".foot", "trunk", root, mid(c(-196), [0, 0, -196]), "iron", (s) =>
    { s.tube([0, 0, -185], c(-202), 21, 28, n(s, 12, 8, 6)); },
  );
  for (const [i, z] of [-262, -210, -174].entries()) {
    const law = r * (1 - (0.17 * (282 + z)) / 121);
    put(
      root + ".joint" + String(i),
      "collar",
      root,
      c(z),
      i === 2 ? "joint" : "rim",
      (s) => { s.tube(c(z - 3), c(z + 3), law + 2, law + 1.6, n(s, 24, 16, 10)); },
      1,
    );
  }
  put(root + ".base", "drive", root, c(-285), "iron", (s) =>
    { s.tube(c(-301), c(-270), r, r * 0.94, n(s, 24, 16, 12, 4)); },
  );
  put(root + ".hood", "hood", root, c(-323), "trim", (s) => {
    const count = n(s, 28, 16, 12, 4);
    const ray = (i: number) =>
      add(mul(u, Math.sin((tau * i) / count)), mul(v, Math.cos((tau * i) / count)));
    const rim = (i: number, outer: boolean) => {
      const h = -370 + 0.175 * p.scallop * (1 + Math.cos((tau * i) / count));
      return add(c(h), mul(ray(i), r * (outer ? 1.035 : 0.956)));
    };
    const seat = (i: number, outer: boolean) =>
      add(c(-270), mul(ray(i), r * (outer ? 1.018 : 0.934)));
    for (let i = 0; i < count; i++) {
      for (const outer of [true, false]) {
        const a = seat(i, outer),
          b = rim(i, outer),
          sign = outer ? 1 : -1;
        s.sheet(mul(ray(i), sign), a, b, rim(i + 1, outer), seat(i + 1, outer), (p) =>
          mul(ray(p === a || p === b ? i : i + 1), sign),
        );
      }
      s.sheet(mul(front, -1), rim(i, true), rim(i, false), rim(i + 1, false), rim(i + 1, true));
      s.sheet(front, seat(i, true), seat(i, false), seat(i + 1, false), seat(i + 1, true));
    }
  });
  if (p.fins) {
    // This narrow dorsal blade runs from the armoured shoulder into the
    // nacelle. Pulling its base inboard prevents a floating trim fin on
    // smaller diameters; all radial dimensions follow this engine's axis.
    put(root + ".fin", "spine", root, c(-268), "trim", (s) =>
      { fin(
        s,
        [
          at(0, axis + r * 0.68, -192),
          at(0, axis + r + 81, -209),
          at(0, axis + r + 10, -317),
          at(0, axis + r * 0.73, -314),
        ],
        mul(u, 6),
      ); },
    );
  }
  const lens = p.throat * 0.00316 * r;
  put(root + ".cone", "collar", root, c(-303), "copper", (s) =>
    { s.tube(c(-311), c(-297), lens + 4, r * 0.56, n(s, 24, 16, 10)); },
  );
  put(root + ".eye", "lamp", root, c(-311.5), "glow", (s) =>
    { s.tube(c(-312), c(-310), lens, lens, n(s, 28, 16, 12, 4)); },
  );
  put(root + ".ring", "lamp", root, c(-302), "ring", (s) =>
    { s.ring(c(-302), v, u, r * 0.87, r * 0.6, n(s, 28, 16, 12, 4)); },
  );
  put(
    root + ".rim",
    "collar",
    root,
    c(-301),
    "joint",
    (s) => { hoop(s, c(-301), u, v, r * 0.95, r * 0.069, 4, n(s, 28, 16, 12, 4)); },
    1,
  );
  for (let i = 0; i < p.fans; i++) {
    const a = (i * tau) / p.fans;
    const ray = (theta: number) => add(mul(u, Math.sin(theta)), mul(v, Math.cos(theta)));
    const v0 = ray(a),
      v1 = ray(a + 0.11);
    const foot = add(c(-303), mul(v0, r * 0.51)),
      edge = add(c(-303), mul(v1, r * 0.922)),
      q = mul(ray(a + tau / 4), r * 0.039);
    put(
      root + ".vane" + String(i),
      "fan",
      root,
      mid(foot, edge),
      "iron",
      (s) => { fin(s, [sub(foot, q), add(foot, q), add(edge, q), sub(edge, q)], mul(front, 1.45)); },
      1,
    );
  }
}
/** @param put - Recorder. @param n - Segmentation. The taper between the
 * three housings is a separate solid from the empty exhaust bells. */
export function spine(put: Put, n: Sample) {
  put("trunk", "trunk", "axis", [0, 0, -240], "iron", (s) =>
    { s.tube([0, 0, -333], [0, 0, -135], 13, 24, n(s, 16, 10, 8)); },
  );
  put("trunk.cap", "boss", "trunk", [0, 0, -343], "trim", (s) =>
    { s.tube([0, 0, -360], [0, 0, -323], 4, 14, n(s, 16, 10, 8)); },
  );
}
