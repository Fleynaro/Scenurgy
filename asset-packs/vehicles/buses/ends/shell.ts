import type { Bus, Paint, Pen, V } from "../mesh";
import type { End } from "./profile";
import { detail, mix, strip } from "./profile";

/** @param b - Unit-local inventory. @param a - Exposed end.
 * @param index - Deck ordinal. @param low - Aperture sill elevation.
 * @param high - Header elevation. @returns Nothing. Partition one opening.
 * The rounded glass, elastomer and frame use identical edge functions and
 * chord counts. No opaque panel sits behind a transparent surface. */
function opening(b: Bus, a: End, index: number, low: number, high: number) {
  const { p } = b,
    id = a.id + ".screen" + String(index),
    { panes, outer, post, steps } = a;
  const stock = p.screenTrim,
    centre = (low + high) / 2;
  if (!panes.length) {
    b.add(id, "EndPanel", a.at(0, centre), ["body"], (m) => {
      strip(m, "body", a, -1, 1, steps(m), low, high);
    });
    return;
  }
  b.add(id, "WindshieldFrame", a.at(-outer, centre), [stock], (m) => {
    for (const s of [-1, 1]) strip(m, stock, a, s * outer, s, 1, low, high);
  });
  for (const [i, { l, r, start, stop }] of panes.entries()) {
    const key = id + ".pane" + String(i),
      x = (l + r) / 2,
      u = l - post;
    if (i)
      b.add(id + ".post" + String(i), "RoofPillar", a.at(u, centre), [stock], (m) => {
        strip(m, stock, a, u - post, u + post, 1, low, high);
      });
    // Ease the last 90 mm of each edge up by 58 mm, leaving at least a
    // 20 mm horizontal seal across the straight part of the aperture.
    const cut = (v: number) =>
      0.02 + 0.058 * Math.max(0, 1 - (Math.min(v - start, stop - v) * a.core) / 0.09) ** 3;
    const bottom = (v: number) => low + cut(v),
      top = (v: number) => high - cut(v);

    b.add(key, a.front ? "Windshield" : "RearWindow", a.at(x, centre), ["glass"], (m) => {
      strip(m, "glass", a, start, stop, steps(m), bottom, top);
    });
    b.add(key + ".seal", "WindowSeal", a.at(x, low + 0.012), ["rubber"], (m) => {
      strip(m, "rubber", a, l, start, 1, low, high);
      strip(m, "rubber", a, stop, r, 1, low, high);
      strip(m, "rubber", a, start, stop, steps(m), low, bottom);
      strip(m, "rubber", a, start, stop, steps(m), top, high);
    });
  }
}

/** @param m - Geometry output. @param a - Profile. @param paint - Finish.
 * @param y - Elevation. @param inset - Roof contraction in metres.
 * @param side - +1 for a walkable top, -1 for a soffit.
 * @returns Nothing. A fan centred on the transverse seam spans the convex
 * contour, avoiding a collapsed strip at the two side tangencies. */
function plate(m: Pen, a: End, paint: Paint, y: number, inset: number, side: number) {
  a.spans(m, (u, v) => {
    m.face(paint, [0, side, 0], [0, y, a.seam], a.at(u, y, -inset), a.at(v, y, -inset));
  });
}

/** @param b - Unit inventory. @param a - End profile.
 * @returns Nothing. The last 90 mm of roof exactly reproduce the side
 * extrusion's quarter-circle, with 6/3/1 chords and coincident seam points.
 * The inset at the very front is limited to 55 mm, preserving the shortest
 * corner ellipse under maximum rake and bow. */
