import type { V, Paint } from "../mesh";
import type { Bed } from "./frame";
import { flank, samples, sides } from "./frame";

/** A free rectangle on one deck. All dimensions are in moving bed metres.
 * The same subdivision also handles individual storeys of a transporter. */
export interface Hold {
  /** Parent assembly. */ readonly key: string;
  /** Bottom plane. */ readonly y: number;
  /** Start along positive Z. */ readonly start: number;
  /** Usable length. */ readonly length: number;
  /** Clear width after stakes and hopper flare. */ readonly width: number;
  /** Free height, measured normal to the floor. */ readonly height: number;
}

/** @param b - Carrier. @param hold - Reserved volume on the platform.
 * Emit only the selected load. The three stacking algorithms share a
 * clearance envelope. Ratchets sit on the actual packed height. */
export function load(b: Bed, hold: Hold) {
  const { key, y, start, length } = hold,
    { p, d } = b;
  if (d.cargo === "empty") return;
  const z = start + length / 2,
    w = (hold.width * p.cargoWidth) / 100,
    h = (hold.height * p.cargoFill) / 100;
  b.group(key, "Cargo", [0, y, z]);
  const rows = p.cargoRows,
    l = length / rows,
    levels = p.cargoLayers;
  let top = h,
    span = w;
  switch (d.cargo) {
    case "bulk":
    case "rubble":
      mound(b, key, y, z, w, h, length);
      return;
    case "logs":
    case "pipes": {
      // Hexagonal packing puts each upper centre above the midpoint of two
      // neighbours. Its vertical pitch is sqrt((2r)^2-r^2), including when
      // the limiting dimension is height instead of clear bed width.
      const count = p.logCount,
        n = Math.min(count, levels);
      const r = Math.min(w / (2 * count), h / (2 + Math.sqrt(3) * (n - 1)));
      span = 2 * r * count;
      top = (2 + Math.sqrt(3) * (n - 1)) * r;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < count - j; i++) {
          const u = (2 * i + 1 - count + j) * r,
            v = y + r * (1 + j * Math.sqrt(3));
          // End staggering is keyed by the billet, independent of draw order.
          const inset =
            (d.cargo === "logs" ? (0.05 * ((b.t.seed + 7 * i + 3 * j) % 11)) / 10 : 0) * length;
          const a = start + inset,
            c = start + length - inset,
            pipe = d.cargo === "pipes",
            id = key + ".row" + String(j) + "item" + String(i);
          const paint = pipe ? "steel" : "bark";
          b.add(id, pipe ? "Pipe" : "Log", [u, v, z], [paint, pipe ? "gunmetal" : "wood"], (m) => {
            const segments = samples(m, 16);
            // Adjacent patches share the same knots. The pipe has a real
            // open bore. A cut log has one planar end, partitioned into
            // annuli, with no hidden caps or overlapping concentric disks.
            /** @param q - Longitudinal station. @param j - Angular knot.
             * @param f - Radius relative to the bark. @returns End-face vertex. */
            const vtx = (q: number, j: number, f: number): V => {
              const angle = (2 * Math.PI * j) / segments;
              return b.point([u + f * r * Math.cos(angle), v + f * r * Math.sin(angle), q]);
            };
            for (let j = 0; j < segments; j++) {
              const t = (2 * Math.PI * (j + 0.5)) / segments;
              const nx = Math.cos(t),
                ny = Math.sin(t);
              m.face(
                paint,
                b.axis([nx, ny, 0]),
                vtx(a, j, 1),
                vtx(a, j + 1, 1),
                vtx(c, j + 1, 1),
                vtx(c, j, 1),
              );
              if (pipe)
                m.face(
                  "gunmetal",
                  b.axis([-nx, -ny, 0]),
                  vtx(a, j, 0.87),
                  vtx(a, j + 1, 0.87),
                  vtx(c, j + 1, 0.87),
                  vtx(c, j, 0.87),
                );
              for (const e of sides) {
                const q = e < 0 ? a : c,
                  out = b.axis([0, 0, e]);
                /** @param ink - Actual exposed stock. @param outer - Outer fraction.
                 * @param inner - Inner fraction. Consecutive radial spans meet exactly. */
                const annulus = (ink: Paint, outer: number, inner: number) => {
                  m.face(
                    ink,
                    out,
                    vtx(q, j, outer),
                    vtx(q, j + 1, outer),
                    vtx(q, j + 1, inner),
                    vtx(q, j, inner),
                  );
                };
                annulus(paint, 1, 0.87);
                if (pipe) continue;
                const grain = m.level === 0 && p.barkEnds;
                if (grain) {
                  annulus("wood", 0.87, 0.59);
                  annulus("bark", 0.59, 0.53);
                }
                const inside = grain ? 0.53 : 0.87;
                m.face("wood", out, b.point([u, v, q]), vtx(q, j, inside), vtx(q, j + 1, inside));
              }
            }
          });
        }
      break;
    }
    case "cars":
      for (let i = 0; i < rows; i++)
        car(b, key + ".car" + String(i), y, start + l * (i + 0.5), w, h, l * 0.94);
      return;
    case "coils": {
      const r = Math.min(h / 2, l * 0.46, w * 0.55);
      for (let i = 0; i < rows; i++) {
        const q = start + l * (i + 0.5),
          id = key + ".coil" + String(i);
        b.rod(id, "Coil", "steel", [-w / 2, y + r, q], [w / 2, y + r, q], r, 2, 36);
        for (const e of sides) {
          b.rod(
            id + "." + flank(e),
            "Trim",
            "void",
            [(e * w) / 2, y + r, q],
            [e * (w / 2 + 0.006), y + r, q],
            r * 0.37,
          );
          b.rod(
            id + ".band" + flank(e),
            "Strap",
            "gunmetal",
            [e * w * 0.28, y + r, q],
            [e * w * 0.32, y + r, q],
            r + 0.006,
            1,
            22,
          );
          b.box(
            id + ".chock" + flank(e),
            "Support",
            "wood",
            [0, y + r * 0.11, q + e * r * 0.69],
            [w, r * 0.22, r * 0.2],
          );
        }
      }
      return;
    }
    default: {
      const lumber = d.cargo === "lumber",
        drum = d.cargo === "drums",
        crate = d.cargo === "crates",
        carton = d.cargo === "cartons";
      const across = lumber ? 5 : 2,
        pitch = w / across,
        a = pitch * 0.97,
        r = Math.min(a, l * 0.96) / 2;
      const step = lumber
        ? Math.min(a, h / levels)
        : drum
          ? Math.min(h / levels, 3 * r)
          : h / levels;
      top = step * levels;
      for (let k = 0; k < (lumber ? 1 : rows); k++)
        for (let j = 0; j < levels; j++)
          for (let i = 0; i < across; i++) {
            const id = key + ".bay" + String(k) + "tier" + String(j) + "item" + String(i),
              x = (i + 0.5 - across / 2) * pitch,
              v = y + j * step,
              q = lumber ? z : start + l * (k + 0.5),
              len = lumber ? length : l * 0.97;
            if (drum) {
              b.rod(id, "Drum", "cargo", [x, v, q], [x, v + step, q], r, 2, 20);
              for (const sign of sides) {
                const at = v + (0.5 + sign * 0.26) * step;
                b.rod(
                  id + ".hoop" + flank(sign),
                  "Hoop",
                  "steel",
                  [x, at - step * 0.02, q],
                  [x, at + step * 0.02, q],
                  r * 1.018,
                  1,
                );
              }
            } else {
              const kind = lumber ? "Timber" : carton ? "Carton" : crate ? "Crate" : "Block";
              b.box(
                id,
                kind,
                carton ? "kraft" : crate || lumber ? "wood" : "rubble",
                [x, v + step / 2, q],
                [a, step, len],
              );
              if (carton) {
                b.box(
                  id + ".tape",
                  "Strap",
                  "strap",
                  [x, v + step / 2, q],
                  [a * 0.11, step + 0.003, len + 0.004],
                  1,
                );
                b.box(
                  id + ".label",
                  "Label",
                  "white",
                  [x, v + step * 0.55, q - len / 2],
                  [a * 0.26, step * 0.28, 0.006],
                  0,
                );
              } else if (crate) {
                // Cross braces face outwards so a second crate cannot bury them.
                const u = x + ((i ? 1 : -1) * a) / 2,
                  rim = Math.min(0.07, step / 6, len / 8);
                for (const sign of sides)
                  b.box(
                    id + ".rail" + flank(sign),
                    "Rail",
                    "bark",
                    [u, v + step / 2, q + sign * (len / 2 - rim)],
                    [0.018, step, rim],
                    1,
                  );
                b.beam(
                  id + ".diagonal",
                  "Brace",
                  "bark",
                  [u, v + rim / 2, q - len / 2 + rim],
                  [u, v + step - rim / 2, q + len / 2 - rim],
                  0.016,
                  rim,
                  0,
                );
              }
            }
          }
    }
  }
  // A pitched top strap follows the sloping shoulders of stacked round goods.
  const taper =
    d.cargo === "logs" || d.cargo === "pipes"
      ? (Math.min(levels, p.logCount) - 0.5) / (2 * p.logCount)
      : 0.01;
  for (let i = 0; i < p.cargoStraps; i++) {
    const q = start + ((i + 1) * length) / (p.cargoStraps + 1),
      id = key + ".strap" + String(i),
      run = span * (0.5 - taper);
    b.add(
      id,
      "Strap",
      [0, y + top, q],
      ["strap"],
      (m) => {
        b.block(m, "strap", [0, y + top + 0.005, q], [2 * run, 0.012, 0.055]);
        for (const e of sides)
          m.beam(
            "strap",
            b.point([e * run, y + top + 0.005, q]),
            b.point([e * (span / 2 + 0.02), y, q]),
            0.012,
            0.055,
          );
      },
      1,
    );
    b.box(
      id + ".lock",
      "Buckle",
      "gunmetal",
      [span / 2 + 0.018, y + 0.09 * top, q],
      [0.035, 0.075, 0.08],
      0,
    );
  }
}

