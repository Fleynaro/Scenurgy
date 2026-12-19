import { Plane, along, up, type Foundry, type Loop, type UV } from "../metal";
import { need, type Coating } from "../identity";
/** @param h - Aperture height. @param r - Half-span. @param clip - Equal
 * 45° chamfer extent. @returns Clockwise correspondence clockwise in UV.
 * The lower centre is exactly the finished deck elevation. */
function rim(h: number, r: number, clip: number): Loop {
  return [
    [-r + clip, 0],
    [r - clip, 0],
    [r, clip],
    [r, h - clip],
    [r - clip, h],
    [-r + clip, h],
    [-r, h - clip],
    [-r, clip],
  ];
}
/** @param g - Facing plane. @param id - Long face identity. @param edge -
 * Section correspondences. @param inward - Inset relative to the mouth.
 * @param coat - Rim paint. @param depth - Offset from the hull. A thin
 * annulus is used for the light instead of an opaque quad over the gate. */
function bead(g: Plane, id: string, edge: Loop, inward: number, coat: Coating, depth: number) {
  const inner = edge.map(
    ([x, y]): UV => [
      x - Math.sign(x) * inward,
      y + (y < g.f.p.flight.height * 0.5 ? 1 : -1) * inward,
    ],
  );
  for (let j = 0; j < 8; j++) {
    const n = (j + 1) % 8;
    g.shape(
      id,
      "seal",
      coat,
      [need(edge[j]), need(edge[n]), need(inner[n]), need(inner[j])],
      depth,
    );
  }
}
/** @param g - Facing plate. @param k - Stable gate ID.
 * True opaque closure uses a full clipped hull, with no field triangles
 * underneath it. Articulated-looking braces are static architecture. */
function shutter(g: Plane, k: string) {
  const {
    lod,
    p: {
      flight: { width, height: h, cut },
      c,
    },
  } = g.f;
  const rimLoop = rim(h, width / 2, cut);
  g.shape(k, "shutter", "cut", rimLoop, 0.082, 0, true);
  const dx = (width - 2 * cut) / c.leaves;
  for (let i = 0; i < c.leaves; i++) {
    const x = (i + 0.5 - c.leaves / 2) * dx,
      id = k + ".section." + String(i);
    g.plate(id, "leaf", "rail", x, h / 2, dx * 0.988, h * 0.95, 0.137, 0.082, 0.149);
    g.plate(id + ".stripe", "band", "jade", x, h * 0.5, dx * 0.965, h * 0.374, 0.181);
    if (lod !== 2)
      for (const v of [-1, 1]) {
        const y = h * (0.5 + v * 0.244),
          a = id + (v < 0 ? ".low" : ".high");
        g.plate(a, "band", "rim", x, y, dx * 0.968, h * 0.11, 0.181);
        g.plate(
          a + ".groove",
          "track",
          "ink",
          x,
          h * (0.5 + v * 0.348),
          dx * 0.924,
          h * 0.076,
          0.21,
          undefined,
          0.15,
        );
        if (!lod)
          g.plate(a + ".trim", "rail", "steel", x, h * (0.5 + v * 0.34), dx * 0.858, 0.045, 0.214);
      }
    if (i % 2 === 0) {
      const v = dx * 0.189;
      g.shape(
        id + ".stiffener",
        "stiffener",
        "rim",
        [
          [x - v, h * 0.19],
          [x + v, h * 0.19],
          [x + v * 0.62, h * 0.81],
          [x - v * 0.62, h * 0.81],
        ],
        0.41,
        0.153,
      );
      for (const sign of [-1, 1]) {
        const K = id + ".cleat." + String(sign + 1),
          y = h * (0.5 + sign * 0.3);
        g.plate(K, "brace", "wall", x, y, dx * 0.46, h * 0.088, 0.469, 0.21, 0.103);
        if (!lod) g.plate(K + ".bolt", "latch", "cut", x, y, dx * 0.19, 0.119, 0.51, 0.469);
      }
    }
  }
}
/** @param f - Geometry writer. @param front - The −Z gate may open and
 * carry an optional non-solid atmosphere veil. The +Z bulkhead is sealed.
 * Upper and lower flanks cover ONLY the outside of the chamfer; there is no
 * invisible wall through an open aperture. A wide flight port is deliberately
 * not advertised as a human Levels corridor. */
