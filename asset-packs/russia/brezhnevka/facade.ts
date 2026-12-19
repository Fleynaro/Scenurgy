import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Brezhnevka } from "./parameters";

/** All coordinates are metres in the current elevation chart. The wall foot
 * owns the entire bay down to the structural core. It is not a room shell. */
export interface Bay {
  /** Owner, address and low-level stock of the *panel*, not the sash. */
  readonly owner: string;
  readonly id: string;
  readonly role: Finish;
  /** Module centre, base and width. */ readonly u: number;
  readonly y: number;
  readonly w: number;
  /** Depth of wall face and rear bearing in a shared outward frame. */
  readonly face: number;
  readonly inner: number;
  /** Discrete visible condition of this opening. */ readonly kind:
    | "window"
    | "stair"
    | "shop"
    | "balcony"
    | "blank"
    | "end";
}

/** @param e - Local facade frame. @param b - Occupied native bay.
 * @param h - Unaltered storey height. @param span - Clear aperture width. @param sill - Bottom of the glass.
 * @param head - Top of the glass. @param reveal - Pane setback from facade, metres.
 * Keep the original panel outer plane and close all four inside returns.
 * The conventional solid backing behind the pane remains a separate member. */
function streetReveal(e: Elevation, b: Bay, h: number, span: number, sill: number, head: number, reveal: number) {
  const panel = b.id + ".wall", key = panel + ".street";
  const { u, w, face: z, role, y } = b;
  // The actual upper panel bound comes from the same unaltered storey height
  // as the aperture. Each front segment sits in the original facade plane.
  const side = (w - span) / 2, inner = z - reveal;
  for (const sign of [-1, 1]) {
    e.face(panel, key + ".surround", "ExteriorWall", role,
      u + sign * (span + side) / 2, y + h / 2, z, side, h);
    const x = u + sign * span / 2;
    e.d.face(key + ".jamb" + String(sign), "ExteriorWall", role,
      [-sign * e.nz, 0, sign * e.nx],
      [e.at(x, sill, z), e.at(x, sill, inner), e.at(x, head, inner), e.at(x, head, z)],
      { parent: panel });
  }
  for (const [at, end, normal] of [[y, sill, 1], [head, y + h, -1]] as const) {
    const cut = normal > 0 ? end : at;
    e.face(panel, key + ".surround", "ExteriorWall", role,
      u, (at + end) / 2, z, span, end - at);
    e.d.face(key + (normal > 0 ? ".sill" : ".head"), "ExteriorWall", role, [0, normal, 0],
      [e.at(u - span / 2, cut, z), e.at(u + span / 2, cut, z),
        e.at(u + span / 2, cut, inner), e.at(u - span / 2, cut, inner)],
      { parent: panel });
  }
}

/** @param e - Wall basis, +Z towards the observer.
 * @param p - Admitted physical dimensions. @param b - One full-storey panel.
 * @param localStreet - Select existing street-visible windows for the compact reveal.
 * Joints are recesses in the wall, not painted shading. The common backing
 * reaches the inside of the reveal; four jamb/spandrel pieces surround a
 * real recessed pane. Only lower LODs collapse that construction to a skin. */
