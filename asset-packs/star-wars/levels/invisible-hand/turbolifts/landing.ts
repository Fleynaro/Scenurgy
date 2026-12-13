import { surround, reveal, hatch, header, type LiftAperture } from "./aperture";
import { cabin } from "./cabin";
import { Plane, aft, deck, overhead, side, oval, type LiftStock } from "./stock";
import type { LiftBay } from "./plan";

/** Ducts hang from the partition, well outside the clear envelope of
 * either door. Rings, pipes and collars share one regular angular datum.
 * At distance a shorter stack retains the main can, not every washer. */
function divider(m: LiftStock, p: Plane, id: string, h: number) {
  const r = 0.194;
  m.pad(p.move(0, h * 0.5), id, "jamb", "slate", 0.398, h - 0.022, 0.097);
  m.pad(
    p.move(0, h * 0.323, 0.098),
    id + ".channel",
    "lining",
    "frame",
    0.246,
    h * 0.622,
    0.046,
    0.055,
  );
  m.rect(p, id + ".light", "strip", "warm", 0, h * 0.323, 0.082, h * 0.568, 0.149);
  if (!m.c.cylinders) return;
  const top = h - 0.057,
    s = deck(p.p(0, top, 0.211)),
    n = m.lod === 0 ? 16 : m.lod === 1 ? 10 : 6;
  const can = id + ".service";
  // Depths here are negative because the deck normal is +Y and each
  // assembly hangs downward from its ceiling collar.
  const tube = (
    name: string,
    a: number,
    b: number,
    rx: number,
    ry: number,
    paint: "frame" | "bright" | "plate" | "brass",
  ) => {
    m.ring(
      s,
      name,
      name === can ? "piston" : "collar",
      paint,
      oval(rx, rx, n),
      oval(ry, ry, n),
      -h * a,
      -h * b,
    );
  };
  tube(can, 0, 0.308, r, r, "bright");
  tube(can, 0.308, 0.345, r, r * 0.57, "plate");
  m.fill(
    new Plane(s.p(0, 0, -0.345 * h), [1, 0, 0], [0, 0, 1]),
    can,
    "piston",
    "frame",
    oval(r * 0.57, r * 0.57, n),
    0,
  );
  if (m.lod !== 2)
    for (const [i, y] of [0.024, 0.101, 0.224, 0.276, 0.3].entries()) {
      tube(
        can + ".seal." + String(i),
        y,
        y + 0.014,
        r * 1.054,
        r * 1.054,
        i === 2 ? "brass" : "frame",
      );
    }
  if (m.lod === 0)
    for (const sign of [-1, 1]) {
      m.pad(
        p.move(sign * 0.094, h * 0.84, 0.379),
        can + ".vent",
        "vent",
        "frame",
        0.068,
        h * 0.22,
        0.014,
        0.015,
      );
      for (const y of [0.777, 0.894])
        m.rect(p, can + ".vent", "vent", "bright", sign * 0.094, h * y, 0.043, 0.092, 0.396);
    }
}

/** The landing and car share a single threshold profile. Sealing a missing
 * car is unconditional; no state leaves a walking route into an empty well. */
