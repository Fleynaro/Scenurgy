import { recessedPanel } from "./recess";
import { walkUpPorch } from "./site";
import { bookGate } from "@scenurgy/buildings-pack/architecture";
import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Block } from "./parameters";

import type { Elevation } from "../elevation";

/** Glazing belongs to the opening, not to an entire elevation. Across LODs
 * the intact glazing retains its own ID; glazing bars are separate features.
 * @param bottom - Sill elevation above grade in metres, not above the storey.
 * @param privateRoom - Domestic covering opt-in from the pedestrian-facing ground bay. */
function sash(
  e: Elevation,
  p: Block,
  parent: string,
  u: number,
  bottom: number,
  w: number,
  h: number,
  landing: boolean,
  door: boolean,
  recessed = false,
  privateRoom = false,
) {
  const { d } = e,
    id = parent + ".window",
    y = bottom + h / 2;
  // The reduced wall is a closed single slab. Bring its window proxy to
  // the front only in that representation; do not push a real glass pane
  // behind an opaque wall or project the room over the surrounding frame.
  const z = p.interior || !d.level || recessed ? -p.reveal : 0.014;
  const f = p.frame,
    m: Finish = d.random(id + ".new") < p.replacement ? "trim" : "wood";
  d.group(id, "Window", e.at(u, y, z), parent,
    landing ? "landing" : privateRoom ? "residential-private" : undefined);
  if (d.level === 0 || p.interior) e.box(id, id + ".pane", "WindowPane", "glass", u, y, z, w, h, 0.012, !!p.interior);
  else {
    // The native joinery overlaps the full pane in Near. For the thin
    // section the only exposed pane is the matching clear rectangle.
    const frame = recessed ? 2 * f : 0;
    e.face(id, id + ".pane", "WindowPane", "glass", u, y, z, w - frame, h - frame);
  }
  // A window without its central division reads as a black opening in
  // the street projection. Keep the exact same two- or three-light cut
  // with one quad per bar. The opaque glass remains one room chart.
  const frame = (suffix: string, x: number, cy: number, width: number, height: number, outer = false) => {
    const part = id + "." + suffix;
    if (!d.level) e.box(id, part, "WindowFrame", m, x, cy, z + 0.02, width, height, 0.072);
    else {
      // The street bevel hides the outer half of the replacement casing.
      // Leave the resilient central bars at the pane, inside the reveal.
      const depth = recessed && outer ? z * 0.5 : z + 0.012;
      e.face(id, part, "WindowFrame", m, x, cy, depth, width, height);
    }
  };
  const triple = !landing && !door && d.random(id + ".three") < p.triple;
  const split = u + w * (p.paneRatio - 0.5);
  if (triple)
    for (const side of [-1, 1])
      frame(side < 0 ? "leftBar" : "rightBar", u + (side * w) / 6, y, f, h);
  else frame("bar", split, y, f, h);
  // In the city the outside sash contour is the visual difference
  // between a cast opening and a black hole. Skip only concealed doors.
  if (d.level === 2 && door) return;
  for (const sign of [-1, 1]) {
    frame(sign < 0 ? "left" : "right", u + (sign * (w - f)) / 2, y, f, h, true);
    frame(sign < 0 ? "bottom" : "top", u, y + (sign * (h - f)) / 2, w - 2 * f, f, true);
  }
  if (d.level) return;
  if (landing || d.random(id + ".vent") < p.transoms) {
    const span = landing ? w : triple ? w / 3 : p.paneRatio * w;
    frame("transom", u + (span - w) / 2, y + 0.21 * h, span, 0.73 * f);
  }
  if (door) {
    // A tall insulated lower leaf beside the shorter kitchen light is a
    // balcony opening, not an extra free-floating pane at floor level.
    const hPanel = p.sillHeight - 0.07;
    e.box(
      id,
      id + ".infill",
      "DoorPanel",
      m,
      split / 2 + (u - w / 2) / 2,
      bottom + hPanel / 2,
      z + 0.023,
      w * p.paneRatio,
      hPanel,
      0.045,
    );
  }
  const drip = door ? 0.035 : 0.085;
  e.box(
    id,
    id + ".sill",
    "WindowSill",
    "metal",
    u,
    bottom - 0.021,
    (z + drip) / 2,
    w + 0.075,
    0.042,
    drip - z,
  );
}

