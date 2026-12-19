import type { Frame } from "./craft";
import {
  beam,
  plate,
  octagon,
  dir,
  scale,
  shift,
  sides,
  rightAngle,
  type Shop,
  type Vec3,
  type Coat,
} from "./craft";
import type { Settings } from "./recipe";

/** @param f - Upright fixture frame, centred on its back. @param clear -
 * Useful length in metres; mounting clips stand proud of the diffuser.
 * The aperture is luminous, the raceway and wall remain real PBR metal. */
export function light(
  w: Shop,
  id: string,
  f: Frame,
  clear: number,
  width: number,
  coat: Coat = "warm",
  solid = false,
) {
  w.box(id, "frame", "frame", f.at(0, 0, 0), [width * 1.8, clear + 0.12, 0.08], solid, f.yaw);
  w.box(id + ".lens", "light", coat, f.at(0, 0, 0.048), [width, clear, 0.024], false, f.yaw);
  if (w.lod < 2)
    for (const s of sides)
      w.box(
        id + ".cap" + (s < 0 ? "B" : "T"),
        "trim",
        "alloy",
        f.at(0, s * (clear / 2 + 0.025), 0.046),
        [width * 1.5, 0.046, 0.042],
        false,
        f.yaw,
      );
  if (w.lod === 0)
    for (const s of sides)
      w.box(
        id + ".lip" + (s < 0 ? "L" : "R"),
        "trim",
        "ink",
        f.at(s * width * 0.6, 0, 0.046),
        [width * 0.15, clear, 0.035],
        false,
        f.yaw,
      );
}

/** The oblique upper frame of the window projects away from the aisle.
 * @param f - Centre of the width at the sill's floor datum, +Z inwards.
 * @param pitch - Coincident module boundaries; neighbouring posts each
 * consume half a return. No hidden opaque wall behind the clear pane. */
export function viewport(w: Shop, id: string, f: Frame, c: Settings, pitch: number) {
  const width = pitch / 2,
    x = dir(f.yaw),
    z = dir(f.yaw + rightAngle);
  const h = c.paneHeight,
    b = c.sill,
    t = b + h;
  const along: Vec3 = [-z[0] * c.splay, h, -z[2] * c.splay];
  const normal: Vec3 = scale([z[0] * h, c.splay, z[2] * h], 1 / Math.hypot(h, c.splay));
  const inset = (q: number, d: number) => shift(f.at(q, b + h / 2, -c.splay / 2), normal, d);
  const sill = (name: string, y: number, y2: number, p: number) => {
    w.box(id + name, "wall", "wall", f.at(0, (y + y2) / 2, p), [pitch, y2 - y, 0.32], true, f.yaw);
  };
  sill(".sill", 0, b, 0);
  sill(".head", t, 4.8, -c.splay);
  // The pane has one transmissive optical surface and one physical face.
  // A full-width edge overlaps each jamb; the joint is never a walking slit.
  w.partAt(id, "frame", f.origin);
  const u = scale(x, width - 0.1),
    v = scale(along, 0.5);
  w.panel(id + ".glass", "glass", "glass", inset(0, 0), u, v, normal, true);
  for (const sign of sides) {
    const n = id + (sign < 0 ? ".port" : ".starboard");
    const a = sign * (width - 0.075);
    beam(w, n, "frame", "frame", inset(a, 0), scale(x, 0.075), v, scale(normal, 0.17), true);
    if (w.lod < 2) {
      beam(
        w,
        n + ".strip",
        "light",
        "warm",
        inset(a, 0.178),
        scale(x, 0.017),
        scale(v, 0.86),
        scale(normal, 0.016),
      );
      beam(
        w,
        n + ".flange",
        "frame",
        "alloy",
        inset(a - sign * 0.1, 0.055),
        scale(x, 0.038),
        v,
        scale(normal, 0.063),
      );
    }
    w.box(
      n + ".rail",
      "rail",
      "alloy",
      f.at(0, sign < 0 ? b : t, sign < 0 ? 0 : -c.splay),
      [pitch, 0.105, 0.45],
      false,
      f.yaw,
    );
  }
  if (w.lod < 2) {
    w.box(
      id + ".return",
      "panel",
      "frame",
      f.at(0, b * 0.46, 0.21),
      [pitch - 0.1, b * 0.86, 0.19],
      false,
      f.yaw,
    );
    const count = Math.max(3, Math.round(pitch / 0.23));
    for (let i = 0; i < count; i++) {
      const offset = ((i - (count - 1) / 2) * (pitch - 0.38)) / count;
      w.box(
        id + ".fin." + String(i),
        "grille",
        "alloy",
        f.at(offset, b * 0.48, 0.35),
        [0.08, b * 0.72, 0.18],
        false,
        f.yaw,
      );
      if (w.lod === 0)
        w.box(
          id + ".fin." + String(i) + ".cap",
          "trim",
          "ink",
          f.at(offset, b * 0.77, 0.449),
          [0.06, 0.13, 0.034],
          false,
          f.yaw,
        );
    }
  }
}