export function flightGate(f: Foundry, front: boolean) {
  const { p, lod } = f,
    { x, z, h, c } = p;
  const { height: H, width, cut } = p.flight,
    r = width * 0.5;
  const g = new Plane(f, [0, 0, front ? -z : z], along, up, [0, 0, front ? 1 : -1]);
  const id = front ? "main.forward" : "main.aft";
  f.partAt(id, "terminal", g.origin);
  for (const side of [-1, 1]) {
    const k = id + (side < 0 ? ".left" : ".right");
    g.plate(k, "jamb", "wall", (side * (x + r)) / 2, H / 2, x - r, H, 0, undefined, 0, true);
    g.shape(
      k + ".shoe",
      "brace",
      "wall",
      [
        [side * r, cut],
        [side * (r - cut), 0],
        [side * r, 0],
      ],
      0,
      undefined,
      true,
    );
    g.shape(
      k + ".shoulder",
      "brace",
      "wall",
      [
        [side * r, H - cut],
        [side * (r - cut), H],
        [side * r, H],
      ],
      0,
      undefined,
      true,
    );
  }
  g.plate(
    id + ".header",
    "header",
    "wall",
    0,
    H + (h - H) / 2,
    2 * x,
    h - H,
    0,
    undefined,
    0,
    true,
  );
  // The frame lies outside the cut. The thinner inner bead is translucent
  // light only and does not add an invisible obstacle to the deck.
  const loop = rim(H, r, cut);
  const outer = loop.map(([x, y]): UV => [x + Math.sign(x) * c.lip, y + (y < H * 0.5 ? 0 : c.lip)]);
  for (let j = 1; j < 8; j++) {
    const n = (j + 1) % 8;
    const a = need(loop[j]),
      b = need(loop[n]);
    g.shape(id + ".seal", "seal", "ink", [a, b, need(outer[n]), need(outer[j])], 0.293);
    const A = g.at(...a),
      B = g.at(...b);
    f.facet(
      id + ".lip",
      "trim",
      "jade",
      [-a[0], H * 0.5 - a[1], 0],
      A,
      B,
      g.at(...b, 0.293),
      g.at(...a, 0.293),
      true,
    );
  }
  if ((front || c.throughFlight) && !c.flightClosed) {
    bead(g, id + ".edge", loop, 0.064, "guide", 0.265);
    if (c.atmosphere) {
      g.shape(id + ".screen", "field", "field", loop, 0.009);
      if (lod !== 2) bead(g, id + ".fringe", loop, 0.27, "haze", 0.096);
    }
    if (!lod)
      for (const side of [-1, 1])
        for (let j = 0; j < 28; j++) {
          const y = cut + ((j + 0.5) * (H - 2 * cut)) / 28;
          g.plate(
            id + ".lamp." + String(side + 1) + "." + String(j),
            "lens",
            "cool",
            side * (r + 0.079),
            y,
            0.132,
            0.128,
            0.303,
          );
        }
  } else shutter(g, id + ".plug");
  // A dark return and paired white indicators at the ceiling seam.
  const top = p.top - 0.28,
    D = top - H - c.lip;
  g.plate(id + ".return", "soffit", "rail", 0, (top + H + c.lip) / 2, 2 * x, D, 0.328, 0, 0, true);
  for (let i = 0; i < c.roofPanels; i++) {
    const a = id + ".rib." + String(i),
      u = ((i + 0.5 - c.roofPanels / 2) * 2 * x) / c.roofPanels;
    const w = Math.min(0.66, (1.2 * x) / c.roofPanels);
    g.plate(a, "band", "cut", u, top - D / 2, w, D, 0.367);
    if (lod !== 2)
      for (let j = 0; j < 2; j++)
        g.plate(
          a + ".lamp." + String(j),
          "indicator",
          "warm",
          u,
          top - (0.25 + j * 0.45) * D,
          0.203,
          0.104,
          0.38,
        );
  }
}