export function opening(e: Elevation, p: Brezhnevka, b: Bay, localStreet = false) {
  const { d } = e,
    { owner, id, u, y, w, face: z, inner, role, kind } = b;
  const h = p.storeyHeight,
    stair = kind === "stair",
    shop = kind === "shop",
    door = kind === "balcony",
    end = kind === "end" || kind === "blank";
  // Sealant in the chamfer between adjacent precast panels is continuous
  // under all four edges. Brickwork instead carries its own metre-scale bond.
  const seams = (end ? p.endFinish : p.finish) !== "brick" && (!end || p.jointColumns > 0);
  const gap = !p.interior && d.level < 2 && seams ? p.jointWidth : 0;
  const setback = gap ? p.jointRecess : 0;
  const width = shop
    ? w - 0.36
    : stair
      ? p.stairLight
      : Math.min(w - 0.48, p.opening + (door ? 0.21 : 0));
  const bottom = shop ? 0.36 : stair ? p.stairSill : door ? 0.13 : p.sill;
  const height = shop
    ? h - 0.74
    : stair
      ? p.stairHeight
      : door
        ? p.sill + p.height - bottom
        : p.height;
  const x = u,
    cy = y + bottom + height / 2;
  const panel = id + ".wall";
  const recessedStreet = localStreet && d.level === 2 && (kind === "window" || kind === "shop");
  // Extend the core only to the inner edge of the jambed opening, never
  // through the glass itself. The backing is intentionally uninhabitable.
  const rear = (d.level && !recessedStreet) || kind === "blank" ? z - setback : z - p.reveal - 0.035;
  // An occupied reveal runs all the way through the sandwich panel.
  // Sealed stock alone needs a continuous backing behind the sash.
  if (!p.interior || kind === "blank") e.box(owner, panel, "ExteriorWall", role, u, y + h / 2, (inner + rear) / 2, w, h, rear - inner, !!p.interior);
  if (gap) {
    // Vertical and horizontal joints belong to the panel they bound. Keeping
    // a thin seal, rather than open cracks, prevents light leaks at corners.
    const at = z - setback + 0.002;
    for (const s of [-1, 1]) {
      e.face(
        panel,
        id + ".joint",
        "PanelJoint",
        "mortar",
        u + (s * (w - gap / 2)) / 2,
        y + h / 2,
        at,
        gap / 2,
        h,
      );
      e.face(
        panel,
        id + ".joint",
        "PanelJoint",
        "mortar",
        u,
        y + h / 2 + (s * (h - gap / 2)) / 2,
        at,
        w - gap,
        gap / 2,
      );
    }
  }
  if (kind === "blank") {
    if (setback)
      e.box(
        owner,
        panel,
        "ExteriorWall",
        role,
        u,
        y + h / 2,
        z - setback / 2,
        w - gap,
        h - gap,
        setback,
      );
    return;
  }
  // The narrow stairwell lights sit at half-landings, not on the exact
  // apartment sill line. Keep their lower edge within this structural panel.
  const base = Math.max(y + gap / 2 + 0.052, y + bottom),
    head = Math.min(y + h - gap / 2 - 0.052, cy + height / 2);
  const mid = (base + head) / 2,
    span = head - base;
  if (d.level === 0 || p.interior) {
    const cut = z - (p.interior ? inner : rear);
    for (const s of [-1, 1])
      e.box(
        owner,
        panel,
        "ExteriorWall",
        role,
        u + (s * (w - gap + width)) / 4,
        y + h / 2,
        z - cut / 2,
        (w - gap - width) / 2,
        h - gap,
        cut, !!p.interior,
      );
    e.box(
      owner,
      panel,
      "ExteriorWall",
      role,
      u,
      (base + y + gap / 2) / 2,
      z - cut / 2,
      width,
      base - y - gap / 2,
      cut, !!p.interior,
    );
    e.box(
      owner,
      panel,
      "ExteriorWall",
      role,
      u,
      (head + y + h - gap / 2) / 2,
      z - cut / 2,
      width,
      y + h - gap / 2 - head,
      cut, !!p.interior,
    );
  } else if (recessedStreet) streetReveal(e, b, h, width, base, head, p.reveal);
  else if (setback) e.face(owner, panel, "ExteriorWall", role, x, y + h / 2, z, w - gap, h - gap);
  const win = id + ".window",
    gz = z + (d.level && !recessedStreet && !p.interior ? 0.012 : -p.reveal);
  d.group(
    win,
    shop ? "ShopWindow" : "Window",
    e.at(x, mid, gz),
    panel,
    stair ? "landing" : undefined,
  );
  if (!d.level || p.interior) e.box(win, win + ".pane", "WindowPane", "glass", x, mid, gz, width, span, 0.012, !!p.interior);
  else e.face(win, win + ".pane", "WindowPane", "glass", x, mid, gz, width, span);
  // PVC and older timber are legible around the lights even at city
  // scale. Keep their narrow contours; only concealed leaf edges can go.
  const fresh = shop || d.random(win + ".replacement") < p.replacement;
  const frame: Finish = fresh ? "trim" : "wood",
    r = p.frame;
  // Adjacent profiles of a welded frame share one part; operable cross bars,
  // the flashing and glass have their own picks regardless of draw batches.
  function bar(key: string, cx: number, yy: number, breadth: number, rise: number) {
    if (d.level)
      e.face(win, win + "." + key, "WindowFrame", frame, cx, yy, gz + 0.012, breadth, rise);
    else
      e.box(win, win + "." + key, "WindowFrame", frame, cx, yy, gz + 0.018, breadth, rise, 0.064);
  }
  const n = shop ? p.shopLights : !stair && d.random(win + ".triple") < p.triples ? 3 : 2;
  const fraction = n === 2 ? p.narrowLight : 1 / n;
  for (let k = 1; k < n; k++) bar("mullions", x + (fraction * k - 0.5) * width, mid, r, span);
  if (d.level === 2 && door) return;
  for (const s of [-1, 1]) {
    bar("frame", x + (s * (width - r)) / 2, mid, r, span);
    bar("frame", x, mid + (s * (span - r)) / 2, width - 2 * r, r);
  }
  if (d.level) return;
  if (stair || shop || d.random(win + ".vent") < p.transoms) {
    const length = (stair || shop ? 1 : fraction) * width;
    bar("transom", x + (length - width) / 2, mid + 0.213 * span, length, r * 0.78);
  }
  // A full-height balcony opening includes the short opaque kick panel of
  // the balcony door. This is separate from the enclosing tenant glazing.
  if (door)
    e.box(
      win,
      win + ".kick",
      "DoorPanel",
      frame,
      x - ((1 - fraction) * width) / 2,
      base + 0.27,
      gz + 0.028,
      width * fraction,
      0.54,
      0.052,
    );
  e.box(
    win,
    win + ".sill",
    "WindowSill",
    "metal",
    x,
    base - 0.018,
    (gz + z + 0.084) / 2,
    width + 0.105,
    0.036,
    z + 0.084 - gz,
  );
  if (d.random(id + ".runoff") < p.grime && !door && !shop && base - y > 0.38) {
    // Deposited mineral pigment below each drain. Geometry varies in length
    // without an authored light direction, shadow mask or per-window texture.
    for (const s of [-1, 1]) {
      const a = d.random(id + ".stain" + String(s)),
        length = (base - y - 0.12) * (0.1 + a * 0.86);
      e.face(
        panel,
        id + ".runoff",
        "Runoff",
        "worn",
        u + s * width * 0.43,
        base - 0.036 - length / 2,
        z + 0.003,
        0.03 + 0.105 * a,
        length,
      );
    }
  }
}