function bay(m: LiftStock, b: LiftBay, aperture: LiftAperture) {
  const { c, plan } = m,
    s = new Plane([b.x, b.floor, -c.lobbyDepth]);
  const half = c.bays === 1 ? plan.half : plan.pitch / 2;
  m.ownerPart(b.id, "lift");
  surround(m, s, b.id, aperture, half, plan.height, 0.337);
  reveal(m, s, b.id, aperture, c.reveal);
  header(m, s, b.id, aperture, plan.height);
  // Vertical break strips and circular service gaskets balance the wide
  // shoulders of single-bay installations. They never intrude into a door.
  if (m.lod < 2)
    for (const sign of [-1, 1]) {
      const owner = b.id + (sign < 0 ? ".left.fascia" : ".right.fascia");
      const face = half - aperture.width * 0.5;
      const u = sign * (half - 0.31);
      const h = plan.height;
      m.rect(s, owner, "lining", "frame", u, h * 0.5, 0.041, h - 0.06, 0.004);
      m.rect(s, owner, "lining", "tile", u - sign * 0.04, h * 0.5, 0.017, h - 0.06, 0.005);
      if (face > 1.02) {
        m.pad(
          s.move(sign * (half - 0.46), h * 0.56),
          owner,
          "lining",
          "slate",
          0.218,
          h * 0.86,
          0.036,
          0.092,
        );
        for (const h0 of [0.14, 0.41, 0.64, 0.88]) {
          m.rect(s, owner, "lining", "frame", sign * (half - 0.46), h * h0, 0.2, 0.029, 0.038);
        }
      }
      const spanning = face - 0.62;
      for (const t of [0.64, 0.939]) {
        m.rect(
          s,
          owner,
          "lining",
          "frame",
          sign * (aperture.width / 2 + 0.31 + spanning * 0.5),
          aperture.height * t,
          spanning,
          0.015,
          0.003,
        );
      }
      if (m.lod === 0) {
        const latch = s.move(sign * (aperture.width * 0.5 + 0.22), 1.32, 0.087);
        m.pad(latch, owner + ".lock", "latch", "frame", 0.148, 0.447, 0.029, 0.05);
        for (const y of [-0.119, 0.119]) {
          m.fill(latch.move(0, y), owner + ".lock", "latch", "slate", oval(0.04, 0.04, 8), 0.035);
        }
      }
    }
  if (!b.open) hatch(m, s, b.id, aperture, c.reveal);
  const key = b.id + ".call",
    x = -aperture.width / 2 - 0.46;
  m.pad(s.move(x, 1.32), key, "panel", "frame", 0.195, 0.504, 0.105, 0.034);
  for (const [i, y] of [1.156, 1.277, 1.379, 1.468].entries()) {
    const r = i === 2 ? 0.043 : 0.025;
    m.fill(
      s.move(x, y),
      key + "." + String(i),
      "key",
      i === 2 ? "red" : i === 1 ? "seam" : "warm",
      oval(r, r, 8),
      0.111,
    );
  }
  if (b.docked) cabin(m, b, aperture, -c.lobbyDepth - c.reveal);
}

/** Rounded viewport lamps, machinery in the shoulder area and the kick
 * strip are wall furniture only. No hidden collision plane crosses a bay. */
