import { Jig, centre, type PalaceKit } from "../kit/stock";
import { checkPalaceJoin, stockEnd } from "../kit/join";

/** Sloped rectangular beam. Its four longitudinal edges share the exact slope
 * of the measured flight instead of assuming a standard riser or going. */
function rail(
  k: PalaceKit,
  id: string,
  x: number,
  y: number,
  z: number,
  rise: number,
  run: number,
) {
  const p = (w: number, t: number, h: number) => centre.p(x + w, y + t * rise + h, z + t * run);
  const a = p(-0.092, 0, 0),
    b = p(0.092, 0, 0),
    d = p(0.092, 1, 0),
    e = p(-0.092, 1, 0);
  const A = p(-0.092, 0, 0.14),
    B = p(0.092, 0, 0.14),
    D = p(0.092, 1, 0.14),
    E = p(-0.092, 1, 0.14);
  const quad = (q: typeof a, r: typeof a, s: typeof a, t: typeof a) => {
    k.face(id, "handrail", "edge", q, r, s, t, true);
  };
  quad(a, b, d, e);
  quad(A, E, D, B);
  quad(a, A, B, b);
  quad(d, D, E, e);
  quad(a, e, E, A);
  quad(b, B, D, d);
}
/** Two slab flights leave a lower through-route and share one upper floor.
 * @returns Real run limits, which callers can use to place footfall tests. */
export function appendPalaceStairs(k: PalaceKit) {
  const c = k.c,
    H = c.stairRise,
    top = c.depth / 2 - c.landingDepth,
    z0 = top - c.stairRun;
  const gap = c.portalWidth / 2 + 0.86,
    edge = c.width / 2 - 0.9,
    width = edge - gap;
  if (width < 1.32 || H - 0.36 < c.portalHeight + 0.12 || z0 < -c.depth / 2 + 2.5)
    throw RangeError("Stair clearance exhausted");
  const dh = H / c.steps,
    dz = c.stairRun / c.steps;
  const flights = [];
  k.box(
    centre,
    "landing",
    "landing",
    "base",
    -c.width / 2 + 0.26,
    c.width / 2 - 0.26,
    H - 0.34,
    H,
    top,
    c.depth / 2,
    true,
  );
  k.support("landing", [0, H, top + 0.92], 6000);
  // A short balustrade protects the central well. It deliberately stops at
  // the two inner flight edges; it never crosses either arrival line.
  k.box(
    centre,
    "landing.rail",
    "handrail",
    "edge",
    -gap,
    gap,
    H + c.railHeight - 0.16,
    H + c.railHeight,
    top,
    top + 0.19,
    true,
  );
  if (k.lod !== 2) {
    const count = Math.ceil((2 * gap) / 0.23);
    for (let i = 0; i < count; i++) {
      const x = -gap + ((i + 0.5) * 2 * gap) / count;
      k.turned(
        "landing.baluster." + String(i),
        "baluster",
        "edge",
        [x, H, top + 0.1],
        c.railHeight - 0.16,
        0.062,
        0.045,
        k.lod ? 4 : 8,
      );
    }
  }
  for (const sign of [-1, 1]) {
    const id = sign < 0 ? "flight.left" : "flight.right",
      x = sign * (gap + width / 2),
      f = new Jig([x, 0, z0]);
    flights.push({ x, z0, top, width, dh, dz });
    // Datum at the bottom of the first riser. Away from the last landing,
    // generate only exposed surfaces; a buried stack of boxes would create
    // two collision walls at every riser and trap a controller on the seam.
    const w = width / 2;
    for (let i = 0; i < c.steps; i++) {
      const y = (i + 1) * dh,
        z = i * dz,
        name = id + ".tread." + String(i);
      const t = f.move(0, y, z),
        a = t.p(-w, 0, 0),
        b = t.p(w, 0, 0),
        u = t.p(-w, 0, dz),
        v = t.p(w, 0, dz);
      k.face(name, "step", "base", a, u, v, b, true);
      k.face(
        id + ".riser." + String(i),
        "riser",
        "edge",
        a,
        b,
        t.p(w, -dh, 0),
        t.p(-w, -dh, 0),
        true,
      );
      for (const side of [-1, 1]) {
        const X = side * w;
        k.face(
          id + ".side." + String(side) + "." + String(i),
          "cheek",
          "field",
          t.p(X, -y, 0),
          t.p(X, -y, dz),
          t.p(X, 0, dz),
          t.p(X, 0, 0),
          true,
        );
      }
      k.support(name, t.p(0, 0, dz / 2), 2500);
      if (k.lod === 0) k.box(t, name + ".nose", "band", "gold", -w, w, -0.051, -0.031, -0.014, 0);
    }
    // Two independent stock faces must agree before publishing a landing,
    // even when the upper Levels branch is not attached in this composition.
    const a = stockEnd(k, id + ".exit", f.move(0, H, c.stairRun), width, 0.34, true);
    const b = stockEnd(k, id + ".landing", new Jig([x, H, top], Math.PI), width, 0.34, true);
    checkPalaceJoin(a, b);
    stockEnd(k, id + ".foot", new Jig([x, 0, z0], Math.PI), width, dh, true);
    for (const side of [-1, 1]) {
      const prefix = id + ".rail." + String(side),
        X = x + side * (w - 0.086);
      rail(k, prefix, X, c.railHeight, z0, H, c.stairRun);
      for (let j = 0; j <= c.steps; j++) {
        const at = j / c.steps,
          z = z0 + at * c.stairRun,
          y = Math.min(H, (j + 1) * dh);
        const post = j === 0 || j === c.steps || j === Math.round(c.steps / 2),
          name = prefix + "." + String(j);
        if (post) {
          const high = at * H + c.railHeight + 0.195;
          k.box(
            centre,
            name,
            "post",
            "edge",
            X - 0.134,
            X + 0.134,
            y - 0.22,
            high,
            z - 0.134,
            z + 0.134,
            true,
          );
          if (sign === side && j < c.steps) {
            k.box(
              centre,
              name + ".cap",
              "plinth",
              "base",
              X - 0.225,
              X + 0.225,
              high,
              high + 0.065,
              z - 0.225,
              z + 0.225,
              true,
            );
            k.seat("urn", name + ".urn", name + ".cap", [X, high + 0.065, z], 0, c.finials);
          }
        } else if (k.lod !== 2 && (k.lod === 0 || j % 2 === 0)) {
          const height = c.railHeight - dh + 0.035;
          k.turned(name, "baluster", "edge", [X, y, z + 0.02], height, 0.053, 0.044, k.lod ? 4 : 8);
          if (k.lod === 0)
            k.turned(
              name + ".collar",
              "baluster",
              "field",
              [X, y + height * 0.41, z + 0.02],
              height * 0.17,
              0.075,
              0.059,
              8,
            );
        }
      }
    }
  }
  return flights;
}
