import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { bookGate } from "@scenurgy/buildings-pack/architecture";
import type { Elevation } from "../elevation";
import type { Izba } from "./parameters";
import type { Bore } from "./wall";

/** @param p - Nominal opening and surround, conservative for narrowed apertures.
 * @returns Farthest possible outside reach of the shutter and its brackets.
 * The Z-axis reach cannot exceed the radial distance from the Y-axis hinge. */
export function shutterProjection(p: Pick<Izba, "openingWidth" | "trim">): number {
  return 0.162 + Math.hypot(p.openingWidth / 2 + 0.7 * p.trim, 0.038);
}

/** Pair of working plank leaves. The hinge lies outside the carving; the
 * selected bay already includes the swept space for both neighbours. Each
 * control belongs to one window, and never includes boards nailed over it. */
function leaves(e: Elevation, p: Izba, o: Bore) {
  const { x, y, w, h, id } = o,
    { d } = e,
    mid = y + h / 2,
    half = w / 2 + p.trim * 0.7;
  const shutters = [-1, 1].map((sign) => {
    const from = d.shapes.length,
      key = id + (sign < 0 ? ".left" : ".right"),
      center = x + sign * (half * 0.5 + 0.005);
    e.box(id, key, "Shutter", "rail", center, mid, 0.162, half - 0.012, h, 0.047);
    if (d.level < 2)
      for (const a of [-1, 1])
        e.box(
          id,
          key + ".strap",
          "ShutterStrap",
          "metal",
          center,
          mid + a * h * 0.33,
          0.19,
          half - 0.02,
          0.047,
          0.018,
        );
    if (!d.level)
      for (let k = 1; k < 4; k++)
        e.box(
          id,
          key + ".batten",
          "ShutterBatten",
          "accent",
          center + (k / 4 - 0.5) * half,
          mid,
          0.187,
          0.016,
          h - 0.02,
          0.012,
        );
    return {
      from,
      pivot: e.at(x + sign * half, mid, 0.162),
      radians: sign * Math.PI * 0.942,
      parts: new Set(d.shapes.slice(from).map((s) => s.id)),
    };
  });
  if (d.interactive)
    bookGate(d, [id, "shutters"], "Open shutters · " + id, p.shutterOpen, shutters);
  else if (p.shutterOpen) {
    // A sealed, static recipe must use the same initial pose. Isolate just
    // these leaves so the transient hinge metadata never enters the recipe.
    const offset = shutters[0]?.from ?? d.shapes.length;
    const pose = new Draft(d.level, 0, true);
    pose.shapes.push(...d.shapes.splice(offset));
    bookGate(
      pose,
      [id, "shutters"],
      "Shutters",
      p.shutterOpen,
      shutters.map((leaf) => ({ ...leaf, from: leaf.from - offset })),
    );
    d.shapes.push(...pose.shapes);
  }
}
/** Piecewise lintel with continuous interpolation from a mitred pediment
 * to an elliptical kokoshnik. The lower plank always carries the remaining
 * cutwork, even if the crown is stripped by weathering. */
function crown(e: Elevation, p: Izba, o: Bore, masonry: boolean) {
  const { x, y, w, h, id } = o,
    { d } = e,
    r = w / 2 + p.trim * 1.24,
    top = y + h;
  const rise = Math.min(0.31, r * 0.46) * (masonry ? p.arch : p.crest),
    course = masonry ? "brick" : "trim";
  const origin = top + 0.071;
  const segments = d.level === 1 ? 4 : 12;
  const up = (s: number) =>
    rise * ((1 - p.curve) * (1 - Math.abs(s)) + p.curve * Math.sqrt(Math.max(0, 1 - s * s)));
  const spot = (s: number) => e.at(x + s * r, origin + up(s), 0.084);
  if (rise > 0.01)
    for (let i = 0; i < segments; i++) {
      const f = (i * 2) / segments - 1,
        g = ((i + 1) * 2) / segments - 1;
      d.beam(
        id + ".bow",
        masonry ? "BrickArch" : "CarvedCrown",
        course,
        spot(f),
        spot(g),
        masonry ? 0.1 : 0.058,
        0.1,
        { parent: id },
      );
      if (!masonry)
        d.face(
          id + ".shield",
          "CarvedCrown",
          "accent",
          [e.nx, 0, e.nz],
          [
            e.at(x + f * r, top + 0.02, 0.061),
            e.at(x + g * r, top + 0.02, 0.061),
            e.at(x + g * r, origin + up(g), 0.061),
            e.at(x + f * r, origin + up(f), 0.061),
          ],
          { parent: id },
        );
    }
  if (d.level || masonry || p.lace === 0) return;
  const n = 2 * Math.floor(p.lace * 6) + 1;
  for (let i = 0; i < n; i++) {
    const part = id + ".dentils",
      s = ((i + 0.5) * 2) / n - 1;
    if (d.random(id + ".lace" + String(i)) < p.damage * 0.62) continue;
    const u = x + s * r,
      l = Math.min(0.1, (1.1 * r) / n);
    // A wedge of carved trim on the field, not a painted lighting motif.
    const v = origin + up(s);
    d.box(part, "CarvedMotif", "trim", e.at(u, v - 0.035, 0.123), [l * 0.82, l * 0.82, 0.024], {
      parent: id,
      rotateY: e.yaw,
      rotateZ: Math.PI / 4,
    });
    if (i % 2)
      d.box(part, "CarvedMotif", "trim", e.at(u, v + 0.036, 0.081), [0.029, 0.093, 0.064], {
        parent: id,
        rotateY: e.yaw,
      });
  }
}
/** @param o - Measured opening. @param boarded - A closed window gets fixed
 * repair boards rather than moving leaves. @param shutter - Pair fits the bay.
 * @param masonry - A brick eyebrow replaces the timber crown. All reveals meet
 * the window plane, and closed glass alone receives room parallax. */