/** A cantilever projects from an apartment opening. Continuous stack location
 * is selected once by the survey; each tenant then chooses a *local* skin,
 * glazing and cap. No array of one-off balcony meshes or preset cases. */
function balcony(
  e: Elevation,
  p: Block,
  parent: string,
  u: number,
  base: number,
  bay: number,
  top: boolean,
) {
  const { d } = e,
    id = parent + ".balcony",
    w = bay * p.balconyWidth,
    t = p.projection,
    h = p.parapet;
  const closed = d.random(id + ".closed") < p.enclosure;
  const covered = closed || d.random(id + ".clad") < p.solidGuard;
  const mix = d.random(id + ".retrofit");
  const facing: Finish =
    mix >= p.retrofit
      ? "panel"
      : mix < p.retrofit * 0.33
        ? "wood"
        : mix < p.retrofit * 0.67
          ? "accent"
          : "trim";
  const frame: Finish = d.random(id + ".repair") < p.replacement ? "trim" : "wood";
  const skin = covered ? facing : "rail";
  d.group(id, "Balcony", e.at(u, base), parent);
  e.box(
    id,
    id + ".slab",
    "FloorSlab",
    "stone",
    u,
    base - 0.075,
    t / 2 - 0.035,
    w,
    0.15,
    t + 0.07,
    true,
  );
  if (covered && d.level === 2)
    e.face(id, id + ".guard", "BalconyPanel", skin, u, base + h / 2, t, w - 0.026, h);
  else if (covered)
    e.box(id, id + ".guard", "BalconyPanel", skin, u, base + h / 2, t - 0.025, w - 0.026, h, 0.05);
  else if (d.level < 2) {
    const skip = d.level ? 3 : 1;
    for (let k = 0; k <= p.railCount; k += skip)
      e.box(
        id,
        id + ".bar" + String(k),
        "Baluster",
        "rail",
        u + (w - 0.06) * (k / p.railCount - 0.5),
        base + h / 2,
        t - 0.025,
        0.025,
        h,
        0.028,
      );
  }
  if (closed && d.level === 2)
    e.face(id, id + ".rail", "Handrail", "rail", u, base + h, t + 0.005, w, 0.055);
  else e.box(id, id + ".rail", "Handrail", "rail", u, base + h, t - 0.025, w, 0.055, 0.06);
  const height = p.storeyHeight - 0.155 - h;
  // Return both the infill and its upper lights to the actual facade.
  // In an oblique city view a front-only screen reads as a floating sign.
  // Exchange the unseen box faces for two properly wound side charts.
  for (const s of [-1, 1]) {
    const side = s < 0 ? "left" : "right",
      x = u + s * (w / 2 - 0.023);
    if (d.level === 2 && covered) {
      const cheek = (glazed: boolean) => {
        const start = glazed ? base + h : base,
          end = start + (glazed ? height : h),
          extent = glazed ? t - 0.054 : t,
          outer = u + s * (w / 2 - (glazed ? 0.0325 : 0.013)),
          left = s > 0 ? extent : 0,
          right = extent - left;
        d.face(
          id + "." + side + (glazed ? "" : "Guard"),
          glazed ? "BalconyGlazing" : "BalconyPanel",
          glazed ? "tile" : skin,
          [s * e.nz, 0, -s * e.nx],
          [
            e.at(outer, start, left),
            e.at(outer, start, right),
            e.at(outer, end, right),
            e.at(outer, end, left),
          ],
          { parent: id },
        );
      };
      cheek(false);
      if (closed) cheek(true);
    } else if (d.level < 2) {
      if (covered)
        e.box(
          id,
          id + "." + side + "Guard",
          "BalconyPanel",
          skin,
          x,
          base + h / 2,
          t / 2 - 0.025,
          0.043,
          h,
          t - 0.05,
        );
      else
        e.box(
          id,
          id + "." + side + "Rail",
          "Handrail",
          "rail",
          x,
          base + h,
          t / 2,
          0.045,
          0.052,
          t,
        );
    }
    // At Far the infill bars are gone. Retain *both* load paths on an
    // open guard; a clad guard already stands on its own continuous panel.
    if (!d.level || (d.level === 2 && !covered)) {
      e.box(
        id,
        id + "." + side + "Post",
        "CornerPost",
        "rail",
        x,
        base + h / 2,
        t - 0.026,
        0.047,
        h,
        0.052,
      );
      if (!covered && !d.level)
        for (let i = 1; i < 5; i++)
          e.box(
            id,
            id + "." + side + "Bar" + String(i),
            "Baluster",
            "rail",
            x,
            base + h / 2,
            (i * t) / 5,
            0.026,
            h,
            0.026,
          );
    }
  }
  if (!d.level && covered) {
    // Vertical folds convey sheet siding only on selected painted cladding.
    if (facing === "panel" || facing === "accent")
      for (let i = 1; i < 13; i++)
        e.box(
          id,
          id + ".flute",
          "PanelFold",
          skin,
          u + w * (i / 13 - 0.5),
          base + h / 2,
          t + 0.006,
          0.023,
          h - 0.04,
          0.018,
        );
    else
      for (let i = 1; i < 5; i++)
        e.box(
          id,
          id + ".bead",
          "PanelFold",
          skin,
          u,
          base + (i * h) / 5,
          t + 0.008,
          w - 0.05,
          0.018,
          0.018,
        );
  }
  if (closed) {
    const mid = base + h + height / 2;
    if (d.level === 2) {
      // All reduced charts keep the actual stock IDs. Never project
      // another room onto tenant glazing in front of the apartment.
      e.face(id, id + ".front", "BalconyGlazing", "tile", u, mid, t - 0.054, w - 0.065, height);
      for (let i = 0; i <= p.lights; i++)
        e.face(id, id + ".mullion" + String(i), "WindowFrame", frame,
          u + (w - 0.06) * (i / p.lights - 0.5), mid, t - 0.008, 0.06, height);
      e.face(id, id + ".head", "WindowFrame", frame, u, mid + (height - 0.065) / 2, t - 0.008, w, 0.065);
      if (d.random(id + ".vent") < p.transoms)
        e.face(id, id + ".light", "WindowFrame", frame, u, mid + height * 0.26, t - 0.011, w, 0.044);
    } else {
      e.box(id, id + ".front", "BalconyGlazing", "tile", u, mid, t - 0.06, w - 0.065, height, 0.012);
      for (const s of [-1, 1])
        e.box(
          id,
          id + (s < 0 ? ".left" : ".right"),
          "BalconyGlazing",
          "tile",
          u + s * (w / 2 - 0.035),
          mid,
          (t - 0.06) / 2,
          0.012,
          height,
          t - 0.06,
        );
      for (let i = 0; i <= p.lights; i++)
        e.box(
          id,
          id + ".mullion" + String(i),
          "WindowFrame",
          frame,
          u + (w - 0.06) * (i / p.lights - 0.5),
          mid,
          t - 0.043,
          0.06,
          height,
          0.07,
        );
      if (!d.level) {
        for (const s of [-1, 1])
          e.box(
            id,
            id + (s < 0 ? ".sill" : ".head"),
            "WindowFrame",
            frame,
            u,
            mid + (s * (height - 0.065)) / 2,
            t - 0.043,
            w,
            0.065,
            0.07,
          );
        if (d.random(id + ".vent") < p.transoms)
          e.box(
            id,
            id + ".light",
            "WindowFrame",
            frame,
            u,
            mid + height * 0.26,
            t - 0.043,
            w,
            0.044,
            0.064,
          );
      }
    }
  }
  if (top && (closed || d.random(id + ".hood") < p.hoods)) {
    e.box(
      id,
      id + ".hood",
      "Canopy",
      "metal",
      u,
      base + p.storeyHeight - 0.105,
      t / 2,
      w + 0.08,
      0.1,
      t + 0.16,
    );
    if (!d.level && !closed)
      for (const s of [-1, 1]) {
        const x = u + s * (w / 2 - 0.058);
        d.beam(
          id + (s < 0 ? ".braceL" : ".braceR"),
          "CanopyBrace",
          "rail",
          e.at(x, base + p.storeyHeight - 0.54, 0),
          e.at(x, base + p.storeyHeight - 0.14, t * 0.82),
          0.052,
          0.046,
          { parent: id },
        );
      }
  }
}