/** @param b - Deck. @param key - Cargo owner. @param y - Floor.
 * @param z - Centre. @param w - Base width. @param h - Peak elevation.
 * @param l - Base length. Build a closed, sampled heap on an elliptical
 * footprint. Every height sample has the same boundary and central apex,
 * avoiding cracks or topological changes when the camera moves. */
function mound(b: Bed, key: string, y: number, z: number, w: number, h: number, l: number) {
  const paint = b.d.cargo === "bulk" ? "bulk" : "rubble";
  b.add(key + ".heap", "Aggregate", [0, y + h / 2, z], [paint], (m) => {
    const n = samples(m, 36),
      rings = m.level === 0 ? 8 : m.level === 1 ? 4 : 2;
    /** @param i - Angular index. @param j - Radial layer. @returns Heap point.
     * A periodic integral wave count joins the seam; the squared sine window
     * keeps the centre single-valued and the boundary precisely on the bed. */
    function v(i: number, j: number): V {
      const a = (2 * Math.PI * i) / n,
        r = j / rings;
      const grain = Math.sin(a * 7 + (b.t.seed % 23) + r * 8) * Math.cos(3 * a - 19 * r);
      const u = (1 - r ** 3) * (1 + r * grain * b.p.bulkRoughness * 0.0016);
      return b.point([(w * r * Math.cos(a)) / 2, y + h * u, z + (l * r * Math.sin(a)) / 2]);
    }
    for (let i = 0; i < n; i++) {
      m.face(paint, b.axis([0, 1, 0]), v(0, 0), v(i, 1), v(i + 1, 1));
      for (let j = 1; j < rings; j++) {
        const a = v(i, j),
          c = v(i + 1, j + 1);
        m.face(paint, b.axis([0, 1, 0]), a, v(i + 1, j), c);
        m.face(paint, b.axis([0, 1, 0]), a, c, v(i, j + 1));
      }
      m.face(paint, b.axis([0, -1, 0]), b.point([0, y, z]), v(i, rings), v(i + 1, rings));
    }
  });
}

