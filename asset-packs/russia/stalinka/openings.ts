import { bookGate } from "@scenurgy/buildings-pack/architecture";
import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Stalinka } from "./parameters";
import { courses, head } from "./relief";

/** A single cut in the oriented elevation. Width is clear of reveals; bay is
 * the distance to the next opening axis. All lengths are metres. */
interface Opening {
  readonly parent: string;
  readonly id: string;
  readonly u: number;
  readonly y: number;
  readonly bay: number;
  readonly h: number;
  readonly z: number;
  readonly wall: Finish;
  readonly f: number;
}
/** @param e - Local wall. @param p - Admitted recipe.
 * @param o - Storey cell. @param w - Opening span. @param h - Glazed/leaf height.
 * @param sill - Relative height of opening. @param splay - Depth of splayed
 * projecting bay. @param entry - Preserve recess even at far range when the
 * leaves open. Axial elevations share closed corners, so no actual apartment
 * geometry is visible through the glazing. */
function surround(
  e: Elevation,
  p: Pick<Stalinka, "joint" | "courses" | "crossJoints" | "rusticated" | "interior">,
  o: Opening,
  w: number,
  h: number,
  sill: number,
  splay: number,
  entry = false,
) {
  const { parent, id, u, y, bay, h: H, z, wall, f } = o,
    side = (bay - w) / 2,
    finish = id + ".face",
    depth = 0.28 + z;
  const strip = (x: number, l: number, cy: number, b: number) => {
    if (b < 0.0001) return;
    if (e.d.level === 2 && z === 0 && !p.interior) e.face(parent, finish, "ExteriorWall", wall, x, cy, z, l, b);
    else e.box(parent, finish, "ExteriorWall", wall, x, cy, z - depth / 2, l, b, depth, !!p.interior);
  };
  if (e.d.level && !entry && !p.interior) strip(u, bay, y + H / 2, H);
  else {
    for (const s of [-1, 1]) strip(u + (s * (w + side)) / 2, side, y + H / 2, H);
    strip(u, w, y + sill / 2, sill);
    strip(u, w, y + (H + sill + h) / 2, H - sill - h);
  }
  if (f < p.rusticated) courses(e, p, parent, id + ".bond", u, y, z, bay, H, w, sill, h);
  if (!splay) return;
  // The window stack is an extruded trapezoid, not disconnected flat
  // appliqués. Its caps and both chamfered returns reach the wall datum.
  const outer = w + 0.45,
    root = Math.min(bay - 0.06, outer + 0.79),
    r = outer / 2,
    q = root / 2;
  for (const sign of [-1, 1]) {
    const line = (v: number, t: number) => e.at(u + sign * v, t, z + (v === r ? splay : 0));
    e.d.face(
      id + ".cheek" + String(sign),
      "Spandrel",
      wall,
      [e.nx, 0, e.nz],
      [line(q, y), line(r, y), line(r, y + H), line(q, y + H)],
      { parent },
    );
    const cy = sign === 1 ? y + H : y;
    e.d.face(
      id + ".cap" + String(sign),
      "Spandrel",
      "stone",
      [0, sign, 0],
      [
        e.at(u - q, cy, z),
        e.at(u + q, cy, z),
        e.at(u + r, cy, z + splay),
        e.at(u - r, cy, z + splay),
      ],
      { parent },
    );
    if (!e.d.level || p.interior)
      e.box(
        parent,
        finish,
        "ExteriorWall",
        wall,
        u + sign * (r - 0.1125),
        y + H / 2,
        z + splay / 2,
        0.225,
        H,
        splay,
      );
  }
  if (e.d.level && !p.interior) e.face(parent, finish, "ExteriorWall", wall, u, y + H / 2, z + splay, outer, H);
  else {
    e.box(parent, finish, "ExteriorWall", wall, u, y + sill / 2, z + splay / 2, w, sill, splay);
    e.box(
      parent,
      finish,
      "ExteriorWall",
      wall,
      u,
      y + (H + sill + h) / 2,
      z + splay / 2,
      w,
      H - sill - h,
      splay,
    );
  }
}

/** A double-door portal has one local actuator and two opposed hinges.
 * @param e - Street wall. @param p - Entry controls. @param o - Selected centre bay.
 * The shell backs the opening with solid stock. Occupancy keeps the
 * path clear of the paired leaves and reserves the actual threshold. */
