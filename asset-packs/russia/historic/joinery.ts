import type { Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import { courses, head } from "../stalinka/relief";
import type { Historic } from "./parameters";
import { rosette } from "./relief";

/** A wall cell bounded by two pier centre lines and two storey datums.
 * Relief stock grows out from z. Only the back of the masonry meets the core. */
export interface Bay {
  readonly parent: string;
  readonly id: string;
  readonly u: number;
  readonly y: number;
  readonly z: number;
  readonly bay: number;
  readonly h: number;
  readonly wall: Finish;
  readonly f: number;
}

/** Real plaster defects follow the pier instead of crossing the glass. The
 * surface loss and crack decisions use different seed addresses: exposing
 * a crack does not change the openings or raise the neglect slider. */
function ageing(e: Elevation, p: Historic, o: Bay, w: number, detail: number) {
  const { d } = e,
    { u, y, z, h, bay, id, parent } = o;
  if (d.level === 2) return;
  const pier = (bay - w) / 2,
    s = d.random(id + ".edge") > 0.5 ? 1 : -1,
    x = u + s * (w / 2 + pier * 0.57);
  if (d.random(id + ".crack") < p.cracks) {
    // Fissures start at different levels. A short blind crack and a
    // forked through-course scar must not inherit one full-height stamp.
    const rand = (key: string) => d.random(id + ".vein." + key),
      span = 0.12 + 0.67 * rand("span"),
      start = 0.94 - (0.84 - span) * rand("start"),
      gauge = p.fissure * (0.42 + 0.78 * rand("width")),
      n = detail > 0 ? 3 + Math.floor(span * 10) : 3;
    let a = x,
      b = y + h * start;
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        dx = (rand("drift" + String(i)) - 0.5) * (0.24 + 0.38 * span) * pier,
        next = x + dx,
        top = y + h * (start - span * (t - (i < n ? (rand("dy" + String(i)) * 0.48) / n : 0)));
      const line = (x0: number, y0: number, x1: number, y1: number, gauge: number) => {
        const at = (v: number, b: number) => e.at(v, b, z + 0.008);
        d.face(
          id + ".split",
          "PlasterCrack",
          "worn",
          [e.nx, 0, e.nz],
          [
            at(x0 - gauge / 2, y0),
            at(x0 + gauge / 2, y0),
            at(x1 + 0.36 * gauge, y1),
            at(x1 - 0.36 * gauge, y1),
          ],
          { parent },
        );
      };
      line(a, b, next, top, gauge * (1.14 - 0.86 * t));
      if (detail && i < n && rand("fork" + String(i)) < 0.39) {
        const forkU = x + (dx < 0 ? 1 : -1) * pier * (0.15 + 0.2 * rand("forkU" + String(i))),
          forkY = top - h * 0.047 * rand("forkY" + String(i));
        line(a, b, forkU, forkY, gauge * 0.44);
        if (detail > 1 && rand("twig" + String(i)) < 0.56)
          line(forkU, forkY, forkU + dx * 0.35, forkY - h * 0.054, gauge * 0.19);
      }
      a = next;
      b = top;
    }
  }
  if (d.level || detail === 0 || d.random(id + ".scar") >= p.scars) return;
  // Uneven weathered mineral patches hang from the belt or lower sill.
  const strips = detail === 3 ? 9 : 5;
  for (let i = 0; i < strips; i++) {
    const dx = (i + 0.5) / strips - 0.5,
      run = h * (0.015 + 0.14 * (1 - 4 * dx * dx) * d.random(id + ".leach" + String(i)));
    e.face(
      parent,
      id + ".scar",
      "Patch",
      "plaster",
      x + dx * pier * 0.55,
      y + h - 0.17 - run / 2,
      z + 0.005,
      (pier * 0.55) / strips,
      run,
    );
  }
}

