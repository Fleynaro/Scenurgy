import { type Vec3 } from "@scenurgy/contracts";
import { glazing } from "../hangar";
import {
  cast,
  door,
  faces,
  schema,
  socket,
  surface,
  writer,
  type Detail,
  type Sign,
} from "../shared/casting";
import { bulkhead, pilaster } from "../shared/bulkhead";
import type { StationFinish } from "../shared/finish";

export const overlookProfile = schema({
  ...surface,
  ...glazing,
  width: [5.8, 10, 0.1, 6, "Walkway width (m)", "Structure"],
  height: [5.4, 7, 0.1, 5.6, "Ceiling (m)", "Structure"],
  posts: [2, 12, 1, 5, "Lamp piers", "Detail"],
  conduit: [1, 4, 1, 3, "Ceiling feeds", "Detail"],
  boxes: [0, 5, 1, 3, "Service cases", "Detail"],
});
type Edits = Partial<ReturnType<typeof overlookProfile.resolve>>;
/** The sill height is measured above the gallery's own deck. At assembly
 * the window seats meet at exactly one plane. The host supplies a single
 * pane, preventing both a dark double tint and a duplicate collider. */
export async function buildFlightOverlook(
  lod: Detail = 1,
  edits: Edits = {},
  paint?: StationFinish,
  hostProvidesPane = false,
) {
  const c = overlookProfile.resolve(lod, edits);
  const s: Sign = c.west ? 1 : -1,
    x = c.width / 2,
    z = c.depth / 2,
    h = c.height,
    v = (c.depth * c.window) / 2;
  const window: Vec3 = [s * x, c.sill + c.glassHeight / 2, 0];
  const w = writer(lod, c, paint);
  const model = await cast(
    w,
    () => {
      w.box("walk", "deck", "deck", [0, -0.12, 0], [c.width, 0.24, c.depth], true);
      w.box("roof.cover", "shell", "frame", [0, h + 0.09, 0], [c.width, 0.18, c.depth], true);
      bulkhead(w, "entry", x, -z, h, [0]);
      w.box("end", "wall", "wall", [0, h / 2, z - 0.1], [2 * x, h, 0.2], true);
      w.box("blind", "wall", "wall", [-s * (x - 0.12), h / 2, 0], [0.24, h, 2 * z], true);
      const edge = s * (x - 0.12),
        above = c.sill + c.glassHeight;
      w.box("sill", "frame", "frame", [edge, c.sill / 2, 0], [0.24, c.sill, 2 * z], true);
      w.box("header", "frame", "frame", [edge, (h + above) / 2, 0], [0.24, h - above, 2 * z], true);
      for (const t of [-1, 1])
        w.box(
          "plug" + String(t),
          "wall",
          "frame",
          [edge, window[1], (t * (z + v)) / 2],
          [0.24, c.glassHeight, z - v],
          true,
        );
      if (!hostProvidesPane)
        w.box(
          "window",
          "glass",
          "glass",
          [edge, window[1], 0],
          [0.045, c.glassHeight, 2 * v],
          true,
        );
      for (let i = 0; i <= c.panes; i++) {
        const p = "frame" + String(i);
        w.box(
          p,
          "frame",
          "alloy",
          [edge, window[1], v * ((2 * i) / c.panes - 1)],
          [0.23, c.glassHeight, 0.13],
          true,
        );
      }
      w.box("ledge", "rail", "alloy", [s * (x - 0.26), c.sill, 0], [0.5, 0.1, 2 * v], true);
      for (let i = 0; i < c.posts; i++) {
        const dz = c.depth / c.posts,
          a = (i + 0.5) * dz - z,
          id = "pier" + String(i);
        pilaster(w, id, -s * (x - 0.31), 0.18, a, s, h - 0.4);
        if (lod < 2)
          w.box(id + ".foot", "plate", "ink", [-s * (x - 0.3), 0.2, a], [0.5, 0.4, dz - 0.2]);
      }
      for (let n = 0; n < c.conduit; n++) {
        const u = (n - (c.conduit - 1) * 0.5) * 0.44;
        w.tube(
          "roof.feed" + String(n),
          "pipe",
          "alloy",
          [u, h - 0.2, 0.3 - z],
          [u, h - 0.2, z - 0.21],
          0.154,
          faces(w, 12, 8, 5),
          false,
        );
      }
      // A clear central strip leads from the stair to every viewing bay.
      for (let n = 0; n < c.boxes; n++) {
        const p = "case" + String(n),
          a = z - 1.3 - Math.floor(n / 2) * 0.87,
          y = ((n % 2) + 0.5) * 0.76;
        w.box(p, "shell", "frame", [s * (x - 0.72), y, a], [0.76, 0.76, 0.8], true);
        w.box(p + ".edge", "trim", "alloy", [s * (x - 0.72), y + 0.27, a], [0.78, 0.055, 0.81]);
      }
    },
    [door("front", [0, 0, -z])],
    [socket("observation", "window", window, s)],
    c.cutaway,
  );
  return { ...model, c, window };
}