function flank(m: LiftStock, p: Plane, id: string, w: number, h: number) {
  m.rect(p, id, "wall", "slate", 0, h * 0.5, w, h, 0, "both");
  const count = Math.max(2, Math.round(w / 2.6)),
    pitch = w / count;
  for (let i = 0; i < count; i++) {
    const sub = id + ".rib." + String(i),
      x = (i - (count - 1) * 0.5) * pitch;
    m.pad(p.move(x, h * 0.404), sub, "lining", "plate", pitch - 0.076, h * 0.556, 0.067, 0.238);
    m.pad(
      p.move(x, h * 0.797),
      sub + ".rack",
      "shade",
      "seam",
      pitch - 0.13,
      h * 0.17,
      0.118,
      0.095,
    );
    // An elevated louver stack and the narrow white cross-bars leave
    // distinct shadow gaps even when lit by diffuse gallery illumination.
    if (m.lod < 2) {
      const name = sub + ".grille";
      m.pad(
        p.move(x, 0.636 * h, 0.068),
        name,
        "vent",
        "seam",
        pitch * 0.74,
        0.079 * h,
        0.018,
        0.048,
      );
      for (let j = 0; j < 5; j++) {
        m.rect(
          p,
          name,
          "vent",
          "slate",
          x,
          (0.606 + j * 0.014) * h,
          pitch * 0.72,
          0.006 * h,
          0.092,
        );
      }
      m.rect(p, sub + ".liner", "lining", "frame", x, 0.125 * h, pitch - 0.05, 0.021 * h, 0.072);
      for (const k of [-1, 1]) {
        const ox = x + k * pitch * 0.323;
        const support = sub + (k < 0 ? ".lhs" : ".rhs");
        m.pad(
          p.move(ox, 0.407 * h, 0.069),
          support,
          "lining",
          "slate",
          pitch * 0.278,
          0.236 * h,
          0.051,
          0.102,
        );
        m.rect(p, support, "lining", "frame", ox, 0.421 * h, pitch * 0.259, 0.013 * h, 0.125);
        m.rect(p, support, "lining", "frame", ox, 0.407 * h, pitch * 0.019, 0.208 * h, 0.125);
        m.pad(
          p.move(ox, 0.084 * h, 0.079),
          support + ".foot",
          "kick",
          "seam",
          0.136,
          0.186,
          0.025,
          0.023,
        );
        m.fill(
          p.move(ox, 0.084 * h),
          support + ".lamp",
          "strip",
          "warm",
          oval(0.027, 0.027, 8),
          0.106,
        );
        const q = p.move(ox, 0.417 * h, 0.131),
          radius = Math.min(pitch * 0.065, 0.163);
        m.fill(q, support + ".cap", "collar", "tile", oval(radius, radius, m.sides / 2), 0);
        m.fill(
          q,
          support + ".cap",
          "collar",
          "seam",
          oval(radius * 0.76, radius * 0.76, m.sides / 2),
          0.004,
        );
      }
    }
    for (let j = 0; j < 3; j++)
      m.rect(
        p,
        sub + ".rack.light",
        "luminaire",
        "warm",
        x,
        (0.759 + 0.036 * j) * h,
        pitch - 0.39,
        h * 0.017,
        0.12,
      );
    if (m.lod === 0) {
      for (const k of [-1, 1]) {
        m.rect(
          p,
          sub + ".rack",
          "shade",
          "seam",
          x + k * pitch * 0.31,
          h * 0.794,
          0.019,
          h * 0.122,
          0.124,
        );
        m.rect(
          p,
          sub + ".motor",
          "piston",
          "brass",
          x + k * pitch * 0.074,
          h * 0.232,
          pitch * 0.026,
          h * 0.194,
          0.104,
        );
        m.rect(
          p,
          sub + ".motor",
          "piston",
          "slate",
          x + k * pitch * 0.094,
          h * 0.229,
          pitch * 0.013,
          h * 0.19,
          0.112,
        );
      }
      m.rect(p, sub + ".motor", "piston", "frame", x, h * 0.212, pitch * 0.072, h * 0.162, 0.12);
      m.rect(p, sub + ".motor", "piston", "bright", x, h * 0.212, pitch * 0.022, h * 0.153, 0.122);
    }
    m.pad(
      p.move(x, h * 0.404, 0.07),
      sub + ".motor",
      "piston",
      "frame",
      pitch * 0.334,
      h * 0.346,
      0.052,
      0.138,
    );
    m.rect(p, sub + ".motor", "piston", "brass", x, h * 0.411, pitch * 0.17, h * 0.255, 0.128);
    if (m.lod !== 2)
      for (const k of [-1, 1]) {
        m.rect(
          p,
          sub + ".collar",
          "collar",
          "seam",
          x,
          h * (0.41 + k * 0.084),
          pitch * 0.219,
          0.077,
          0.134,
        );
        m.rect(
          p,
          sub + ".collar",
          "collar",
          "bright",
          x + k * pitch * 0.117,
          h * 0.399,
          0.031,
          h * 0.203,
          0.137,
        );
      }
  }
  m.pad(p.move(0, h * 0.059), id + ".skirt", "kick", "frame", w, 0.118 * h, 0.078);
}

/** Contact remains a single flat floor with cut-free sill matching Levels.
 * A continuous dark seam bed under the independent painted plates keeps
 * their undercuts dark without increasing contact lookup cost. */
function flooring(m: LiftStock, p: Plane, id: string, w: number, d: number) {
  const { c } = m;
  m.rect(p, id, "floor", "frame", 0, d / 2, w, d, 0, "both");
  const count = (span: number) =>
    Math.max(2, Math.round(span / (c.pitch * (m.lod === 2 ? 2.2 : m.lod === 1 ? 1.25 : 1))));
  const nx = count(w),
    ny = count(d),
    dx = w / nx,
    dy = d / ny;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      // Integer addressing avoids a draw-order dependent random tint stream.
      const key = Math.imul(i + 267, c.seed + 41) ^ Math.imul(j + 241, 54989);
      const dark = j === 0 || i === 0 || i === nx - 1 || Math.abs(key) % 11 === 0;
      m.rect(
        p,
        id + ".courses",
        "course",
        dark ? "plate" : "tile",
        (i + 0.5) * dx - w / 2,
        (j + 0.5) * dy,
        dx - 0.016,
        dy - 0.016,
        0.002,
      );
    }
  const r = Math.min(w, d) * c.ringScale * 0.47,
    s = p.move(0, d / 2);
  const n = m.sides * 2;
  m.fill(s, id + ".ring", "marker", "slate", oval(r, r, n), 0.004);
  m.ring(
    s,
    id + ".ring",
    "marker",
    "inlay",
    oval(r * 0.787, r * 0.787, n),
    oval(r * 0.615, r * 0.615, n),
    0.005,
    0.005,
  );
  // A ring covers the centre but never the entire floor. Two offset rows
  // of markings stop short of both the seam and the bay tracks.
  const strokes = m.lod === 2 ? Math.ceil(c.strokes / 3) : c.strokes;
  for (let i = 0; i < strokes; i++)
    for (const k of [-1, 1]) {
      const span = (1.41 * r) / strokes;
      m.rect(
        s,
        id + ".warning",
        "warning",
        "stripe",
        (i - (strokes - 1) * 0.5) * span,
        k * r * 0.704,
        span * 0.517,
        r * 0.304,
        0.007,
      );
    }
}