export function portal(
  e: Elevation,
  p: Pick<
    Stalinka,
    | "joint"
    | "courses"
    | "crossJoints"
    | "rusticated"
    | "interior"
    | "doorWidth"
    | "doorHeight"
    | "jamb"
    | "arch"
    | "plinth"
    | "landing"
    | "step"
    | "tread"
  >,
  o: Opening,
) {
  const { parent, u, y, z } = o,
    { d } = e,
    id = o.id + ".portal",
    w = p.doorWidth,
    h = Math.min(p.doorHeight, o.h - 0.53),
    j = Math.min(p.jamb, (o.bay - w) / 2 - 0.05),
    rise = Math.min(p.arch, o.h - h - 0.35),
    m = z + 0.026;
  surround(e, p, o, w, h, 0, 0, true);
  d.group(id, "Entrance", e.at(u, y, z), parent);
  const leaves = p.interior && !d.interactive ? [] : ([-1, 1] as const).map((s) => {
    const from = d.shapes.length,
      leaf = id + (s < 0 ? ".left" : ".right"),
      x = u + (s * w) / 4,
      t = h / 2,
      pivot = e.at(u + (s * w) / 2, y, m);
    e.box(id, leaf, "EntranceDoor", "dark", x, y + t, m, w / 2 - 0.01, h, 0.068);
    if (!d.level) {
      e.box(
        id,
        leaf + ".handle",
        "DoorHandle",
        "metal",
        u + s * 0.113,
        y + 1.08,
        m + 0.068,
        0.04,
        0.34,
        0.07,
      );
      for (let i = 0; i < 2; i++)
        e.box(
          id,
          leaf + ".panel" + String(i),
          "DoorPanel",
          "wood",
          x,
          y + (i + 0.5) * t,
          m + 0.05,
          w / 2 - 0.21,
          t - 0.19,
          0.04,
        );
    }
    const parts = new Set(d.shapes.slice(from).map((s) => s.id));
    return { from, pivot, radians: s * (p.interior ? Math.PI/2 : 1.4), parts };
  });
  bookGate(d, [id], "Open " + id, p.interior ? 1 : 0, leaves);
  for (const s of [-1, 1]) {
    const x = u + (s * (w + j)) / 2,
      name = id + (s < 0 ? ".jambL" : ".jambR");
    e.box(id, name, "DoorJamb", "stone", x, y + h / 2, z + 0.12, j, h, 0.24);
    if (!d.level)
      e.box(id, name + ".cap", "Capital", "light", x, y + h - 0.09, z + 0.146, j + 0.1, 0.18, 0.31);
  }
  e.box(id, id + ".lintel", "DoorLintel", "metal", u, y + h + 0.04, z + 0.105, w, 0.08, 0.18);
  head(e, id + ".arch", id, u, y + h + 0.075, z + 0.13, w + j, rise, 1, j, "tile");
  if (!d.level && rise > 0.14) {
    for (let k = 1; k < 6; k++) {
      const a = (k * Math.PI) / 6;
      d.beam(
        id + ".fan",
        "FanlightBar",
        "metal",
        e.at(u, y + h + 0.075, z + 0.153),
        e.at(u + (Math.cos(a) * w) / 2, y + h + 0.075 + Math.sin(a) * rise, z + 0.153),
        0.031,
        0.036,
        { parent: id },
      );
    }
  }
  const width = Math.min(o.bay - 0.09, w + 2 * j + 0.31),
    n = Math.ceil(p.plinth / p.step);
  e.box(
    id,
    id + ".stoop",
    "StairLanding",
    "floor",
    u,
    p.plinth / 2,
    (p.landing + z) / 2,
    width,
    p.plinth,
    p.landing + z,
    true,
  );
  for (let i = 1; i < n; i++) {
    const a = p.plinth * (1 - i / n);
    e.box(
      id,
      id + ".step" + String(i),
      "StairTread",
      "floor",
      u,
      a / 2,
      z + p.landing + (i - 0.5) * p.tread,
      width,
      a,
      p.tread,
      true,
    );
  }
}

/** @param e - Elevation. @param p - Opening and wear controls.
 * @param o - Cell. @param shop - Wide multi-light retail window.
 * @param door - A full-height light onto a balcony, not a climb through a sill.
 * @param hood - Apply a raked or curved sandrik. @param splay - Projected bay depth. */