/** A fixed plate-glass insert in an intact former masonry sash bay. The lower
 * plate shows the goods; the top two lights stop at a continuous transom.
 * All measures are in the wall chart (u horizontal, y up, z outward). Stock
 * stops intersect only their glazing seats; no new part projects past the wall.
 * @param e - One exterior elevation and its owned draft.
 * @param p - Validated joinery sizes and editable transom station.
 * @param id - Existing window assembly; the portal is a separate mechanism.
 * @param u - Horizontal center of the surveyed opening, in metres.
 * @param base - Height of the existing opening base above local grade.
 * @param pane - Depth datum of the glazing inside the actual reveal.
 * @param w - Clear width between the two retained masonry piers.
 * @param h - Straight portion of the opening below the existing fanlight.
 * @param frame - Existing new or original joinery material.
 */
function streetDisplay(
  e: Elevation, p: Historic, id: string, u: number, base: number, pane: number,
  w: number, h: number, frame: Finish,
) {
  const rail = p.frame, mid = u - w / 2, peak = base + h;
  // A commercial insert needs a large lower plate and a real light over it:
  // keep 0.88 m below and 0.40 m above the rail center even at the extreme
  // authored transom settings. Max rail thickness is 0.11 m.
  const cut = Math.max(base + 0.88, Math.min(base + h * p.transom, peak - 0.40));
  const inner = w - 2 * rail;
  const trim = (suffix: string, x: number, y: number, width: number, height: number) => {
    // A 52 mm member seated 18 mm outside the glass still has 36 mm of
    // masonry reveal in front even at the minimum 80 mm recess.
    e.box(id, id + ".display." + suffix, "WindowFrame", frame, x, y, pane + 0.018,
      width, height, 0.052);
  };
  trim("left", mid + rail / 2, base + h / 2, rail, h);
  trim("right", mid + w - rail / 2, base + h / 2, rail, h);
  trim("sill", u, base + rail / 2, inner, rail);
  trim("head", u, peak - rail / 2, inner, rail);
  trim("transom", u, cut, inner, rail);
  const lowerLo = base + rail, lowerHi = cut - rail / 2;
  const upperLo = cut + rail / 2, upperHi = peak - rail;
  trim("upper-mullion", u, (upperLo + upperHi) / 2, rail, upperHi - upperLo);
  const light = (suffix: string, x: number, lo: number, hi: number, width: number) => {
    const key = id + ".display." + suffix + ".pane", y = (lo + hi) / 2;
    if (!e.d.level || p.interior) e.box(id, key, "WindowPane", "glass", x, y, pane, width, hi - lo, 0.016, !!p.interior);
    else e.face(id, key, "WindowPane", "glass", x, y, pane, width, hi - lo);
  };
  light("lower", u, lowerLo, lowerHi, inner);
  const width = (inner - rail) / 2;
  light("upper-left", u - (width + rail) / 2, upperLo, upperHi, width);
  light("upper-right", u + (width + rail) / 2, upperLo, upperHi, width);
}

/** Split the reveal from the optical aperture. A projecting bay and a flat one
 * have equal recess, and the unglazed state never publishes a window chart. */