/** @param f - Seat feet on the walking plane. The chair faces +Z.
 * @param h - Total height, not an offset relative to the separate cushion.
 * A fixed support stack remains in contact at all three LODs. */
export function chair(w: Shop, id: string, f: Frame, h: number) {
  const foot = "seat";
  w.partAt(id, foot, f.origin);
  plate(w, id + ".shoe", foot, "frame", octagon(f.moved(0, 0.09, 0), 0.29, 0.29, 0.1), 0.09, true);
  w.box(id + ".pedestal", foot, "alloy", f.at(0, 0.25, -0.065), [0.26, 0.32, 0.25], true, f.yaw);
  plate(w, id + ".pan", foot, "frame", octagon(f.moved(0, 0.49, 0), 0.32, 0.32, 0.09), 0.08, true);
  const x = dir(f.yaw),
    z = dir(f.yaw + rightAngle),
    span = h - 0.49;
  beam(
    w,
    id + ".back",
    foot,
    "wall",
    f.at(0, 0.49 + span / 2, -0.343),
    scale(x, 0.285),
    shift(scale(z, -0.071), [0, span / 2, 0]),
    scale(z, 0.06),
    true,
  );
  if (w.lod < 2) {
    plate(
      w,
      id + ".insert",
      foot,
      "ink",
      octagon(f.moved(0, 0.532, 0.028), 0.29, 0.26, 0.09),
      0.042,
    );
    beam(
      w,
      id + ".support",
      foot,
      "ink",
      f.at(0, 0.49 + span / 2, -0.255),
      scale(x, 0.246),
      shift(scale(z, -0.06), [0, span * 0.429, 0]),
      scale(z, 0.04),
    );
    if (!w.lod)
      for (const s of sides) {
        const side = s < 0 ? ".left" : ".right";
        w.tube(
          id + side,
          foot,
          "alloy",
          f.at(s * 0.267, 0.475, -0.27),
          f.at(s * 0.267, h, -0.412),
          0.025,
          6,
        );
        w.box(
          id + side + ".pad",
          foot,
          "frame",
          f.at(s * 0.14, 0.255, -0.066),
          [0.038, 0.22, 0.1],
          false,
          f.yaw,
        );
      }
  }
}

/** @param f - Long axis +Z; places repeat from the same pitch as chairs,
 * never by fitting the seats after the tabletop has already been built. */
export function councilTable(w: Shop, id: string, f: Frame, c: Settings) {
  const x = c.tableWidth / 2,
    z = (c.seats * c.spacing) / 2 + 0.22;
  w.partAt(id, "table", f.origin);
  for (const s of sides) {
    const name = id + (s < 0 ? ".entry" : ".return"),
      p = f.moved(0, 0, s * z * 0.57);
    plate(
      w,
      name + ".foot",
      "table",
      "ink",
      octagon(p.moved(0, 0.14, 0), x * 0.65, 0.54, 0.2),
      0.14,
      true,
    );
    plate(
      w,
      name + ".post",
      "table",
      "wall",
      octagon(p.moved(0, 0.734, 0), x * 0.5, 0.4, 0.17),
      0.594,
      true,
    );
  }
  plate(
    w,
    id + ".apron",
    "table",
    "frame",
    octagon(f.moved(0, 0.802, 0), x - 0.08, z - 0.08, 0.36),
    0.068,
    true,
  );
  plate(w, id + ".rim", "table", "alloy", octagon(f.moved(0, 0.86, 0), x, z, 0.37), 0.058, true);
  w.box(
    id + ".raceway",
    "panel",
    "ink",
    f.at(0, 0.868, 0),
    [0.16, 0.018, 2 * z - 0.11],
    false,
    f.yaw,
  );
  for (let i = 0; i < c.seats; i++) {
    const v = (i - (c.seats - 1) / 2) * c.spacing;
    w.box(
      id + ".line." + String(i),
      "light",
      "lamp",
      f.at(0, 0.882, v),
      [0.065, 0.02, c.spacing - 0.028],
      false,
      f.yaw,
    );
    for (const s of sides) {
      const p = f.moved((s * (x + 0.045)) / 2, 0.874, v);
      const name = id + (s < 0 ? ".left." : ".right.") + String(i);
      plate(
        w,
        name,
        "panel",
        "wall",
        octagon(p, x / 2 - 0.068, c.spacing / 2 - 0.013, 0.095),
        0.014,
      );
      if (w.lod < 2) {
        w.box(
          name + ".pad",
          "screen",
          "ink",
          p.at(s * (x / 2 - 0.215), 0.008, 0),
          [0.246, 0.018, 0.47],
          false,
          p.yaw,
        );
        if (!w.lod)
          for (let j = 0; j < 3; j++)
            w.box(
              name + ".indicator." + String(j),
              "switch",
              j ? "warm" : "accent",
              p.at(s * (x / 2 - 0.286), 0.019, (j - 1) * 0.062),
              [0.025, 0.009, 0.038],
              false,
              p.yaw,
            );
      }
    }
  }
}

