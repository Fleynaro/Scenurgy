import type { Vec3 } from "@scenurgy/contracts";
import {
  cast,
  door,
  faces,
  hands,
  schema,
  socket,
  surface,
  writer,
  type Detail,
  type Sign,
} from "../shared/casting";
import { bulkhead } from "../shared/bulkhead";
import type { StationFinish } from "../shared/finish";
import type { StationWriter } from "../station/writer";

/** Static light installation. No gameplay, targeting, projectiles or damage.
 * End rings are shared by coordinate rather than overlapped for brightness:
 * two neighbouring emissive faces would otherwise betray the seam up close. */
export const fieldProfile = schema({
  ...surface,
  radius: [0.14, 0.68, 0.01, 0.4, "Bright radius (m)", "Glow"],
  haze: [1.1, 2.6, 0.05, 2.25, "Halo radius multiplier", "Glow"],
  span: [20, 156, 0.5, 44, "Span (m)", "Shell"],
  east: [true, "Extend east from well", "Shell"],
  rings: [3, 18, 1, 7, "Light collars", "Shell"],
  projection: [0.25, 0.8, 0.025, 0.425, "Rib projection (m)", "Shell"],
  stations: [4, 24, 1, 8, "Guard intervals", "Deck"],
  strips: [1, 8, 1, 5, "Floor line pairs", "Deck"],
});
type Field = ReturnType<typeof fieldProfile.resolve>;
export type Glow = Pick<Field, "radius" | "haze">;
type LightStyle = Glow & Pick<Field, keyof typeof surface>;

function ribbon(w: StationWriter, x: number, y: number, c: Glow) {
  const n = faces(w, 24, 16, 8),
    a: Vec3 = [-x, y, 0],
    b: Vec3 = [x, y, 0];
  // A fixed two-layer falloff, never a full-scene volumetric pass. Only
  // the core participates in semantic vision. There are no end discs.
  w.tube("ribbon", "light", "jade", a, b, c.radius, n, false);
  w.tube("ribbon.fringe", "light", "mist", a, b, c.radius * c.haze, n, false);
  if (w.lod < 2)
    w.tube("ribbon.skirt", "light", "mist", a, b, c.radius * Math.sqrt(c.haze), n, false);
}
/** Four quadrants around a square cut. Never cover a light port with an
 * opaque wall. A collar is structural; the green decorative film is not. */
function collar(w: StationWriter, s: Sign, x: number, y: number) {
  const u = s * (x - 0.17);
  for (const side of hands) {
    const id = "lip" + String(s) + "." + String(side);
    w.box(id, "frame", "frame", [u, y + side * 2.82, 0], [0.34, 0.36, 6], true);
    w.box(id + ".side", "frame", "alloy", [u, y, side * 2.82], [0.34, 5.28, 0.36], true);
    w.box(id + ".light", "light", "jade", [u - s * 0.18, y + side * 2.82, 0], [0.025, 0.042, 4.6]);
  }
}
/** Independent centre segment seated in the two openings of Hall 1.
 * The bridge, stair and optical skins do not pretend to be each other. */
export async function buildWellInsert(
  lod: Detail,
  style: LightStyle,
  paint: StationFinish,
  halfWidth: number,
) {
  const w = writer(lod, style, paint);
  const ends = hands.map((s) =>
    socket(s === 1 ? "east" : "west", "beam", [s * halfWidth, 0, 0], s),
  );
  return cast(
    w,
    () => {
      for (const s of hands) collar(w, s, halfWidth, 0);
      ribbon(w, halfWidth, 0, style);
    },
    [],
    ends,
    false,
  );
}

/** A section in the YZ plane, extruded along the long local X axis. The
 * full depth is six metres each side; wall tiles stop at the rear walkway.
 * The same arc subdivision defines the physical ribs for every LOD. */