/** Entry is a real swinging leaf, not a claim of a walkable flat. A short
 * vestibule ends at the closed inner core. Rotation about the left jamb is
 * negative about Y: the latch moves outward into the porch, not through stock. */
function porch(e: Elevation, p: Block, parent: string, u: number, entranceNumber: number) {
  const { d } = e,
    id = parent + ".entrance",
    w = p.doorWidth,
    base = p.plinth,
    path = walkUpPorch(p);
  d.group(id, "Entrance", e.at(u, base), parent);
  const open = p.interior ? Math.PI/2 : 1.5,
    from = d.shapes.length,
    leaf = id + ".door",
    handle = id + ".handle";
  // Static SDK drawings install an open frame. Models retains the live hinge.
  if (!p.interior || d.interactive) {
  e.box(id, leaf, "EntranceDoor", "dark", u, base + 1.035, path.leaf, w, 2.07, 0.06);
  if (!d.level)
    e.box(id, handle, "DoorHandle", "metal", u + w * 0.34, base + 1, 0.09, 0.045, 0.24, 0.065);
  bookGate(d, [id], "Open entrance " + String(entranceNumber), p.interior ? 1 : 0, [
    { from, pivot: e.at(u - w / 2, base, path.leaf), radians: -open, parts: new Set([leaf, handle]) },
  ]);
  }
  const cw = path.landingWidth,
    t = path.landingDepth,
    rise = (p.canopySlope * Math.PI) / 180;
  e.box(
    id,
    id + ".canopy",
    "Canopy",
    "stone",
    u,
    base + 2.46 - (t / 2) * Math.tan(rise),
    t / 2,
    cw,
    0.105,
    t / Math.cos(rise),
    true,
    rise,
  );
  e.box(
    id,
    id + ".nose",
    "CanopyTrim",
    "rail",
    u,
    base + 2.46 - t * Math.tan(rise),
    t,
    cw,
    0.13,
    0.075,
  );
  e.box(id, id + ".landing", "StairLanding", "stone", u, base / 2, t / 2, cw, base, t, true);
  if (!d.level)
    for (const s of [-1, 1]) {
      const x = u + s * (cw / 2 - 0.09);
      d.beam(
        id + (s < 0 ? ".braceL" : ".braceR"),
        "CanopyBrace",
        "rail",
        e.at(x, base + 1.8, 0),
        e.at(x, base + 2.415 - t * 0.8 * Math.tan(rise), t * 0.8),
        0.055,
        0.045,
        { parent: id },
      );
    }
  const n = path.steps;
  for (let i = 1; i < n; i++) {
    const h = (base * (n - i)) / n;
    e.box(
      id,
      id + ".step" + String(i),
      "StairTread",
      "stone",
      u,
      h / 2,
      t + (i - 0.5) * path.toe,
      path.treadWidth,
      h,
      path.toe,
      true,
    );
  }
  // The physical approach uses these same treads at every LOD.
  // Only subordinate joinery can be omitted from the native Far model.
  if (d.level === 2) return;
  for (const s of [-1, 1])
    e.box(
      id,
      id + (s < 0 ? ".left" : ".right"),
      "DoorJamb",
      "rail",
      u + s * (w / 2 + 0.038),
      base + 1.06,
      0.014,
      0.08,
      2.12,
      0.14,
    );
  e.box(id, id + ".lintel", "DoorLintel", "rail", u, base + 2.11, 0.014, w + 0.16, 0.09, 0.14);
  if (!d.level) {
    e.box(
      id,
      id + ".bell",
      "Intercom",
      "metal",
      u + w / 2 + 0.19,
      base + 1.36,
      0.04,
      0.13,
      0.28,
      0.08,
    );
    e.box(id, id + ".lamp", "PorchLamp", "trim", u, base + 2.28, 0.07, 0.34, 0.12, 0.14);
  }
}

