import type { Draft, Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Bay } from "./facade";
import type { Brezhnevka } from "./parameters";

export type LandingOrder = Exclude<Brezhnevka["stairWindowOrder"], "auto">;

/** @param d - Seed owner. All floors and both projections of an installed
 * building share the same construction order. Repairs can still vary sash stock.
 * @param p - Physical recipe. Facing weights the choice; it never prohibits an
 * explicitly admitted order (e.g. masonry that was subsequently insulated). */
export function landingOrder(d: Draft, p: Brezhnevka): LandingOrder {
  if (p.stairWindowOrder !== "auto") return p.stairWindowOrder;
  const weight = p.finish === "brick" ? 0.79 : p.finish === "plaster" ? 0.34 : 0.17;
  return d.random("stair.landing.order") < weight ? "split" : "single";
}

/** Build only the stair elevation between the existing entry and roof.
 * @param e - Entrance frontage chart, +outward depth.
 * @param p - Compatible dimensions and material stock.
 * @param b - One full-storey stair bay (never an occupied apartment bay).
 * @param order - A shared precast opening or two masonry-punched reveals. */
export function landingOpening(
  e: Elevation,
  p: Brezhnevka,
  b: Bay,
  order: Exclude<LandingOrder, "legacy">,
): void {
  const { d } = e,
    { owner, id, u, y, w, face: z, inner, role } = b;
  const split = order === "split",
    h = p.storeyHeight,
    width = p.stairLight,
    gap = !p.interior && d.level < 2 && p.finish !== "brick" ? p.jointWidth : 0,
    setback = gap ? p.jointRecess : 0;
  // A skin-to-glass gap and the sill reserve remain even at the lowest
  // admitted landing; no flashing can cross the panel joint below it.
  const base = y + Math.max(gap / 2 + 0.052, p.stairSill),
    head = y + Math.min(h - gap / 2 - 0.052, p.stairSill + p.stairHeight),
    mid = (base + head) / 2,
    span = head - base;
  const panel = id + ".wall",
    reveal = p.reveal + (split ? 0.085 : 0),
    rear = p.interior ? inner : z - (d.level ? setback : reveal + 0.035);
  // An occupied reveal runs all the way through the sandwich panel.
  // Sealed stock alone needs a continuous backing behind the sash.
  if (!p.interior) e.box(owner, panel, "ExteriorWall", role, u, y + h / 2, (inner + rear) / 2, w, h, rear - inner, !!p.interior);
  if (gap) {
    for (const sign of [-1, 1]) {
      e.face(
        panel,
        id + ".joint",
        "PanelJoint",
        "mortar",
        u + (sign * (w - gap / 2)) / 2,
        y + h / 2,
        z - setback + 0.002,
        gap / 2,
        h,
      );
      e.face(
        panel,
        id + ".joint",
        "PanelJoint",
        "mortar",
        u,
        y + h / 2 + (sign * (h - gap / 2)) / 2,
        z - setback + 0.002,
        w - gap,
        gap / 2,
      );
    }
  }
  if (!d.level || p.interior) {
    const t = z - rear;
    for (const sign of [-1, 1])
      e.box(
        owner,
        panel,
        "ExteriorWall",
        role,
        u + (sign * (w - gap + width)) / 4,
        y + h / 2,
        z - t / 2,
        (w - gap - width) / 2,
        h - gap,
        t, !!p.interior,
      );
    e.box(
      owner,
      panel,
      "ExteriorWall",
      role,
      u,
      (base + y + gap / 2) / 2,
      z - t / 2,
      width,
      base - y - gap / 2,
      t, !!p.interior,
    );
    e.box(
      owner,
      panel,
      "ExteriorWall",
      role,
      u,
      (head + y + h - gap / 2) / 2,
      z - t / 2,
      width,
      y + h - gap / 2 - head,
      t, !!p.interior,
    );
  } else if (setback) {
    e.face(owner, panel, "ExteriorWall", role, u, y + h / 2, z, w - gap, h - gap);
  }
  // The split pier joins the backing and facade, not a coloured
  // stripe on a large pane. Exact aperture positions persist in Far.
  const pier = split ? Math.min(0.31, width * 0.27) : 0,
    light = (width - pier) / (split ? 2 : 1);
  if (split) {
    if (!d.level || p.interior)
      e.box(panel, id + ".pier", "WallPier", role, u, mid, (rear + z) / 2, pier, span, z - rear);
    else e.face(panel, id + ".pier", "WallPier", role, u, mid, z + 0.004, pier, span);
  }

  const gz = z + (d.level && !p.interior ? 0.012 : -reveal);
  for (const sign of split ? [-1, 1] : [0]) {
    const win = id + (sign > 0 ? ".right-light" : ".window"),
      x = u + (sign * (pier + light)) / 2,
      rail = Math.min(p.frame, light * 0.2);
    d.group(win, "Window", e.at(x, mid, gz), panel, "landing");
    if (d.level && !p.interior) e.face(win, win + ".pane", "WindowPane", "glass", x, mid, gz, light, span);
    else e.box(win, win + ".pane", "WindowPane", "glass", x, mid, gz, light, span, 0.012, !!p.interior);

    const frame: Finish = d.random(win + ".replacement") < p.replacement ? "trim" : "wood";
    const bar = (label: string, a: number, b: number, width: number, height: number) => {
      if (d.level) e.face(win, win + label, "WindowFrame", frame, a, b, gz + 0.012, width, height);
      else e.box(win, win + label, "WindowFrame", frame, a, b, gz + 0.021, width, height, 0.058);
    };
    for (const side of [-1, 1]) {
      bar(".frame", x + (side * (light - rail)) / 2, mid, rail, span);
      bar(".frame", x, mid + (side * (span - rail)) / 2, light - 2 * rail, rail);
    }
    // Factory frame: a horizontal operable upper light over the landing
    // sash, not a full-height mullion that reads as two masonry holes.
    if (!split) bar(".transom", x, mid + span * 0.18, light - 2 * rail, rail);
    // Each flashing interlocks with the solid spandrel. There is no new
    // material or projection farther out than the old 84 mm sill.
    if (d.level < 2) {
      const out = z + (split ? 0.071 : 0.084);
      const back = d.level ? z - setback : gz - 0.012;
      const thick = split ? 0.028 : 0.044;
      const extension = Math.min(
        0.09,
        pier * 0.2 + 0.032,
        Math.max(0, w - width - 2 * p.coreStripe - 0.016),
      );
      e.box(
        win,
        win + ".sill",
        "WindowSill",
        split ? "metal" : "floor",
        x,
        base - thick / 2 + 0.004,
        (out + back) / 2,
        light + extension,
        thick,
        out - back,
      );
    }
  }
}
