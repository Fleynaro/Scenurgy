import type { Vec3 } from "@scenurgy/contracts";
import type { Plan } from "./plan";
import { type Jig, aft, down, signs, tau } from "./stock";

/** Carve a rectangular crew opening all the way through the rear wall.
 * The round seal above it is ornament, not the clearance profile. */
function crew(w: Jig, { w: half, h, d, c, auxiliary }: Plan) {
  const x = c.crewOffset,
    y = c.doorHeight,
    r = c.doorWidth / 2,
    id = "crew";
  w.partAt(id, "door", [x, 0, d]);
  for (const s of signs) {
    const side = id + (s < 0 ? ".left" : ".right"),
      span = half - s * x - r;
    const service = c.service && s * auxiliary > 0;
    // Subtract the optional opening in BOTH the structural panel and the
    // decorative low dado. All faces terminate before the finished plane.
    const wall = (
      name: string,
      centre: number,
      span: number,
      top: number,
      z: number,
      thick: number,
      dressed: boolean,
    ) => {
      const course = (suffix: string, a: number, b: number, base: number) => {
        w.box(
          name + suffix,
          "panel",
          dressed ? "frame" : "wall",
          [(a + b) / 2, (top + base) / 2, z],
          [b - a, top - base, thick],
          !dressed,
        );
      };
      const l = centre - span / 2,
        right = centre + span / 2;
      if (!service) course("", l, right, 0);
      else {
        course(".first", l, auxiliary - 1.2, 0);
        course(".lintel", auxiliary - 1.2, auxiliary + 1.2, 2.8);
        course(".last", auxiliary + 1.2, right, 0);
      }
    };
    wall(side, x + s * (r + span / 2), span, h, d - 0.25, 0.5, false);
    w.box(
      side + ".post",
      "brace",
      "frame",
      [x + s * (r + 0.42), y * 0.58, d - 0.69],
      [0.84, y * 1.16, 0.52],
      true,
    );
    w.box(
      side + ".edge",
      "trim",
      "steel",
      [x + s * (r + 0.08), y * 0.52, d - 0.97],
      [0.105, y * 1.04, 0.1],
    );
    w.box(
      side + ".glow",
      "light",
      "warm",
      [x + s * (r + 0.37), y * 0.52, d - 0.962],
      [0.045, y * 0.77, 0.06],
    );
    if (service) {
      const id = "service";
      w.partAt(id, "door", [auxiliary, 0, d]);
      for (const segment of signs) {
        const stem = id + (segment < 0 ? ".left" : ".right");
        w.box(
          stem,
          "brace",
          "steel",
          [auxiliary + segment * 1.31, 1.4, d - 0.76],
          [0.22, 2.8, 0.28],
          true,
        );
        if (c.doorClosed) {
          w.box(
            stem + ".leaf",
            "leaf",
            "frame",
            [auxiliary + segment * 0.6, 1.4, d - 0.35],
            [1.2, 2.8, 0.28],
            true,
          );
          w.box(
            stem + ".insert",
            "insert",
            "steel",
            [auxiliary + segment * 0.6, 1.4, d - 0.5],
            [0.95, 1.52, 0.04],
          );
        }
      }
      w.box(
        id + ".lintel",
        "bezel",
        "frame",
        [auxiliary, 2.96, d - 0.76],
        [2.84, 0.32, 0.28],
        true,
      );
      w.box(
        id + ".indicator",
        "indicator",
        c.doorClosed ? "warm" : "light",
        [auxiliary, 2.96, d - 0.91],
        [1.12, 0.064, 0.04],
      );
    }
    // Coffer courses continue along the rear wings beyond each shoulder.
    const run = span - r * 0.3 - 6.5;
    const wingX = x + s * (r + r * 0.3 + 6.5 + run / 2);
    wall(side + ".dado", wingX, run, h * 0.45, d - 0.56, 0.14, true);
    w.box(side + ".grille", "vent", "shadow", [wingX, h * 0.505, d - 0.58], [run, h * 0.09, 0.19]);
    const count = w.lod === 2 ? 0 : Math.ceil(c.louvers * run * (w.lod === 1 ? 0.045 : 0.09));
    for (let i = 0; i < count; i++) {
      w.box(
        side + ".fin" + String(i),
        "fin",
        "wall",
        [wingX + run * ((i + 0.5) / count - 0.5), h * 0.505, d - 0.69],
        [0.075, h * 0.081, 0.08],
      );
    }
    for (const [i, k] of [0.458, 0.553, 0.82].entries())
      w.box(
        side + ".band" + String(i),
        "trim",
        "steel",
        [wingX, h * k, d - 0.63],
        [run, 0.07, 0.14],
      );
    // High lateral shoulders flare from each jamb into the crown.
    const px = (u: number, v: number): Vec3 => [x + s * (r + 0.1 + u), v, d - 0.64];
    for (let i = 0; i < 12; i++) {
      const at = (k: number) => {
        const t = (k * Math.PI) / 24;
        return px(6 * (1 - Math.cos(t)), y + 0.4 + 4 * Math.sin(t));
      };
      w.patch(
        side + ".arch",
        "arch",
        "frame",
        aft,
        at(i),
        at(i + 1),
        px(6 * (1 - Math.cos(((i + 1) * Math.PI) / 24)), h - 0.85),
        px(6 * (1 - Math.cos((i * Math.PI) / 24)), h - 0.85),
      );
    }
    for (let i = 0; i < 3; i++) {
      const lx = x + s * (3 + i * 3.3),
        ly = h * 0.7,
        light = side + ".light" + String(i);
      w.box(light, "bezel", "shadow", [lx, ly, d - 0.73], [1.64, 0.48, 0.22]);
      for (const f of signs)
        w.box(
          light + (f < 0 ? ".cellA" : ".cellB"),
          "light",
          "light",
          [lx + f * 0.32, ly, d - 0.86],
          [0.58, 0.18, 0.08],
        );
    }
  }
  w.box(id + ".spine", "plate", "frame", [x, (y + h) / 2, d - 0.55], [r * 2 + 0.25, h - y, 0.14]);
  w.box(id + ".header", "arch", "wall", [x, (h + y) / 2, d - 0.25], [r * 2, h - y, 0.5], true);
  w.box(id + ".jamb", "plate", "frame", [x, y + 0.55, d - 0.7], [2 * r + 0.34, 1.1, 0.5], true);
  w.box(id + ".light", "light", "warm", [x, y + 0.24, d - 0.97], [r * 1.45, 0.07, 0.09]);
  const centre = y + r + 1.09;
  const emblem = (
    name: string,
    rad: number,
    k: number,
    paint: "steel" | "frame" | "guide" | "light",
    z: number,
  ) => {
    w.ring(id + ".crest." + name, "crest", paint, [x, centre, d - z - 0.16], rad, k, aft);
  };
  emblem("outer", r + 0.88, 0, "steel", 0.68);
  emblem("inset", r + 0.69, 0, "frame", 0.693);
  emblem("seal", r + 0.52, r * 0.71, "guide", 0.71);
  emblem("oculus", r * 0.53, r * 0.36, "steel", 0.73);
  emblem("eye", r * 0.29, 0, "light", 0.74);
}

