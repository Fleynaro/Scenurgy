import type { Draft } from "../houses/draft";
import { aperture, reveal, shop } from "./access";
import type { TradeProfile } from "./profile";
import { periodRooms } from "../houses/interior/period";
import { Elevation, occupiedWall, type Opening } from "./frame";
import { storehouse } from "./storehouse";

/** @param d - Working draft. @param p - Emblem and independent paint.
 * A hanging board is read along the street. Draw both sides with physical
 * pigments, not an emissive decal, text texture or a camera-facing label. */
function tradeSign(d: Draft, p: TradeProfile) {
  const { door, front } = shop(p);
  // Offset towards the free jamb; the lowest point remains over 2 m high.
  const x = door.x + (p.doorRight ? 1 : -1) * 0.93,
    z = front + 0.82;
  const y = 2.364,
    bracket = 2.827;
  d.box("sign.socket", "Bracket", "metal", [x, bracket, front + 0.66], [0.06, 0.07, 1.37]);
  d.beam(
    "sign.stay",
    "Brace",
    "metal",
    [x, 2.55, front],
    [x, bracket, front + 0.446],
    0.046,
    0.043,
  );
  for (const s of [-1, 1]) {
    const label = s < 0 ? "left" : "right";
    d.box("sign.hanger." + label, "Link", "metal", [x, 2.716, z + s * 0.216], [0.032, 0.2, 0.031]);
    const side = new Elevation(d, s < 0 ? 3 : 1, [x + s * 0.036, 0, z]);
    const id = "sign." + label;
    side.panel(id + ".border", "trim", 0, y, 0, 0.72, 0.49);
    side.panel(id + ".paint", "accent", 0, y, 0.003, 0.676, 0.448);
    // The shared marks cover different trade silhouettes: perforated key,
    // handled vessel, scored bread and a branching sprig.
    if (p.emblem === "tankard") {
      side.panel(id + ".cup", "light", -0.043, y, 0.007, 0.236, 0.273);
      side.panel(id + ".handle", "light", 0.132, y + 0.013, 0.008, 0.159, 0.195);
      side.panel(id + ".hole", "accent", 0.121, y + 0.014, 0.011, 0.081, 0.091);
      side.panel(id + ".foam", "wall", -0.039, y + 0.151, 0.008, 0.298, 0.047);
    } else if (p.emblem === "loaf") {
      const points = [
        [-0.248, -0.072],
        [-0.224, 0.025],
        [-0.127, 0.094],
        [0.03, 0.115],
        [0.186, 0.067],
        [0.245, -0.025],
        [0.23, -0.09],
      ] as const;
      d.face(
        id + ".bun",
        "Paint",
        "light",
        side.out,
        points.map(([a, b]) => side.at(a, y + b, 0.01)),
      );
      for (let i = 0; i < 3; i++)
        side.brace(
          id + ".cut." + String(i),
          -0.14 + i * 0.1,
          y - 0.052,
          -0.084 + i * 0.1,
          y + 0.066,
          0.015,
          0.031,
          "wood",
        );
    } else if (p.emblem === "leaf") {
      side.brace(id + ".stem", -0.12, y - 0.15, 0.081, y + 0.162, 0.01, 0.028, "light");
      for (let i = 0; i < 3; i++) {
        const u = 0.054 * i - 0.07,
          v = y + i * 0.072 - 0.082;
        side.brace(id + ".bud." + String(i), u, v, u - 0.103, v + 0.081, 0.013, 0.056, "light");
        side.brace(id + ".tip." + String(i), u, v, u + 0.148, v + 0.022, 0.014, 0.056, "light");
      }
    } else {
      side.panel(id + ".bow", "light", -0.146, y + 0.014, 0.008, 0.174, 0.187);
      side.panel(id + ".hole", "accent", -0.146, y + 0.014, 0.011, 0.086, 0.092);
      side.panel(id + ".shaft", "light", 0.093, y + 0.01, 0.009, 0.306, 0.052);
      for (let i = 0; i < 2; i++)
        side.panel(
          id + ".bit." + String(i),
          "light",
          0.13 + 0.084 * i,
          y - 0.061,
          0.01,
          0.053,
          0.103,
        );
    }
  }
  d.box("sign.board", "Sign", "beam", [x, y, z], [0.067, 0.57, 0.794]);
}

/** @param d - Working draft. @param p - Same plan used by the collision consumer.
 * Build a recessed masonry portal without a full-width slab through its leaf.
 * The sign and awning attach to opposite sides and cannot interrupt entry. */