function vault(w: StationWriter, c: Field) {
  const x = c.span / 2,
    h = 1.7;
  const trunc = (i: number, r: number): Vec3 => [
    0,
    h + r * Math.cos((i * Math.PI) / 12),
    r * Math.sin((i * Math.PI) / 12),
  ];
  for (let i = 0; i < 12; i++) {
    const a = trunc(i, 5),
      b = trunc(i + 1, 5),
      n: Vec3 = [0, h - (a[1] + b[1]) / 2, -(a[2] + b[2]) / 2];
    const along = (p: Vec3, u: number): Vec3 => [u, p[1], p[2]];
    const id = (i < 6 ? "roof." : "") + "skin" + String(i);
    w.facet(id, "wall", "wall", n, along(a, -x), along(b, -x), along(b, x), along(a, x), true);
    for (let k = 0; k < c.rings; k++) {
      const prefix = id + ".rib" + String(k),
        u = ((k + 0.5) / c.rings - 0.5) * c.span,
        l = trunc(i, 5 - c.projection),
        r = trunc(i + 1, 5 - c.projection);
      w.facet(
        prefix,
        "frame",
        "frame",
        n,
        along(l, u - 0.27),
        along(r, u - 0.27),
        along(r, u + 0.27),
        along(l, u + 0.27),
        true,
      );
      for (const t of hands) {
        const j = u + t * 0.27;
        w.facet(
          prefix + ".edge" + String(t),
          "plate",
          "alloy",
          [t, 0, 0],
          along(a, j),
          along(b, j),
          along(r, j),
          along(l, j),
          true,
        );
      }
      if (w.lod !== 2 && i % 2 === 0) {
        const p = trunc(i + 0.15, 4.98 - c.projection),
          q = trunc(i + 0.85, 4.98 - c.projection);
        w.facet(
          prefix + ".marker",
          "light",
          i % 4 ? "lamp" : "jade",
          n,
          along(p, u - 0.06),
          along(q, u - 0.06),
          along(q, u + 0.06),
          along(p, u + 0.06),
        );
      }
    }
  }
  // Light and dark receding stripes against the blind rear wall give a
  // walking observer visual scale. Skip the only door unconditionally:
  // a convincing optical transfer matters even when the fitting is light.
  for (let i = 0; i < c.rings; i++) {
    const u = ((i + 0.5) / c.rings - 0.5) * c.span;
    if (Math.abs(u) < 3.2) continue;
    const a = "cabinet" + String(i);
    w.box(a, "frame", "frame", [u, 2.78, -5.7], [0.94, 5.56, 0.13]);
    const n = faces(w, 8, 4, 2);
    for (let k = 0; k < n; k++) {
      const v = 0.3 + ((k + 0.5) * 5) / n;
      w.box(a + ".tile" + String(k), "grille", "ink", [u, v, -5.62], [0.78, 4.7 / n, 0.06]);
      w.box(
        a + ".guide" + String(k),
        "light",
        i % 2 ? "lamp" : "warm",
        [u - 0.11, v, -5.58],
        [0.065, 3.6 / n, 0.03],
      );
      w.box(
        a + ".guideB" + String(k),
        "light",
        i % 2 ? "lamp" : "warm",
        [u + 0.11, v, -5.58],
        [0.065, 3.6 / n, 0.03],
      );
    }
    if (w.lod < 2) w.box(a + ".foot", "frame", "alloy", [u, 0.11, -5.67], [1.03, 0.22, 0.19]);
  }
  // The architectural shoulders and the well below the catwalk are
  // intentionally separate. The stair arrives exactly on y=0.
  w.box("roof.rear", "shell", "frame", [0, h + 5.1, -3], [2 * x, 0.2, 6], true);
  w.box("sump", "deck", "ink", [0, h - 5.1, -3], [2 * x, 0.2, 6], true);
  bulkhead(w, "entry", x, -6, 6.7, [0]);
  w.box("sump.wall", "wall", "ink", [0, -1.65, -5.88], [2 * x, 3.3, 0.24], true);
  w.box("walk", "deck", "deck", [0, -0.1, -4.1], [2 * x, 0.2, 3.8], true);
  for (let i = 0; i < c.strips; i++) {
    const k = "strip" + String(i),
      step = c.span / c.strips,
      u = step * (i + 0.5) - x;
    w.box(k, "light", "lamp", [u, 0.004, -2.54], [step - 0.15, 0.008, 0.08]);
    w.box("roof." + k, "light", "lamp", [u, 6.66, -3.7], [step - 0.17, 0.08, 0.2]);
    w.box(k + ".low", "light", "jade", [u, -3.26, -1.24], [step - 0.25, 0.08, 0.26]);
  }
  for (let n = 0; n <= c.stations; n++) {
    const t = (n / c.stations - 0.5) * (c.span - 0.44);
    w.box("guard" + String(n), "post", "alloy", [t, 0.55, -2.32], [0.17, 1.1, 0.17], true);
  }
  for (const [i, y] of [0.39, 1.1].entries())
    w.box("guard.rail" + String(i), "rail", "alloy", [0, y, -2.32], [2 * x, 0.095, 0.095], true);
  const s: Sign = c.east ? -1 : 1;
  // Only one end connects to the well. Fill everything around its 6 m
  // square and close the outboard end for a safe blind gallery.
  const close = (label: string, y: number, z: number, height: number, depth: number) => {
    w.box(label, "wall", "frame", [s * (x - 0.14), y, z], [0.28, height, depth], true);
  };
  close("return", 1.7, -4.5, 10, 3);
  for (const t of hands) close("end" + String(t), h + t * 4, 0, 2, 6);
  close("outer", 1.7, 4, 10, 2);
  collar(w, s, x, h);
  w.box("terminal", "wall", "ink", [-s * (x - 0.1), 1.7, -0.5], [0.2, 10, 11], true);
  for (let i = 0; i < 3; i++)
    w.tube(
      "terminal.frame" + String(i),
      "frame",
      i % 2 ? "jade" : "alloy",
      [-s * (x - 0.2 - 0.1 * i), 1.7, 0],
      [-s * (x - 0.3 - 0.1 * i), 1.7, 0],
      2.6 - i * 0.54,
      faces(w, 32, 20, 10),
    );
  ribbon(w, x, h, c);
}
export async function buildLightGallery(
  lod: Detail = 1,
  edits: Partial<Field> = {},
  paint?: StationFinish,
) {
  const c = fieldProfile.resolve(lod, edits);
  const s: Sign = c.east ? -1 : 1;
  const at: Vec3 = [(s * c.span) / 2, 1.7, 0];
  const w = writer(lod, c, paint);
  const model = await cast(
    w,
    () => {
      vault(w, c);
    },
    [door("front", [0, 0, -6])],
    [socket("channel", "beam", at, s)],
    c.cutaway,
  );
  return { ...model, at, c };
}
