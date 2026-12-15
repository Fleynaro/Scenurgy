import { article } from "../../technical/builder";
import { lanternCase } from "./housing";

/** Indoor carry lantern with enclosed glazing, separate burner, cast frame, vented roof and bail. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "lantern",
  name: "Lantern",
  description:
    "Indoor carry lantern with enclosed glazing, separate burner, cast frame, vented roof and bail.",
  category: "Lighting",
  axes: {
    width: [85, 269, 156, 1, "mm", "Frame width."],
    depth: [79, 208, 138, 1, "mm", "Frame depth."],
    height: [115, 419, 227, 1, "mm", "Glazing compartment height."],
    post: [5, 19, 10, 1, "mm", "Width of corner stock."],
    roof: [24, 118, 66, 1, "mm", "Height of the tapered rain cap."],
    bail: [0, 148, 83, 1, "mm", "Loop rise. Zero removes the handle."],
    crossbars: [0, 5, 2, 1, "", "Horizontal rails per glazed face."],
    ventCount: [3, 13, 7, 1, "", "Upper vent count on each side."],
    lightColor: [0, 0xffffff, 0xffd58d, 1, "", "Emissive glass colour, packed sRGB8."],
    brightness: [
      0,
      2,
      0.58,
      0.01,
      "",
      "Self-emission, not a scene light or luminous flux. Zero gives an unlit material.",
    ],
  },
  examples: [
    [
      "Carriage lantern",
      "Bronze-coloured frame and a tall carrying bail.",
      { paint: 0x5e6051, trim: 0xc69a55, metallic: 0.65, lightColor: 0xffad4f },
    ],
    [
      "Utility light",
      "Short square body with a cool emitter and one rail.",
      {
        width: 184,
        depth: 184,
        height: 159,
        bail: 51,
        crossbars: 1,
        paint: 0xad3d32,
        trim: 0x222b39,
        lightColor: 0xe5f4ff,
      },
    ],
    [
      "Hanging glass",
      "Tall narrow glazing, fine corner posts and a high cap.",
      {
        width: 121,
        height: 352,
        depth: 119,
        roof: 108,
        post: 6,
        crossbars: 4,
        bail: 113,
        paint: 0x323b41,
        trim: 0xd0ac77,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, roof, bail } = p;
    const { r } = lanternCase(g, p);
    g.rod("burner.stand", "accent", [0, 24, 0], [0, 24 + 0.22 * h, 0], r * 0.32, r * 0.21);
    g.oval("burner.core", "glow", [0, 23 + 0.44 * h, 0], [r * 0.17, h * 0.24, r * 0.17]);
    // The same fixed burner head supports warm and cool replacement stock.
    g.practical(
      "burner",
      "burner.core",
      [0, 23 + 0.44 * h, 0],
      p.lightColor,
      1.04,
      0.42,
      p.brightness || 0.58,
      p.brightness > 0,
      "Lantern power",
    );
    if (bail)
      g.path(
        "handle.bail",
        "shell",
        (t) => [w * (t - 0.5), h + 35 + (roof + bail) * 4 * t * (1 - t), 0],
        Math.min(5, (0.1 * w * w) / (roof + bail)),
        32,
      );
  },
});