/** Deep haunches ease from vertical posts into the suspended roof. All
 * courses share the same corner stations, so a changed width never shears
 * either side of the arch or leaves a slice behind the grille. */
function walls(w: Jig, { w: half, h, d, c }: Plan) {
  const pitch = c.depth / c.bays;
  for (const s of signs) {
    const side = s < 0 ? "west" : "east";
    w.box(side, "bank", "wall", [s * (half + 0.25), h / 2, 0], [0.5, h, c.depth], true);
    for (let i = 0; i < c.bays; i++) {
      const id = side + ".bay" + String(i),
        z = pitch * (i + 0.5) - d;
      const face = (
        name: string,
        role: "vent" | "fin" | "panel" | "light" | "bezel" | "indicator",
        paint: "wall" | "frame" | "shadow" | "light" | "steel" | "warm",
        u: number,
        y: number,
        a: number,
        b: number,
        t: number,
      ) => {
        w.box(id + "." + name, role, paint, [s * (half - t), y, z + u], [0.08, b, a]);
      };
      w.partAt(id, "panel", [s * half, 0, z]);
      face("recess", "panel", "frame", 0, h * 0.235, pitch - 0.25, h * 0.44, 0.05);
      face("band", "vent", "shadow", 0, h * 0.51, pitch - 0.2, h * 0.095, 0.08);
      const n = w.lod === 2 ? 0 : w.lod === 1 ? Math.ceil(c.louvers / 2) : c.louvers;
      for (let j = 0; j < n; j++)
        face(
          "fin" + String(j),
          "fin",
          "steel",
          (pitch - 0.7) * ((j + 0.5) / n - 0.5),
          h * 0.51,
          ((pitch - 0.7) / n) * 0.24,
          h * 0.08,
          0.13,
        );
      face("bezel", "bezel", "shadow", 0, h * 0.64, 1.7, 0.46, 0.15);
      for (const f of signs)
        face(f < 0 ? "lampA" : "lampB", "light", "light", f * 0.32, h * 0.64, 0.54, 0.17, 0.2);
      if (w.lod !== 2) {
        face("terminal", "bezel", "shadow", 0, 1.6, 0.87, 1.05, 0.15);
        face("display", "indicator", "light", 0, 1.75, 0.63, 0.31, 0.2);
        for (let j = 0; j < 4; j++)
          face(
            "pilot" + String(j),
            "indicator",
            j === 3 ? "warm" : "steel",
            -0.23 + j * 0.149,
            1.42,
            0.09,
            0.09,
            0.202,
          );
      }
    }
    for (let i = 1; i < c.bays; i++) {
      const id = side + ".rib" + String(i),
        z = i * pitch - d;
      const g = h * c.haunch;
      w.box(id, "brace", "frame", [s * (half - 0.49), (h - g) / 2, z], [0.98, h - g, c.rib], true);
      const point = (i: number, f: number, outer = false): Vec3 => {
        const t = (tau * i) / 48;
        return [
          s * (half - (outer ? 0 : 0.98 + g * (1 - Math.cos(t)))),
          h - g + g * Math.sin(t),
          z + (f * c.rib) / 2,
        ];
      };
      for (let j = 0; j < 12; j++) {
        const t = (tau * (j + 0.5)) / 48;
        w.patch(
          id,
          "brace",
          "frame",
          [-s * Math.cos(t), -Math.sin(t), 0],
          point(j, -1),
          point(j, 1),
          point(j + 1, 1),
          point(j + 1, -1),
          true,
        );
        for (const f of signs)
          w.patch(
            id,
            "brace",
            "frame",
            [0, 0, f],
            point(j, f),
            point(j + 1, f),
            point(j + 1, f, true),
            point(j, f, true),
            true,
          );
      }
      w.box(
        id + ".rail",
        "trim",
        "steel",
        [s * (half - 1), h * 0.27, z],
        [0.08, h * 0.51, c.rib * 0.55],
      );
    }
  }
}