/** A bay owns a complete panel with its aperture cut into four constant-depth
 * strips. At Mid and Far use only the outer rectangle plus a glass proxy.
 * @param width - Span between panel axes. @param stack - Vertical balcony stack.
 * @param end - Short return treatment. @param blind - End panel without an aperture.
 * @param pedestrianPrivacy - The resolver opted the primary domestic frontage into ground-window coverings. */
export function bay(
  e: Elevation,
  p: Block,
  parent: string,
  u: number,
  width: number,
  floor: number,
  stair: boolean,
  stack: boolean,
  end = false,
  blind = false,
  shift = 0,
  entranceNumber = 1,
  streetReveal = false,
  pedestrianPrivacy = false,
) {
  const { d } = e,
    y = p.plinth + floor * p.storeyHeight,
    h = p.storeyHeight;
  // A continuous masonry bond replaces prefabricated sealant altogether.
  // Do this per elevation: a brick return need not imply a brick frontage.
  const brick = (end ? p.endFinish : p.finish) === "brick";
  const seam = brick ? 0 : end ? p.endSeam : p.seam,
    role: Finish = end ? "beam" : stair ? "plaster" : "wall";
  const entrance = stair && floor === 0;
  const hasBalcony = stack && floor + 1 >= p.startFloor;
  // Use the physical storey and programme rather than a surface-name test.
  // Stair lights and balcony joinery keep their original optical profiles.
  const privateRoom = pedestrianPrivacy && floor === 0 && !stair && !end && !hasBalcony;
  const aw = entrance
    ? p.doorWidth
    : stair
      ? p.stairWidth
      : end
        ? p.endWidth
        : hasBalcony
          ? Math.min(width - 0.39, p.openingWidth + 0.53)
          : p.openingWidth;
  const ah = entrance
    ? 2.12
    : stair
      ? p.stairHeight
      : p.openingHeight + (hasBalcony ? p.sillHeight - 0.07 : 0);
  const offset = entrance ? 0 : stair ? 0.12 : hasBalcony ? 0.07 : p.sillHeight;
  const bottom = y + offset;
  const id = parent + ".panel";
  d.group(
    parent,
    stair ? "StairTowerBay" : "ResidentialBay",
    e.at(u, y),
    parent.slice(0, parent.lastIndexOf(".")),
  );
  // Keep the occupied core closed and the ordinary Far shell unchanged.
  // A balcony assembly has a different sill and insulated leaf; this
  // first street profile only simplifies ordinary windows and stair lights.
  if (!p.interior && streetReveal && d.level === 2 && !end && !entrance && !hasBalcony && !blind) {
    recessedPanel(
      e,
      parent,
      role,
      { x: u, y: y + h / 2, width, height: h },
      { x: u + shift, y: bottom + ah / 2, width: aw, height: ah },
      p.frame,
      p.reveal,
    );
    sash(e, p, parent, u + shift, bottom, aw, ah, stair, false, true, privateRoom);
    return;
  }
  // Backing plane is recessed below the joint. Return walls stop at the
  // front/back liners so their internal faces do not z-fight at corners.
  const depth = end ? 0.28 : 0.29;
  const strip = (x: number, cy: number, w: number, height: number) => {
    if (w > 0.0001 && height > 0.0001)
      e.box(parent, id, "ExteriorWall", role, x, cy, -depth / 2, w, height, depth, !!p.interior);
  };
  const cut = !blind && (!d.level || entrance || !!p.interior);
  if (cut) {
    const side = (width - seam - aw) / 2;
    for (const s of [-1, 1])
      strip(u + shift / 2 + (s * (aw + side)) / 2, y + h / 2, side - s * shift, h - seam);
    strip(u + shift, y + (offset + seam / 2) / 2, aw, offset - seam / 2);
    strip(
      u + shift,
      bottom + ah + (h - offset - ah - seam / 2) / 2,
      aw,
      h - offset - ah - seam / 2,
    );
  } else if (d.level === 2 && !p.interior) e.face(parent, id, "ExteriorWall", role, u, y + h / 2, 0, width, h);
  else strip(u, y + h / 2, width - seam, h - seam);
  if (seam > 0 && (d.level !== 2 || p.interior)) {
    e.box(
      parent,
      parent + ".vertical",
      "PanelJoint",
      "mortar",
      u - width / 2,
      y + h / 2,
      -p.seamDepth - 0.04,
      seam,
      h,
      0.08,
    );
    e.box(
      parent,
      parent + ".horizontal",
      "PanelJoint",
      "mortar",
      u,
      y + h,
      -p.seamDepth - 0.04,
      width - seam,
      seam,
      0.08,
    );
  }
  if (blind) return;
  if (entrance) {
    porch(e, p, parent, u, entranceNumber);
    return;
  }
  sash(e, p, parent, u + shift, bottom, aw, ah, stair, hasBalcony, false, privateRoom);
  if (hasBalcony) balcony(e, p, parent, u, y, width, floor === p.floors - 1);
}