/** One complete vestibule per landing. Start and end expressions are
 * shared with the shaft and car constructors, never offset per preset. */
export function landing(m: LiftStock, index: number) {
  const { c, plan } = m,
    y = index * c.deckRise,
    id = "landing." + String(index + 1),
    w = plan.half * 2,
    d = c.lobbyDepth,
    h = plan.height;
  const a = plan.mouths[index]?.socket;
  if (!a) throw RangeError("Missing turbolift landing");
  m.ownerPart(id, "landing");
  // An inspection projection peels the approach bulkhead and ceiling,
  // preserving their authored openings and all supports in the intact asset.
  m.peel = true;
  surround(m, aft([0, y, 0]), id, a, w / 2, h, 0.222);
  const roof = overhead([0, y + h, -d / 2]);
  m.rect(roof, id + ".roof", "ceiling", "frame", 0, 0, w, d, 0, "both");
  const aperture: LiftAperture = {
    width: c.doorWidth,
    height: c.doorHeight,
    profile: "square",
    corner: c.doorRadius,
  };
  const line = plan.bays.filter((b) => b.level === index + 1);
  for (const b of line) {
    m.ownerPart(b.id, "lift");
    const strip = roof.move(b.x, 0),
      wid = plan.pitch * 0.822;
    m.rect(strip, b.id + ".soffit", "ceiling", "slate", 0, 0, wid, d - 0.064, 0.028);
    if (m.lod < 2) {
      const fascia = b.id + ".soffit";
      const plates = Math.max(3, Math.round(d / 1.44));
      // Raking seams reveal the depth of the lobby at a grazing angle.
      for (let j = 1; j < plates; j++) {
        m.rect(strip, fascia, "ceiling", "frame", 0, (j / plates - 0.5) * d, wid, 0.021, 0.031);
      }
      for (const k of [-1, 1]) {
        m.rect(strip, fascia, "ceiling", "frame", k * wid * 0.305, 0, 0.024, d - 0.08, 0.031);
        m.rect(strip, fascia, "ceiling", "plate", k * wid * 0.466, 0, 0.026, d - 0.08, 0.033);
        const s = strip.move(0, k * d * 0.33, 0.032);
        m.pad(s, fascia + ".cove", "shade", "frame", wid * 0.827, 0.441, 0.074, 0.083);
        m.rect(s, fascia + ".cove", "shade", "seam", 0, 0, wid * 0.788, 0.333, 0.079);
      }
    }
    for (const sign of [-1, 1])
      m.rect(
        strip,
        b.id + ".overlight",
        "luminaire",
        "warm",
        0,
        sign * d * 0.33,
        wid * 0.731,
        0.222,
        m.lod === 2 ? 0.033 : 0.116,
      );
  }
  m.peel = false;
  flooring(m, deck([0, y, 0]), id + ".floor", w, d);
  for (const sign of [-1, 1]) {
    m.peel = sign > 0;
    flank(m, side([sign * plan.half, y, -d / 2], sign), id + (sign < 0 ? ".left" : ".right"), d, h);
  }
  m.peel = false;
  for (const b of line) bay(m, b, aperture);
  for (let i = 0; i <= c.bays; i++) {
    const x =
      i === 0 ? -plan.half + 0.231 : i === c.bays ? plan.half - 0.231 : -plan.half + i * plan.pitch;
    divider(m, new Plane([x, y, -d]), id + ".spine." + String(i), h);
  }
}
