import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { ShoppingCentre as P } from "./parameters";

/** One wall-chart patch. Every span is measured from the same survey:
 * grade y=0 and the outside of the rainscreen z=0 in the local chart.
 * detail 0..3 is device geometry, not PBR or the distance schedule. */
export interface Patch {
  readonly e: Elevation;
  readonly p: P;
  readonly detail: number;
  readonly parent: string;
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Opaque module backed by actual substrate. Cladding joints are physical
 * 14 mm strips. Further tiers only omit detail owned by this patch.
 * Return walls are deliberately not made of per-tile draw calls. */
export function panel(a: Patch, finish: Finish = "panel") {
  const { e, p, parent, id, x, y, w, h, detail } = a;
  if (h < 0.002 || w < 0.002) return;
  e.box(parent, id, "FacadePanel", finish, x, y, -0.16, w, h, 0.32, !!p.interior);
  if (e.d.level !== 0 || detail === 0) return;
  if (
    (finish === "panel" || finish === "plaster") &&
    p.facing !== "plaster" &&
    p.facing !== "brick"
  ) {
    const cols = Math.min(14, Math.round(w / p.cassette)),
      rows = Math.min(14, Math.round(h / p.cassette));
    for (let i = 1; i < cols; i++)
      e.box(
        id,
        id + ".v" + String(i),
        "PanelJoint",
        "trim",
        x + w * (i / cols - 0.5),
        y,
        0.006,
        0.019,
        h,
        0.012,
      );
    for (let i = 1; i < rows; i++)
      e.box(
        id,
        id + ".h" + String(i),
        "PanelJoint",
        "trim",
        x,
        y + h * (i / rows - 0.5),
        0.012,
        w,
        0.015,
        0.01,
      );
  }
  if (w > 0.4 && h > 0.3 && e.d.random(id + ".crack") < p.cracks) {
    const u = x + (e.d.random(id + ".span") - 0.5) * w * 0.52;
    // A bounded zig-zag branches in substrate space; it never continues
    // across a pane or hangs in air after a finish has been omitted.
    let start = e.at(u, y + h * 0.49, 0.012);
    for (let k = 0; k < 4; k++) {
      const end = e.at(
        u + (e.d.random(id + ".c" + String(k)) - 0.5) * Math.min(w * 0.32, 0.55),
        y + h * (0.3 - k * 0.21),
        0.012,
      );
      e.d.beam(id + ".crack", "WallCrack", "worn", start, end, 0.024, 0.018, { parent: id });
      start = end;
    }
  }
  if (e.d.random(id + ".run") < p.grime * 0.53) {
    const len = h * (0.15 + 0.67 * e.d.random(id + ".height"));
    e.face(
      id,
      id + ".stain",
      "Runoff",
      "worn",
      x + w * (e.d.random(id + ".soot") - 0.5) * 0.84,
      y + (h - len) / 2,
      0.002,
      Math.min(0.09, w * 0.12),
      len,
    );
  }
}

/** Build one recessed light with genuine frame thickness, not mullions
 * baked onto a photograph. For shell windows the entire light gets one
 * optical chart; the modeled arcade instead has clear glazing and floors. */
export function glass(a: Patch, clear: boolean) {
  const { e, p, parent, id, x, y, w, h, detail } = a,
    { d } = e;
  d.group(id, clear ? "CurtainBay" : "ShopWindow", e.at(x, y), parent);
  const role = clear ? "tile" : "glass",
    type = clear ? "CurtainGlass" : "WindowPane";
  // The pane never lies aligned with the outer gasket. Keep 9 mm minimum
  // clearance between the inner face of the pane and its backing.
  const recess = Math.min(p.glassSet, w * 0.18, h * 0.18),
    s = Math.min(p.sash, w * 0.12, h * 0.12);
  const missing = d.random(id + ".break") < p.breakage;
  if (!missing) {
    if (d.level === 2 && !p.interior) e.face(id, id + ".pane", type, role, x, y, -recess, w, h);
    else e.box(id, id + ".pane", type, role, x, y, -recess - 0.012, w, h, 0.024, !!p.interior);
  } else if (d.random(id + ".board") < p.boards) {
    const rows = d.level === 2 ? 1 : Math.max(2, Math.min(12, Math.ceil(h / 0.33)));
    for (let i = 0; i < rows; i++)
      e.box(
        id,
        id + ".board" + String(i),
        "WindowBoard",
        "wood",
        x,
        y + h * ((i + 0.5) / rows - 0.5),
        -recess,
        w,
        (0.94 * h) / rows,
        0.037,
      );
  } else if (d.level < 2) {
    // Jagged remnants belong to the frame, not a complete imaginary pane.
    for (let i = 0; i < 4; i++) {
      const a = x - w / 2 + (i * w) / 4;
      d.face(
        id + ".shard" + String(i),
        "GlassRemnant",
        "tile",
        [e.nx, 0, e.nz],
        [
          e.at(a, y - h / 2, -recess),
          e.at(a + w / 4, y - h / 2, -recess),
          e.at(
            a + 0.09 * w,
            y - h / 2 + h * (0.05 + 0.23 * d.random(id + ".tooth" + String(i))),
            -recess,
          ),
        ],
        { parent: id },
      );
    }
  }
  if (d.level === 2) return;
  const depth = clear ? p.drumRibs : 0.046,
    n = Math.max(1, Math.min(18, Math.round(w / p.panePitch)));
  for (const side of [-1, 1]) {
    const suffix = side > 0 ? "2" : "1";
    e.box(
      id,
      id + ".j" + suffix,
      "WindowFrame",
      "trim",
      x + (side * (w - s)) / 2,
      y,
      (depth - recess) / 2,
      s,
      h,
      recess + depth,
    );
    e.box(
      id,
      id + ".r" + suffix,
      "WindowFrame",
      "trim",
      x,
      y + (side * (h - s)) / 2,
      (depth - recess) / 2,
      w - 2 * s,
      s,
      recess + depth,
    );
  }
  if (d.level === 1 || detail === 0) return;
  for (let i = 1; i < n; i++) {
    const u = x + w * (i / n - 0.5);
    e.box(
      id,
      id + ".m" + String(i),
      "Mullion",
      "trim",
      u,
      y,
      (depth - recess) / 2,
      s * 0.77,
      h - 2 * s,
      depth + recess,
    );
    if (detail >= 2)
      e.box(
        id,
        id + ".m" + String(i) + ".cap",
        "GlazingCap",
        "metal",
        u,
        y,
        depth + 0.009,
        s * 0.63,
        h - 2 * s,
        0.02,
      );
  }
  const count = Math.min(p.transoms, Math.floor(h / 0.54));
  for (let i = 1; i <= count; i++)
    e.box(
      id,
      id + ".t" + String(i),
      "Transom",
      "trim",
      x,
      y + h * (i / (count + 1) - 0.5),
      -recess / 2,
      w - 2 * s,
      s * 0.7,
      recess,
    );
  if (detail >= 2) {
    e.box(id, id + ".sill", "WindowSill", "metal", x, y - h / 2, 0.045, w + 0.015, 0.035, 0.15);
    if (detail === 3) {
      for (const side of [-1, 1])
        e.box(
          id,
          id + ".seal" + String(side + 2),
          "GlazingSeal",
          "dark",
          x + side * (w / 2 - s * 1.12),
          y,
          -recess + 0.006,
          0.017,
          h - 2 * s,
          0.022,
        );
    }
  }
}

/** Fill the four margins around a real opening. Fitted windows never
 * intersect a neighbouring shop because their side and head widths are
 * clamped to the local module before division. */
export function bay(a: Patch, ratio: number, clear = false) {
  const { p, x, w, h, y, id, e } = a;
  if (ratio < 0.055) {
    panel({ ...a, y: y + h / 2 });
    return;
  }
  const side = Math.min(clear ? 0.06 : p.pier / 2, w * 0.21);
  const high = Math.min(h - 0.12, Math.max(0.22, h * ratio)),
    low = (h - high) * p.sill;
  const centre = y + low + high / 2;
  for (const s of [-1, 1])
    e.box(
      a.parent,
      id + ".pier" + String(s + 2),
      "WallPier",
      clear ? "trim" : "plaster",
      x + (s * (w - side)) / 2,
      y + h / 2,
      -0.16,
      side,
      h,
      0.32,
    );
  panel({ ...a, id: id + ".apron", y: y + low / 2, w: w - 2 * side, h: low });
  panel({
    ...a,
    id: id + ".lintel",
    y: y + (h + high + low) / 2,
    w: w - 2 * side,
    h: h - high - low,
  });
  glass({ ...a, id: id + ".lite", w: w - 2 * side, y: centre, h: high }, clear);
}