export function windowBay(
  e: Elevation,
  p: Izba,
  o: Bore,
  boarded: boolean,
  shutter: boolean,
  masonry: boolean,
) {
  const { d } = e,
    { x, y, w, h, id } = o,
    mid = y + h / 2,
    f = p.frame;
  d.group(id, "Window", e.at(x, mid), id.slice(0, id.lastIndexOf(".")));
  e.box(id, id + ".pane", "WindowPane", "glass", x, mid, -0.054, w, h, 0.014, !!p.interior);
  for (const sign of [-1, 1]) {
    const key = id + (sign < 0 ? ".l" : ".r");
    e.box(
      id,
      key + ".jamb",
      "WindowFrame",
      "light",
      x + sign * (w / 2 - f / 2),
      mid,
      -0.052,
      f,
      h,
      0.211,
    );
    e.box(
      id,
      key + ".casing",
      "WindowTrim",
      masonry ? "plaster" : "trim",
      x + sign * (w / 2 + p.trim * 0.45),
      mid,
      0.008,
      p.trim,
      h + 0.12,
      0.15,
    );
    if (!d.level && !masonry) {
      e.box(
        id,
        key + ".fillet",
        "WindowTrim",
        "accent",
        x + sign * (w / 2 + p.trim * 0.6),
        mid,
        0.087,
        p.trim * 0.27,
        h + 0.15,
        0.024,
      );
      if (p.lace > 0)
        for (let j = 0; j < 5; j++) {
          const wide = Math.min(0.062, p.trim * 0.39);
          d.box(
            key + ".beads",
            "CarvedMotif",
            "trim",
            e.at(x + sign * (w / 2 + p.trim * 0.6), mid + h * (j - 2) * 0.182, 0.104),
            [wide, wide, 0.022],
            { parent: id, rotateY: e.yaw, rotateZ: Math.PI * 0.25 },
          );
        }
    }
  }
  e.box(
    id,
    id + ".sill",
    "WindowSill",
    masonry ? "plaster" : "trim",
    x,
    y,
    -0.008,
    w + 2.56 * p.trim,
    0.1,
    0.302,
  );
  e.box(
    id,
    id + ".lintel",
    "Lintel",
    masonry ? "plaster" : "trim",
    x,
    y + h + 0.024,
    -0.01,
    w + 2.39 * p.trim,
    0.14,
    0.28,
  );
  if (d.level < 2) {
    for (let j = 1; j < p.lights; j++)
      e.box(
        id,
        id + ".m" + String(j),
        "GlazingBar",
        "light",
        x + w * (j / p.lights - 0.5),
        mid,
        -0.022,
        f * 0.79,
        h,
        0.054,
      );
    for (let j = 0; j < p.transoms; j++) {
      const v = y + h * (1 - p.upperLight) * (1 - j / p.transoms);
      e.box(id, id + ".h" + String(j), "GlazingBar", "light", x, v, -0.014, w, f * 0.77, 0.052);
    }
    crown(e, p, o, masonry);
    if (!masonry && p.lace > 0.1) {
      e.box(
        id,
        id + ".apron",
        "CarvedApron",
        "accent",
        x,
        y - 0.105,
        0.039,
        w + p.trim * 1.45,
        0.14,
        0.099,
      );
      if (!d.level) {
        const count = 1 + 2 * Math.round(4 * p.lace);
        for (let k = 0; k < count; k++) {
          if (d.random(id + ".drop" + String(k)) < p.damage * 0.75) continue;
          const u = x + w * ((k + 0.5) / count - 0.5),
            r = Math.min(0.053, (0.31 * w) / count);
          d.box(
            id + ".scallop",
            "CarvedApron",
            "trim",
            e.at(u, y - 0.148, 0.085),
            [r * 1.45, r * 1.45, 0.041],
            { parent: id, rotateY: e.yaw, rotateZ: Math.PI * 0.25 },
          );
        }
      }
    }
  }
  if (boarded) {
    const n = 3 + Math.round(4 * p.abandonment);
    for (let j = 0; j < n; j++) {
      const v = y + (h * (j + 0.5)) / n,
        slope = (d.random(id + ".tilt" + String(j)) - 0.5) * 0.19;
      d.beam(
        id + ".board" + String(j),
        "WindowBoard",
        "worn",
        e.at(x - w / 2 - p.trim * 0.8, v - slope, 0.127),
        e.at(x + w / 2 + p.trim * 0.8, v + slope, 0.127),
        (h / n) * 0.79,
        0.064,
        { parent: id },
      );
    }
  } else if (shutter) leaves(e, p, o);
}
