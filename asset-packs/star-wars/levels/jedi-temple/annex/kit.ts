import type { Socket } from "@scenurgy/levels-pack";
import { passageAttachment } from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import {
  controls,
  type HallControls,
  type Ranges,
  type Domain,
  type Numeric,
  type shared,
} from "../halls/controls";
import type { Coat } from "../halls/identity";
import { arch } from "../halls/kit/masonry";
import { Piece, Stock, sides } from "../halls/kit/stock";
export { Piece, Stock, sides };
export { seal } from "../halls/kit/seal";

/** Annex palette: cool ceramic panels, a warm white optical diffuser, a dark
 * insert and a second light circuit. RGB values are editable paint samples,
 * NOT original map pixels. The structural dimensions are in metres. */
export function profile<T extends Ranges & Record<"width" | "depth" | "height", Domain>>(
  ranges: T,
  paints: Partial<Numeric<typeof shared>> = {},
  through = false,
) {
  const base = controls(ranges, {
    wall: 0xb5bccb,
    trim: 0xc5cddf,
    stone: 0x313c4b,
    floor: 0x888da1,
    inlay: 0x475c79,
    softLight: 0xfaf9ff,
    coolLight: 0x548dff,
    glass: 0x5897c9,
    opacity: 0.22,
    grain: 0.09,
    polish: 0.61,
    emission: 1.25,
    ...paints,
  });
  // The hall profile supplies validation for every inspector field; the
  // initial end treatment alone differs between a chamber and through-run.
  const defaults = base.resolve({ rearExit: through, nightSky: false } as Partial<
    typeof base.defaults
  >);
  return {
    ...base,
    defaults,
    resolve: (edits: Partial<typeof defaults> = {}) => base.resolve({ ...defaults, ...edits }),
  };
}

/** Annular horizontal sector with optional riser and contact. Angles run from
 * +X towards +Z. A forced fixed cell count is used on physical steps, so the
 * actual walking boundary does not shift with render tessellation. */
export function arc(
  p: Piece,
  coat: Coat,
  inner: number,
  outer: number,
  y: number,
  start = 0,
  sweep = Math.PI * 2,
  n = p.steps(52, 30, 18),
  bottom?: number,
) {
  const radial = (r: number, t: number, h = y): Vec3 => [r * Math.cos(t), h, r * Math.sin(t)];
  for (let i = 0; i < n; i++) {
    const a = start + (sweep * i) / n,
      b = start + (sweep * (i + 1)) / n;
    const u = radial(inner, a),
      v = radial(inner, b),
      q = radial(outer, a),
      r = radial(outer, b);
    if (!inner) p.face(coat, u, r, q);
    else p.face(coat, u, v, r, q, bottom === undefined ? "skin" : "solid");
    if (bottom === undefined) continue;
    p.face(coat, u, radial(inner, a, bottom), radial(inner, b, bottom), v, "solid");
    p.face(coat, q, r, radial(outer, b, bottom), radial(outer, a, bottom), "solid");
    if (!i) p.face(coat, u, q, radial(outer, a, bottom), radial(inner, a, bottom), "solid");
    if (i === n - 1)
      p.face(coat, v, radial(inner, b, bottom), radial(outer, b, bottom), r, "solid");
  }
}

/** XY diffuser with elliptical caps, using only the visible face. The
 * extrema y0 and y1 include both caps. In-plane width = 2r. */
export function strip(
  p: Piece,
  coat: Coat,
  x: number,
  y0: number,
  y1: number,
  r: number,
  z: number,
) {
  const steps = p.steps(10, 6, 3);
  p.rect(coat, x - r, x + r, y0 + r, y1 - r, z);
  for (const s of sides) {
    const y = s === 1 ? y1 - r : y0 + r;
    const pt = (i: number): Vec3 => [
      x + r * Math.cos((i * Math.PI) / steps),
      y + s * r * Math.sin((i * Math.PI) / steps),
      z,
    ];
    for (let i = 0; i < steps; i++) p.face(coat, [x, y, z], pt(i), pt(i + 1));
  }
}