/** @param f - Feet of a free-standing instrument bay; +Z is operator side.
 * @param width - Face length. Screens are masks and tiny luminous strokes,
 * not a baked photograph. Preserve the desk silhouette at long range. */
export function instruments(w: Shop, id: string, f: Frame, c: Settings, width = 2.34) {
  const x = width / 2,
    side = dir(f.yaw),
    front = dir(f.yaw + rightAngle);
  w.partAt(id, "console", f.origin);
  const box = (suffix: string, coat: Coat, p: Vec3, size: Vec3, physical = false) => {
    w.box(id + suffix, "console", coat, p, size, physical, f.yaw);
  };
  box(".skirt", "ink", f.at(0, 0.1, 0), [width - 0.08, 0.2, 1.01], true);
  box(".body", "wall", f.at(0, 0.54, -0.1), [width - 0.28, 0.68, 0.74], true);
  plate(
    w,
    id + ".board",
    "console",
    "alloy",
    octagon(f.moved(0, 0.96, 0), x, 0.62, 0.15),
    0.08,
    true,
  );
  const full = c.screenHeight,
    h = 0.96 + full / 2;
  const tilt = [-front[0] * 0.1, full / 2, -front[2] * 0.1] as const;
  const bezel = f.at(0, h, -0.465);
  beam(
    w,
    id + ".hood",
    "frame",
    "frame",
    bezel,
    scale(side, x - 0.06),
    tilt,
    scale(front, 0.083),
    true,
  );
  const glass = shift(bezel, front, 0.091);
  w.panel(
    id + ".display",
    "screen",
    "ink",
    glass,
    scale(side, x - 0.125),
    scale(tilt, 0.85),
    front,
  );
  const cluster = (width - 0.36) / c.bankCount;
  for (let i = 0; i < c.bankCount; i++) {
    const u = (i - (c.bankCount - 1) / 2) * cluster,
      n = id + ".bank." + String(i);
    const light = i % 2 ? "warm" : "blue";
    w.box(
      n + ".panel",
      "panel",
      "ink",
      f.at(u, 0.981, 0.077),
      [cluster - 0.027, 0.044, 0.575],
      false,
      f.yaw,
    );
    const rows = w.lod === 2 ? 1 : w.lod === 1 ? 3 : 6;
    for (let j = 0; j < rows; j++) {
      const y = ((j - (rows - 1) / 2) * 1.25) / rows;
      const centre = shift(shift(shift(glass, side, u), tilt, y), front, 0.014);
      w.panel(
        n + ".trace." + String(j),
        "screen",
        j % 4 ? light : "accent",
        centre,
        scale(side, cluster * (0.13 + (0.2 * ((i * 3 + j * 11) % 7)) / 6)),
        scale(tilt, 0.026),
        front,
      );
    }
    if (w.lod < 2)
      for (let j = 0; j < (w.lod ? 3 : 8); j++) {
        const rx = u + cluster * ((j % 3) - 1) * 0.25;
        w.box(
          n + ".key." + String(j),
          "switch",
          j % 3 ? light : "accent",
          f.at(rx, 1.021, -0.055 + 0.134 * Math.floor(j / 3)),
          [cluster * 0.14, 0.033, 0.062],
          false,
          f.yaw,
        );
      }
  }
}