export function storefront(d: Draft, p: TradeProfile) {
  const { shelf, body, door, front, cheeks, shed } = shop(p);
  const r = p.storeyHeight,
    h = 2.239;
  const mass = [body, ...cheeks];
  const bearingTop = p.interior ? r - 0.16 : r;
  const openings: Opening[] = [
    { u: door.x - p.houseX, sill: 0, width: aperture, height: r, passage: true },
  ];
  if (p.interior) {
    periodRooms(d, {
      x: p.houseX,
      front: front - reveal,
      width: p.houseWidth - 0.4,
      depth: p.houseDepth - reveal - 0.2,
      hand: p.doorRight ? 1 : -1,
      floors: p.floors,
      pitch: r,
      grade: 0.078,
      jetty: p.jetty,
      use: p.kind === "coaching-inn" ? "inn" : "shop",
    });
    // Carry the first jetty on a full timber perimeter. Terminating
    // stone at its underside avoids coincident stone and plank top faces.
    const W = p.houseWidth + 2 * p.jetty,
      D = p.houseDepth + 2 * p.jetty;
    for (const s of [-1, 1]) {
      d.box(
        "rim.x" + String(s),
        "FloorSlab",
        "wood",
        [p.houseX + (s * (W - 0.2)) / 2, r - 0.08, p.houseZ],
        [0.2, 0.16, D],
        { solid: true },
      );
      d.box(
        "rim.z" + String(s),
        "FloorSlab",
        "wood",
        [p.houseX, r - 0.08, p.houseZ + (s * (D - 0.2)) / 2],
        [W - 0.4, 0.16, 0.2],
        { solid: true },
      );
    }
    // The stone entry reveal is deeper than the timber upper envelope.
    // Close the extra strip across the front of the projecting first floor.
    for (let i = 1; i <= p.floors; i++) {
      const extra = reveal - 0.2;
      d.box(
        "jetty." + String(i),
        i === p.floors ? "RoofDeck" : "FloorSlab",
        "wood",
        [p.houseX, i * r - 0.08, front + p.jetty - reveal + extra / 2],
        [p.houseWidth + 2 * p.jetty - 0.4, 0.16, extra],
        { solid: true },
      );
    }
  }
  for (const [i, b] of mass.entries()) {
    d.box(
      "foot." + String(i),
      "Foundation",
      "stone",
      [b.x, p.interior ? 0.039 : 0.119, b.z],
      [b.width, p.interior ? 0.078 : 0.238, b.depth],
      {
        solid: true,
      },
    );
    if (!p.interior)
      d.box(
        "wall." + String(i),
        "ExteriorWall",
        "stone",
        [b.x, (r + 0.238) / 2, b.z],
        [b.width, r - 0.238, b.depth],
        { solid: true },
      );
  }
  const face = new Elevation(d, 0, [door.x, 0, front]);
  face.panel(
    "entry.header",
    "stone",
    0,
    (bearingTop + h) / 2,
    -reveal,
    aperture,
    bearingTop - h,
    reveal,
    "DoorLintel",
  );
  face.panel(
    "entry.sill",
    "stone",
    0,
    0.039,
    -reveal,
    aperture + 0.06,
    0.078,
    reveal + 0.23,
    "Threshold",
  );
  if (!p.interior)
    face.panel(
      "entry.leaf",
      "wood",
      0,
      (h + 0.078) / 2,
      -reveal,
      aperture,
      h - 0.078,
      0.091,
      "DoorLeaf",
    );
  face.panel(
    "entry.lintel",
    "beam",
    0,
    h + 0.073,
    -0.16,
    aperture + 0.452,
    0.146,
    0.259,
    "DoorLintel",
  );
  for (const s of [-1, 1]) {
    const key = s < 0 ? "left" : "right";
    face.panel(
      "entry.jamb." + key,
      "beam",
      s * (aperture / 2 - 0.056),
      h / 2,
      -0.186,
      0.128,
      h,
      0.214,
      "DoorJamb",
    );
    if (d.level < 2) {
      for (let i = 0; i < 6; i++)
        face.panel(
          "entry.dress." + key + "." + String(i),
          i % 2 ? "stone" : "mortar",
          s * (aperture / 2 + 0.111),
          (h * (i + 0.5)) / 6,
          0.002,
          0.218,
          h / 6 - 0.011,
          i % 2 ? 0.061 : 0.042,
          "Stone",
        );
      if (!p.interior)
        face.panel(
          "entry.band." + key,
          "metal",
          0,
          s < 0 ? 0.46 : 1.86,
          -0.327,
          aperture * 0.78,
          0.093,
          0.034,
          "Hinge",
        );
    }
  }
  if (!p.interior && d.level === 0) {
    for (let k = 1; k < 8; k++)
      face.panel(
        "entry.board." + String(k),
        "beam",
        (k / 8 - 0.5) * aperture,
        h / 2,
        -0.328,
        0.017,
        h - 0.167,
        0.005,
        "Join",
      );
    face.panel("entry.handle", "metal", 0.453, 1.12, -0.327, 0.055, 0.226, 0.096, "Handle");
  }
  const w = shelf.width - 0.19;
  const light = new Elevation(d, 0, [shelf.x, 0, front]);
  if (p.kind === "coaching-inn" && !p.display) {
    // Two independent, deep-set parlour lights over a continuous stone
    // apron. Without the counter the inn is not a five-light shop window.
    for (const s of [-1, 1]) {
      const id = s < 0 ? "parlour.left" : "parlour.right";
      const x = s * w * 0.241,
        span = w * 0.352;
      if (p.interior)
        openings.push({ u: shelf.x + x - p.houseX, sill: 1.0255, width: span, height: 1.101 });
      else
        light.panel(
          id + ".jamb",
          "beam",
          x,
          1.566,
          0.008,
          span + 0.097,
          1.287,
          0.075,
          "WindowFrame",
        );
      if (!p.interior)
        light.panel(id + ".light", "glass", x, 1.576, 0.084, span, 1.101, 0, "GlassPane");
      light.panel(
        id + ".ledger",
        "wood",
        x,
        0.918,
        0.006,
        span + 0.155,
        0.106,
        0.147,
        "WindowSill",
      );
      if (d.level < 2) {
        light.panel(id + ".post", "wood", x, 1.573, 0.085, 0.084, 1.125, 0.054, "WindowFrame");
        light.panel(id + ".bar", "trim", x, 1.714, 0.085, span, 0.062, 0.043, "WindowFrame");
        light.panel(id + ".crown", "beam", x, 2.244, 0.014, span + 0.206, 0.111, 0.147, "Lintel");
      }
    }
  } else {
    if (p.interior) openings.push({ u: shelf.x - p.houseX, sill: 1.039, width: w, height: 1.102 });
    else light.panel("shop.case", "beam", 0, 1.586, 0.002, w + 0.14, 1.252, 0.066, "WindowFrame");
    if (!p.interior) light.panel("shop.screen", "glass", 0, 1.59, 0.069, w, 1.102, 0, "GlassPane");
    for (let i = 1; i < 5; i++)
      light.panel(
        "shop.mullion." + String(i),
        "wood",
        w * (i / 5 - 0.5),
        1.59,
        0.074,
        0.067,
        1.108,
        d.level === 0 ? 0.041 : 0,
        "WindowFrame",
      );
    if (d.level < 2)
      light.panel("shop.bars", "beam", 0, 1.824, 0.078, w, 0.081, 0.046, "WindowFrame");
  }
  if (d.level !== 2) {
    // Separate courses and the footing interrupt the flat ashlar silhouette.
    for (const [i, b] of cheeks.entries()) {
      const heel = new Elevation(d, 0, [b.x, 0, front]);
      const id = "heel." + String(i);
      heel.panel(id + ".base", "mortar", 0, 0.245, 0.001, b.width, 0.095, 0.052, "Plinth");
      heel.panel(id + ".cap", "beam", 0, r - 0.123, 0.006, b.width, 0.198, 0.074, "WallPlate");
    }
  }
  if (p.interior)
    occupiedWall(
      new Elevation(d, 0, [p.houseX, 0, front]),
      "trade",
      -p.houseWidth / 2,
      p.houseWidth / 2,
      0.078,
      bearingTop,
      openings,
      reveal,
    );
  if (p.sign) tradeSign(d, p);

  // High secure ground lights on the service sides. Keep headroom at grade
  // and reserve the side walk for actual access instead of ornamental props.
  for (const axis of [1, 2, 3]) {
    const side = new Elevation(d, axis, [
      p.houseX + ((axis === 1 ? 1 : axis === 3 ? -1 : 0) * p.houseWidth) / 2,
      0,
      p.houseZ - (axis === 2 ? p.houseDepth / 2 : 0),
    ]);
    const span = axis === 2 ? p.houseWidth : p.houseDepth;
    const count = Math.max(2, Math.floor(span / 3.8));
    const lights: Opening[] = [];
    for (let k = 0; k < count; k++) {
      const id = "service." + String(axis) + "." + String(k),
        u = span * ((k + 0.5) / count - 0.5);
      if (p.interior) lights.push({ u, sill: 1.2575, width: 0.748, height: 0.957 });
      else side.panel(id + ".trim", "beam", u, 1.736, 0.009, 0.905, 1.111, 0, "WindowFrame");
      if (!p.interior)
        side.panel(id + ".pane", "glass", u, 1.736, 0.018, 0.748, 0.957, 0, "GlassPane");
      if (d.level < 2)
        side.panel(id + ".bar", "wood", u, 1.736, 0.022, 0.083, 0.962, 0, "WindowFrame");
    }
    if (p.interior)
      occupiedWall(
        side,
        "service." + String(axis),
        -span / 2 + (axis === 1 ? reveal : axis === 3 ? 0.2 : 0),
        span / 2 - (axis === 3 ? reveal : axis === 1 ? 0.2 : 0),
        0.078,
        bearingTop,
        lights,
        0.2,
      );
  }
  if (p.kind === "coaching-inn") storehouse(d, shed, !!p.interior);
}