/** Tiny repeating telemetry on an XY panel. Dark surround, ruled readout,
 * hot status switches and their keys have different surface identities.
 * The high-frequency chart lines belong to the screen, never the bezel. */
export function display(p: Piece, w: number, h: number, z = 0) {
  const glass = p.child("chart", "screen");
  p.rect("ink", -w / 2, w / 2, 0, h, z);
  glass.rect("inset", -0.46 * w, 0.46 * w, 0.11 * h, 0.9 * h, z + 0.003);
  const n = p.steps(18, 9, 3);
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const level = 0.51 + 0.28 * Math.sin(i * 4.1) + 0.07 * Math.cos(i * 2.3);
    glass.rect(
      i % 4 ? "data" : "cool",
      w * (u * 0.86 - 0.43),
      w * (u * 0.86 - 0.43 + 0.56 / n),
      h * 0.18,
      h * level,
      z + 0.006,
    );
  }
  if (p.w.lod < 2)
    for (let i = 0; i < 3; i++)
      p.child("key" + String(i), "key").rect(
        i ? "light" : "signal",
        w * (i * 0.1 - 0.44),
        w * (i * 0.1 - 0.39),
        h * 0.73,
        h * 0.82,
        z + 0.009,
      );
}

/** Wall datum is its OUTSIDE face. Locally +Z goes into the room. Split
 * the physical wall at the native aperture, including at a turned exit.
 * A closed leaf is deliberately not advertised as a passage. */
export function portal(
  w: Stock,
  sockets: Socket[],
  key: string,
  at: Vec3,
  yaw: number,
  span: number,
  h: number,
  open: boolean,
  square = false,
) {
  const c = w.c,
    b = c.portalWidth / 2,
    t = c.portalHeight,
    x = span / 2;
  const p = w.room.child(key, "wall", at, yaw, Math.cos(yaw) < -0.9 || Math.sin(yaw) < -0.9);
  if (open) {
    const socket: Socket = {
      via: key,
      at,
      yaw: Math.atan2(-Math.cos(yaw), -Math.sin(yaw)),
      width: 2 * b,
      height: t,
      profile: "square",
    };
    sockets.push(socket);
    w.attachments.push(passageAttachment("hall", "hall." + key, socket));
  }
  const opening = p.child("opening", open ? "port" : "door");
  // A bevel can sit in front of the opening, never below its lintel. Keep
  // a conservative 0.25-m rise even on the shortest permitted wall.
  const rise = Math.min(0.49, h - t - 0.21);
  const crest = opening.child("crest", "lintel", [0, t, 0.244]);
  p.box("wall", -x, x, t, h, 0, 0.23, "solid");
  if (!square) {
    arch(crest, "trim", b, rise, 0.15, 0.15);
    const n = crest.steps(20, 12, 6);
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * i) / n,
        k = (Math.PI * (i + 1)) / n;
      // Fill the semicircle so the two leaves read as a single rounded
      // doorway. Open sockets keep a rectangular, flat-headed clear void.
      crest.face(
        "inset",
        [0, 0, 0.002],
        [b * Math.cos(a), rise * Math.sin(a), 0.002],
        [b * Math.cos(k), rise * Math.sin(k), 0.002],
      );
    }
  } else crest.box("trim", -b - 0.16, b + 0.16, 0, 0.16, 0, 0.16);
  for (const s of sides) {
    const jamb = opening.child("jamb" + String(s), "jamb", [s * b, 0, 0]);
    p.box("wall", s < 0 ? -x : b, s < 0 ? -b : x, 0, t, 0, 0.23, "solid");
    jamb.box("trim", s < 0 ? -0.15 : 0, s < 0 ? 0 : 0.15, 0, t, 0.23, 0.394, "solid");
    if (!open) {
      const leaf = opening.child("leaf" + String(s), "panel", [(s * b) / 2, 0, 0]);
      leaf.box("alloy", -b / 2, b / 2, 0, t, 0.08, 0.236, "solid");
      leaf.rect("inset", -0.31 * b, 0.31 * b, 0.23 * t, 0.77 * t, 0.24);
      leaf.rect("ink", -s * b * 0.445 - 0.018, -s * b * 0.445 + 0.018, 0, t, 0.245);
      if (w.lod < 2)
        for (let i = 0; i < 9; i++)
          leaf.rect(
            "trim",
            -s * b * 0.445 - 0.024,
            -s * b * 0.445 + 0.024,
            0.16 + i * t * 0.1,
            0.19 + i * t * 0.1,
            0.248,
          );
    }
    const keypad = jamb.child("keypad", "console", [s * 0.23, 1.13, 0.25]);
    keypad.box("ink", -0.074, 0.074, 0, 0.35, -0.02, 0.041);
    for (let i = 0; i < 3; i++)
      keypad
        .child("light" + String(i), "key")
        .rect(i ? "light" : "cool", -0.038, 0.038, 0.05 + i * 0.1, 0.106 + i * 0.1, 0.046);
    // Fluted infills beside the door are independent of the floor width.
    // Very narrow side openings only have room for their jambs.
    if (x - b > 0.76 && !square) {
      const flute = jamb.child("grille", "frame", [s * 0.52, 0, 0.237]);
      strip(flute, "ink", 0, 0.39, t + rise, 0.12, 0.005);
      strip(flute.child("lamp", "lamp"), "light", 0, 0.43, t + rise - 0.04, 0.073, 0.01);
      const count = Math.max(
        0,
        Math.floor(Math.min(1.3, x - b - 0.77) / flute.steps(0.071, 0.12, 0.19)),
      );
      for (let i = 0; i < count; i++) {
        const f = (i + 0.3) / count,
          m = s * (0.2 + f * Math.min(1.3, x - b - 0.77)),
          d = 0.3 + 0.95 * (1 - Math.sqrt(1 - f * f));
        flute
          .child("rib" + String(i), "flute")
          .rect("inset", m - 0.02, m + 0.02, d, t + rise - d + 0.16, 0.009);
      }
    }
  }
  return p;
}