export function light(
  e: Elevation,
  p: Historic,
  o: Bay,
  detail: number,
  order: boolean,
  axis: boolean,
  deck: boolean,
  hood: boolean,
  publicFront = false,
) {
  const { d } = e,
    { u, y, z, h, bay, wall, f, parent } = o,
    id = o.id + ".win",
    near = d.level === 0,
    full = near && detail > 0,
    sill = deck ? 0.1 : Math.min(p.sill, h * 0.27),
    stockWidth = Math.min(bay - 0.46, axis ? p.axisWidth * bay : f ? p.openingWidth : p.groundWidth * bay),
    margin = hood && f ? Math.min(h * 0.23, p.hoodRise + 0.5) : 0.47,
    top = Math.min(h - margin, p.openingHeight + p.sill),
    riseFor = (span: number) => Math.min(
      (top - sill) * 0.44,
      span * 0.5 * (axis && f ? p.axisRise : f ? p.upperRise : p.groundRise),
    ),
    absent = d.random(id + ".loss") < p.missing,
    broken = !absent && d.random(id + ".break") < p.shattered,
    // Leave at least 0.54 m of bonded masonry on each side; wide orders also
    // need room for their half-shaft, moulding, and a 140 mm masonry return.
    side = Math.max(0.54, p.pilaster / 2 + p.surround + 0.14),
    offered = Math.min(p.displayWidth ?? 0, bay - 2 * side),
    display = publicFront && f === 0 && !deck && p.streetUse === "retail" && !absent && !broken &&
      offered >= Math.max(stockWidth, 1.85) && top - sill - riseFor(offered) >= 1.60,
    w = display ? offered : stockWidth,
    strip = (bay - w) / 2,
    rawRise = riseFor(w),
    rise = rawRise > 0.035 ? rawRise : 0,
    spring = y + top - rise,
    base = y + sill,
    height = spring - base,
    arch = rise > 0.035,
    pane = z - p.reveal,
    cy = base + height / 2,
    trim = Math.min(strip * 0.63, p.surround),
    frame = d.random(id + ".sash") < p.replacement ? "trim" : "wood";
  d.group(id, "Window", e.at(u, cy, pane), parent);
  const fill = (x: number, y: number, W: number, H: number) => {
    if (d.level && !p.interior && z === 0) e.face(parent, o.id + ".wall", "ExteriorWall", wall, x, y, z, W, H);
    else
      e.box(parent, o.id + ".wall", "ExteriorWall", wall, x, y, z - (0.28 + z) / 2, W, H, 0.28 + z, !!p.interior);
  };
  for (const s of [-1, 1]) fill(u + (s * (w + strip)) / 2, y + h / 2, strip, h);
  fill(u, y + sill / 2, w, sill);
  fill(u, y + (top + h) / 2, w, h - top);
  if (f < p.rusticated && detail)
    courses(e, p, parent, o.id + ".bond", u, y, z, bay, h, w, sill, top - sill);
  ageing(e, p, o, w, detail);

  if (display) streetDisplay(e, p, id, u, base, pane, w, height, frame);
  else glazing(e, p, id, u, cy, pane, z - 0.262, w, height, full, absent, broken);
  const at = (x: number, Y: number, Z = 0) => e.at(u + x, Y, z + Z),
    rim = (a: V, b: V, g: number) => {
      d.beam(id + ".arch", "Archivolt", "light", a, b, g, g, { parent: id });
    };
  // Fanlight stock, spandrel and vaulted soffit share every joint, ensuring
  // no sky or wall leaks as tessellation changes. Vertical rays replace the
  // tangent singularity near the spring line with finite cosine intervals.
  if (arch) {
    const n = d.level === 2 ? 4 : d.level ? 6 : ([6, 10, 14, 20][detail] ?? 10);
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI) / n,
        b = ((i + 1) * Math.PI) / n,
        x = w * 0.5 * Math.cos(a),
        X = w * 0.5 * Math.cos(b),
        Y = spring + rise * Math.sin(a),
        B = spring + rise * Math.sin(b);
      const paneZ = broken || absent ? -0.262 : -p.reveal;
      const sheet = (suffix: string, type: string, finish: Finish, out: V, pts: V[]) => {
        d.face(id + suffix, type, finish, out, pts, { parent: id });
      };
      sheet(
        ".fan",
        "Fanlight",
        absent || broken ? "worn" : "tile",
        [e.nx, 0, e.nz],
        [
          at(x, spring - 0.008, paneZ),
          at(X, spring - 0.008, paneZ),
          at(X, B, paneZ),
          at(x, Y, paneZ),
        ],
      );
      const ceiling = y + top + 0.003;
      sheet(
        ".spandrel",
        "Spandrel",
        wall,
        [e.nx, 0, e.nz],
        [at(x, Y), at(X, B), at(X, ceiling), at(x, ceiling)],
      );
      sheet(
        ".vault",
        "ArchInfill",
        wall,
        [0, -1, 0],
        [at(x, Y), at(X, B), at(X, B, paneZ), at(x, Y, paneZ)],
      );
      if (trim && d.level !== 2) rim(at(x, Y, 0.046), at(X, B, 0.046), trim);
      if (trim && full && detail > 1 && order)
        rim(
          at(x * 1.09, Y + (Y - spring) * 0.1, 0.089),
          at(X * 1.09, B + (B - spring) * 0.1, 0.089),
          trim * 0.42,
        );
    }
    if (full && rise > 0.18)
      for (let i = 1; i <= p.fanRays; i++) {
        const a = (Math.PI * i) / (p.fanRays + 1);
        d.beam(
          id + ".rays",
          "FanlightBar",
          frame,
          at(0, spring, -p.reveal + 0.011),
          at(w * 0.5 * Math.cos(a), spring + rise * Math.sin(a), -p.reveal + 0.011),
          0.029,
          0.03,
          { parent: id },
        );
      }
  }
  if (d.level === 2) return;
  // Side returns are needed even on the sheet LOD; otherwise a shallow
  // oblique view would look into the neighbouring opening under the skin.
  for (const s of [-1, 1]) {
    const x = u + (s * w) / 2,
      side = id + (s === 1 ? ".r" : ".l");
    if (z === 0)
      e.box(
        id,
        side + ".reveal",
        "RevealTrim",
        wall,
        x + s * 0.026,
        cy,
        -0.137,
        0.052,
        height,
        0.272,
      );
    if (trim)
      e.box(
        id,
        side + ".mould",
        "RevealTrim",
        "light",
        x + s * trim * 0.48,
        cy,
        z + 0.047,
        trim,
        height + 0.06,
        0.11,
      );
    if (full && !display)
      e.box(
        id,
        side + ".jamb",
        "WindowFrame",
        frame,
        x - s * p.frame * 0.5,
        cy,
        pane + 0.018,
        p.frame,
        height,
        0.06,
      );
    if (order && detail > 1 && trim && near)
      e.box(
        id,
        side + ".lip",
        "Fillet",
        "stone",
        x + s * trim * 0.92,
        cy,
        z + 0.114,
        0.037,
        height + 0.07,
        0.045,
      );
  }
  if (trim && !arch)
    e.box(id, id + ".lintel", "Lintel", "light", u, spring, z + 0.06, w + 2.3 * trim, trim, 0.14);
  if (!deck)
    e.box(
      id,
      id + ".sill",
      "WindowSill",
      "stone",
      u,
      base - 0.045,
      z - 0.024,
      w + 2 * trim + 0.15,
      0.1,
      0.47,
    );
  if (!near) return;
  if (!display) {
    for (let i = 1; i < p.lights; i++)
      e.box(
        id,
        id + ".m" + String(i),
        "WindowFrame",
        frame,
        u + w * (i / p.lights - 0.5),
        cy,
        pane + 0.02,
        p.frame * 0.79,
        height,
        0.046,
      );
    e.box(
      id,
      id + ".bar",
      "WindowFrame",
      frame,
      u,
      base + height * p.transom,
      pane + 0.032,
      w,
      p.frame,
      0.055,
    );
    if (arch)
      e.box(id, id + ".spring", "WindowFrame", frame, u, spring, pane + 0.026, w, p.frame, 0.052);
  }
  if (!order || !full) return;
  if (hood && f && !deck && p.hoodRise > 0.01) {
    head(
      e,
      id + ".hood",
      id,
      u,
      y + top + 0.15,
      z + 0.105,
      w + 0.16,
      Math.min(p.hoodRise, margin - 0.26),
      p.hoodRound,
      0.089,
      "stone",
    );
    e.box(
      id,
      id + ".ledge",
      "Lintel",
      "light",
      u,
      y + top + 0.14,
      z + 0.094,
      w + 0.295,
      0.105,
      0.196,
    );
    if (detail >= 2 && p.hoodRise > 0.21)
      rosette(e, id, id + ".seal", u, y + top + 0.24, z + 0.165, p.medallion * 0.128, detail);
  }
  if (trim && detail > 1) {
    if (arch) {
      e.box(
        id,
        id + ".key",
        "Keystone",
        "stone",
        u,
        y + top + 0.04,
        z + 0.128,
        trim * 1.24,
        trim * 1.65,
        0.18,
      );
      if (axis && detail === 3)
        rosette(e, id, id + ".boss", u, y + top + 0.126, z + 0.231, p.medallion * 0.164, detail);
    } else if (detail === 3) {
      for (const s of [-1, 1])
        rosette(
          e,
          id,
          id + ".block" + String(s),
          u + s * w * 0.39,
          spring + 0.054,
          z + 0.136,
          0.061 * p.medallion,
          detail,
        );
    }
  }
  if (trim && detail >= 2 && !deck) {
    e.box(
      id,
      id + ".apron",
      "RevealTrim",
      "stone",
      u,
      base - 0.185,
      z + 0.036,
      w * 0.85,
      0.17,
      0.116,
    );
    for (const side of [-1, 1])
      e.box(
        id,
        id + ".corbel" + String(side),
        "Corbel",
        "light",
        u + w * 0.39 * side,
        base - 0.2,
        z + 0.101,
        0.135,
        0.27,
        0.15,
      );
  }
}