export function windowBay(
  e: Elevation,
  p: Stalinka,
  o: Opening,
  shop: boolean,
  door: boolean,
  hood: boolean,
  splay: number,
) {
  const { u, y, bay, h: H, parent } = o,
    { d } = e,
    id = o.id + ".window",
    z = o.z + splay,
    sill = door ? 0.07 : shop ? 0.29 : Math.min(p.sill, H - 2),
    // Clip the optional crown before the opening. A low storey may safely
    // omit the pediment; it must never intrude into the next window.
    top = shop ? H - 0.49 : Math.min(p.sill + p.openingHeight, H - 0.42),
    w = Math.min(
      bay - (splay ? 0.68 : 0.46),
      shop ? bay * p.shopWidth : p.openingWidth + (door ? 0.29 : 0),
    ),
    h = top - sill,
    cy = y + (top + sill) / 2,
    pane = d.level === 0 || p.interior ? z - p.reveal : z + 0.018,
    frame = d.random(id + ".paint") < p.replacement ? "trim" : "wood";
  surround(e, p, o, w, h, sill, splay);
  d.group(id, shop ? "ShopWindow" : "Window", e.at(u, cy, pane), parent);
  if (!d.level || p.interior) e.box(id, id + ".pane", "WindowPane", "glass", u, cy, pane, w, h, 0.016,!!p.interior);
  else e.face(id, id + ".pane", "WindowPane", "glass", u, cy, pane, w, h);
  const n = shop ? p.shopLights : !door && d.random(id + ".lights") < p.triple ? 3 : 2,
    f = p.frame;
  // Keep each frame as one assembled part; a moving door, sill or glazing
  // never shares this interval. Coarse lights retain the aperture identity.
  const rail = (x: number, t: number, a: number, b: number) => {
    if (!d.level) e.box(id, id + ".frame", "WindowFrame", frame, x, t, pane + 0.027, a, b, 0.07);
    else e.face(id, id + ".frame", "WindowFrame", frame, x, t, pane + 0.022, a, b);
  };
  for (let i = 1; i < n; i++) rail(u + w * (i / n - 0.5), cy, f, h);
  if (d.level === 2 && door) return;
  for (const s of [-1, 1]) {
    rail(u + (s * (w - f)) / 2, cy, f, h);
    rail(u, cy + (s * (h - f)) / 2, w - 2 * f, f);
  }
  if (shop || d.random(id + ".fan") < p.fanlights) rail(u, y + top - h * p.transom, w, f);
  if (d.level === 2) return;
  if (!d.level) {
    if (door)
      e.box(
        id,
        id + ".panel",
        "DoorPanel",
        frame,
        u + w / 4,
        y + sill + 0.27,
        pane + 0.044,
        w / 2 - 0.04,
        0.54,
        0.056,
      );
    e.box(
      id,
      id + ".sill",
      "WindowSill",
      "stone",
      u,
      y + sill - 0.034,
      (z + 0.13 + pane) / 2,
      w + 0.14,
      0.068,
      z + 0.13 - pane,
    );
  }
  const trim = p.surround;
  if (trim > 0) {
    for (const s of [-1, 1])
      e.box(
        id,
        id + ".jamb",
        "RevealTrim",
        "light",
        u + (s * (w + trim)) / 2,
        cy,
        z + 0.036,
        trim,
        h,
        0.088,
      );
    e.box(
      id,
      id + ".head",
      "Lintel",
      "light",
      u,
      y + top + trim / 2,
      z + 0.046,
      w + 2 * trim,
      trim,
      0.108,
    );
  }
  if (hood) {
    const lip = y + top + trim + 0.077,
      rise = Math.max(0, Math.min(p.hoodRise, y + H - lip - 0.21));
    head(
      e,
      id + ".hood",
      id,
      u,
      lip,
      z + 0.09,
      Math.min(bay - 0.15, w + 0.46),
      rise,
      p.hoodRound,
      0.097,
      "stone",
    );
    if (!d.level && p.keystone > 0)
      e.box(
        id,
        id + ".key",
        "Keystone",
        "light",
        u,
        lip + 0.04,
        z + 0.175,
        0.2,
        0.2 + 0.12 * p.keystone,
        0.16 * p.keystone,
      );
  }
}