/** Stock room shell; the rear threshold may legitimately be *lower*
 * than the entry landing. The caller owns the pavement and any stairs. */
export function walls(w: Stock, base = 0, back = 0, backPanel = false) {
  const c = w.c,
    x = c.width / 2,
    z = c.depth / 2;
  const sockets: Socket[] = [];
  portal(w, sockets, "front", [0, 0, -z], 0, c.width, c.height, true);
  if (backPanel && !c.rearExit)
    w.room
      .child("back", "wall", [0, 0, 0], 0, true)
      .box("wall", -x, x, back, c.height, z - 0.23, z, "solid");
  else portal(w, sockets, "back", [0, back, z], Math.PI, c.width, c.height - back, c.rearExit);
  for (const s of sides) {
    if (base < (s < 0 ? 0 : back))
      w.room
        .child("skirt" + String(s), "wall")
        .box(
          "wall",
          -x,
          x,
          base,
          s < 0 ? 0 : back,
          s < 0 ? -z : z - 0.23,
          s < 0 ? -z + 0.23 : z,
          "solid",
        );
    w.room
      .child("side" + String(s), "wall", [s * x, 0, 0], (-s * Math.PI) / 2, s > 0)
      .box("wall", 0.23 - z, z - 0.23, base, c.height, 0, 0.23, "solid");
  }
  w.room
    .child("roof", "roof", [0, c.height, 0], 0, true)
    .box("trim", -x, x, 0, 0.2, -z, z, "solid");
  return sockets;
}

/** Stair from y=0 down local +Z. Sliding the origin onto a side of a
 * gallery reuses the identical measured step profile for a side flight. */
export function descent(p: Piece, half: number, drop: number, run: number, n: number) {
  for (let i = 0; i < n; i++) {
    const z = (i * run) / n,
      y = (-drop * i) / n,
      step = p.child("step" + String(i), "riser", [0, y, z]);
    step.box("inset", -half, half, -drop - y, 0, 0, run / n, "solid");
    if (p.w.lod < 2)
      step.child("lip", "inlay").tile("trim", -half, half, run / n - 0.038, run / n, 0.003);
  }
}
/** Shared bounds for numerical layout data. */
export type AnnexShell = HallControls;