/** @param e - Wall chart. @param p - Joinery recipe.
 * @param id - Window address. @param u - Axis. @param cy - Mid-glass.
 * @param pane - Actual pane datum. @param stop - Rear opaque stock datum.
 * @param w - Clear width. @param height - Clear height.
 * @param full - Permit fine shards on a near, non-Eco model.
 * @param absent - No glass. @param broken - Glass remnants retained. */
export function glazing(
  e: Elevation,
  p: Historic,
  id: string,
  u: number,
  cy: number,
  pane: number,
  stop: number,
  w: number,
  height: number,
  full: boolean,
  absent: boolean,
  broken: boolean,
) {
  const { d } = e,
    near = d.level === 0;
  if (!absent && !broken) {
    if (near || p.interior) e.box(id, id + ".pane", "WindowPane", "glass", u, cy, pane, w, height, 0.016, !!p.interior);
    else e.face(id, id + ".pane", "WindowPane", "glass", u, cy, pane, w, height);
  } else {
    // The rear stop is opaque stock. Broken panes have actual triangular
    // remnants attached to the sash, never a second intact polygon below.
    if (!p.interior) e.face(id, id + ".stop", "OpeningBack", "worn", u, cy, stop, w, height);
    if (broken) {
      // Each surviving patch starts on an edge of the sash. Two or
      // three triangles share the uneven tip rather than repeating a row
      // of equilateral teeth. The centre of the light remains truly open.
      const point = (side: number, t: number, f: number) => {
        const sign = side % 2 ? 1 : -1;
        return side < 2
          ? e.at(u + w * (t - 0.5), cy + sign * height * (0.5 - f), pane)
          : e.at(u + sign * w * (0.5 - f), cy + height * (t - 0.5), pane);
      };
      const part = (points: V[]) => {
        d.face(id + ".shards", "GlassShard", "tile", [e.nx, 0, e.nz], points, { parent: id });
      };
      for (let side = 0; side < (full ? 4 : 2); side++) {
        const pick = (addr: string) => d.random(id + ".glass." + String(side) + "." + addr),
          n = full ? 1 + Math.floor(pick("patches") * (side < 2 ? 4 : 2)) : 1;
        for (let i = 0; i < n; i++) {
          const roll = (suffix: string) => pick(String(i) + suffix),
            // Corner contact belongs to the horizontal pieces only.
            offset = side < 2 ? 0 : 0.28,
            span = (1 - 2 * offset) / n,
            left = offset + span * (i + 0.07 * roll("left")),
            right = left + span * (0.34 + 0.58 * roll("width")),
            peak = left + (right - left) * (0.07 + 0.83 * roll("peak")),
            reach = (side < 2 ? 0.24 : 0.19) * (0.13 + 0.87 * roll("run")),
            tip = point(side, peak, reach),
            start = point(side, left, 0),
            end = point(side, right, 0);
          part([start, end, tip]);
          if (full) {
            const shoulder = point(side, right, reach * (0.14 + 0.69 * roll("crop")));
            part([end, shoulder, tip]);
            if (roll("edge") < 0.64) part([tip, point(side, left, reach * 0.36), start]);
          }
        }
      }
    }
    if (d.random(id + ".cover") < p.boards) {
      for (const s of [-1, 1]) {
        const Y = cy + s * height * (0.105 + 0.15 * d.random(id + ".coverHeight" + String(s))),
          tilt = (d.random(id + ".tilt" + String(s)) - 0.5) * Math.min(0.56, height * 0.37);
        d.beam(
          id + ".plank" + String(s),
          "Plank",
          "wood",
          e.at(u - w * 0.54, Y, pane + 0.072),
          e.at(u + w * 0.54, Y + tilt, pane + 0.072),
          0.155,
          0.045,
          { parent: id },
        );
      }
    }
  }
}