function roof(w: Jig, { c, h, d }: Plan) {
  w.box("roof", "roof", "frame", [0, h + 0.22, 0], [c.width + 1, 0.44, c.depth], true);
  for (let i = 1; i < c.bays; i++) {
    const z = (i * c.depth) / c.bays - d;
    w.box("roof.beam" + String(i), "brace", "shadow", [0, h - 0.2, z], [c.width, 0.4, c.rib], true);
  }
  const r = c.bowl,
    id = "roof.bowl";
  w.lathe(id, "bowl", "frame", [0, h - 1, 0], r, r, 1, true);
  w.lathe(id + ".skirt", "housing", "steel", [0, h - 2.12, 0], r * 0.71, r, 1.12, true);
  w.lathe(id + ".bowl", "bowl", "frame", [0, h - 2.66, 0], r * 0.34, r * 0.71, 0.54, true);
  w.lathe(id + ".rim", "trim", "guide", [0, h - 2.86, 0], r * 0.34, r * 0.34, 0.2, true);
  w.ring(id + ".diffuser", "light", "light", [0, h - 2.86, 0], r * 0.34, 0, down, 0, tau, true);
  w.ring(id + ".band", "trim", "shadow", [0, h - 2.87, 0], r * 0.26, 0, down);
  for (let i = 0; i < 12; i++) {
    const t = (tau * i) / 12,
      x = r * 0.6 * Math.cos(t),
      z = r * 0.6 * Math.sin(t);
    w.ring(id + ".dot" + String(i), "indicator", "light", [x, h - 2.46, z], 0.1, 0, down);
  }
}
/** The room has no prescribed Temple neighbours or aircraft meshes. */
export function envelope(w: Jig, p: Plan) {
  walls(w, p);
  crew(w, p);
  roof(w, p);
}