/** A cargo-scale car is a stationary representation. Its wheel markers have
 * distinct types so chassis supports cannot accidentally count them.
 * @param b - Carrier. @param key - Occurrence. @param y - Tyre contact.
 * @param z - Centre. @param width - Allowed track. @param height - Clear roof.
 * @param length - Free bay length, after bumper gap. */
function car(
  b: Bed,
  key: string,
  y: number,
  z: number,
  width: number,
  height: number,
  length: number,
) {
  // Fit proportionally inside the bay. The limiting dimension may change as
  // a second storey is enabled, without stretching wheels into ellipses.
  const l = Math.min(length, 2.55 * width, 3.1 * height),
    w = l * 0.39,
    r = l * 0.074;
  const paint: Paint = key.endsWith("1") ? "white" : "cargo";
  b.add(key, "Car", [0, y, z], [paint, "black"], (m) => {
    b.block(m, paint, [0, y + l * 0.139, z], [w, l * 0.164, l * 0.93]);
    b.block(m, "black", [0, y + l * 0.083, z], [w * 0.97, l * 0.058, l]);
  });
  // Sloped glazing between an inset roof and a wide sill.
  b.add(key + ".glass", "Window", [0, y + 0.265 * l, z], ["glass"], (m) => {
    /** @param i - Side. @param j - End. @param roof - Select upper corner.
     * @returns Shared pane corner in unit space. */
    const v = (i: number, j: number, roof: boolean) =>
      b.point([
        i * w * (roof ? 0.37 : 0.47),
        y + l * (roof ? 0.307 : 0.218),
        z + l * (j * (roof ? 0.154 : 0.315) - 0.04),
      ]);
    for (const e of sides) {
      m.face("glass", [e, 0, 0], v(e, 1, true), v(e, 1, false), v(e, -1, false), v(e, -1, true));
      m.face(
        "glass",
        b.axis([0, 0, e]),
        v(1, e, true),
        v(1, e, false),
        v(-1, e, false),
        v(-1, e, true),
      );
    }
  });
  b.box(
    key + ".roof",
    "Panel",
    paint,
    [0, y + 0.31 * l, z - 0.04 * l],
    [w * 0.75, l * 0.019, l * 0.32],
  );
  for (const i of sides)
    for (const j of sides) {
      const q = z + j * l * 0.31,
        id = key + "." + flank(i) + (j > 0 ? "Front" : "Rear");
      b.rod(id, "Wheel", "tyre", [i * w * 0.35, y + r, q], [i * w * 0.52, y + r, q], r, 2, 16);
      b.rod(
        id + ".hub",
        "Trim",
        "rim",
        [i * w * 0.52, y + r, q],
        [i * w * 0.53, y + r, q],
        r * 0.61,
        1,
      );
      b.box(
        id + ".lamp",
        "Light",
        j > 0 ? "white" : "red",
        [i * w * 0.33, y + l * 0.154, z + j * 0.466 * l],
        [w * 0.26, 0.051 * l, 0.019 * l],
        1,
      );
    }
}