/** @param e - Frontage frame. @param p - Block-level alteration frequency.
 * @param b - Window station. Condensers occupy only the spandrel below
 * a normal window and never float next to a projecting loggia or side return. */
export function condenser(e: Elevation, p: Brezhnevka, b: Bay) {
  const { d } = e,
    station = b.id + ".ac";
  if (d.level || d.random(station) >= p.cooling) return;
  const x = b.u + (d.random(station + ".side") < 0.5 ? -1 : 1) * b.w * 0.27,
    y = b.y + p.sill * 0.48,
    z = b.face;
  e.box(b.id + ".wall", station, "Condenser", "trim", x, y, z + 0.19, 0.731, 0.446, 0.38);
  // Combined set of protective slats across the fan opening. One stock slot
  // covers the stamped grille, with its darker metal interior a separate hit.
  e.box(
    station,
    station + ".intake",
    "VentilationSlot",
    "rail",
    x - 0.084,
    y,
    z + 0.387,
    0.465,
    0.338,
    0.017,
  );
  for (let i = -4; i <= 4; i++)
    e.box(
      station,
      station + ".grille",
      "Louvre",
      "metal",
      x - 0.084,
      y + i * 0.038,
      z + 0.404,
      0.475,
      0.017,
      0.024,
    );
}