function roof(b: Bus, a: End) {
  const key = a.id + ".roof";
  b.add(key, "RoofPanel", a.at(0, a.roof), ["roof", "ceiling"], (m) => {
    const k = detail(m, 6, 3, 1);
    const edge = (u: number, j: number): V => {
      const q = (Math.PI * j) / (2 * k),
        roll = 1 - Math.cos(q);
      const [x, , z] = a.at(u, a.roof, -0.055 * roll);
      // Contract the lateral radius by the remaining 35 mm at the seam.
      return [
        x - Math.sign(u) * 0.035 * roll * Math.sin((Math.max(0, Math.abs(u) - 1) * Math.PI) / 2),
        a.roof + 0.09 * Math.sin(q),
        z,
      ];
    };
    a.spans(m, (u, v) => {
      for (let j = 0; j < k; j++)
        m.face("roof", [0, 1, a.e], edge(u, j), edge(v, j), edge(v, j + 1), edge(u, j + 1));
      m.face("roof", [0, 1, 0], [0, b.d.height, a.seam], edge(u, k), edge(v, k));
    });
    plate(m, a, "ceiling", a.roof - 0.01, 0, -1);
  });
}

/** @param b - Section owner. @param a - End chart. @returns Nothing.
 * Place both curved returns, solid stock between decks and the floor
 * extensions. A dedicated end proxy covers fixed glass and opaque stock.
 * The exact contour and transparent regions remain in the optical mesh. */
export function shell(b: Bus, a: End) {
  const { d, p } = b;
  const y = (d.clearance + a.roof) / 2;
  b.add(a.id, a.front ? "FrontEnd" : "RearEnd", a.at(0, y), [], () => {}, -1);
  b.proxy(
    a.id,
    [0, y, a.seam + a.e * a.depth * 0.62],
    [d.width - 0.1, a.roof - d.clearance, 0.76 * a.depth],
  );
  const bottom = d.clearance,
    skirt: Paint = p.skirtFinish === "paint" ? "body" : p.skirtFinish;
  const belt = Math.min(a.sill - 0.04, mix(bottom, a.deck.sill, 0.07 + 0.0033 * p.skirtHeight));
  const trim = a.panes.length ? p.screenTrim : "body";
  for (const side of [-1, 1]) {
    const id = a.id + (side < 0 ? ".left" : ".right");
    b.add(id, "RoofPillar", a.at(side * 1.5, y), [skirt, "body", trim], (m) => {
      const n = detail(m, 10, 5, 2);
      strip(m, skirt, a, side, 2 * side, n, bottom, belt);
      strip(m, "body", a, side, 2 * side, n, belt, a.sill);
      strip(m, trim, a, side, 2 * side, n, a.sill, a.header);
      strip(m, "body", a, side, 2 * side, n, a.header, a.roof);
    });
  }
  let start = bottom;
  for (const deck of d.decks) {
    const low = deck.index ? deck.sill : a.sill,
      high = deck.index ? deck.lintel : a.header,
      base = start;
    const id = a.id + ".panel" + String(deck.index);
    b.add(
      id,
      "EndPanel",
      a.at(0, (low + base) / 2),
      deck.index ? ["body"] : ["body", skirt],
      (m) => {
        a.spans(
          m,
          (u, v) => {
            if (!deck.index) strip(m, skirt, a, u, v, 1, base, belt);
            strip(m, "body", a, u, v, 1, deck.index ? base : belt, low);
          },
          false,
        );
      },
    );
    opening(b, a, deck.index, low, high);
    const at: V = [0, deck.floor, a.seam + (a.e * a.depth) / 2];
    b.add(a.id + ".floor" + String(deck.index), "EndFloor", at, ["floor", "ceiling"], (m) => {
      plate(m, a, "floor", deck.floor, 0, 1);
      plate(m, a, "ceiling", deck.index ? deck.floor - 0.11 : bottom, 0, -1);
    });
    start = high;
  }
  b.add(a.id + ".header", "EndPanel", a.at(0, (start + a.roof) / 2), ["body"], (m) => {
    a.spans(
      m,
      (u, v) => {
        strip(m, "body", a, u, v, 1, start, a.roof);
      },
      false,
    );
  });
  roof(b, a);
}
