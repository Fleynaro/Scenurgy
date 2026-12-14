import { article } from "../../technical/builder";

/** Household joinery mallet with a through handle, cast central eye and interchangeable face caps. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "hammer",
  name: "Workshop hammer",
  description:
    "Household joinery mallet with a through handle, cast central eye and interchangeable face caps.",
  category: "Workshop",
  axes: {
    length: [176, 489, 329, 1, "mm", "Handle reach from the centre eye."],
    span: [65, 181, 121, 1, "mm", "Head length across both faces."],
    radius: [15, 44, 26, 1, "mm", "Diameter control expressed as the face radius."],
    grip: [9, 25, 16, 1, "mm", "Handle radius at the heel."],
    taper: [0.5, 1, 0.78, 0.01, "", "Relative shaft radius at the head."],
    sleeve: [0.1, 0.8, 0.43, 0.01, "", "Fraction of the handle under the grip."],
    bands: [0, 14, 6, 1, "", "Raised rings along the grip."],
    caps: [4, 31, 15, 1, "mm", "Width of the soft striking caps before fitting."],
  },
  examples: [
    [
      "Joinery mallet",
      "Cylindrical soft faces and a long molded grip.",
      { paint: 0x30445a, trim: 0xedb442 },
    ],
    [
      "Craft mallet",
      "Short turned handle and small unbanded grip.",
      {
        length: 198,
        span: 78,
        radius: 17,
        grip: 10,
        bands: 0,
        sleeve: 0.28,
        paint: 0xad734a,
        trim: 0xdfcc93,
      },
    ],
    [
      "Flooring mallet",
      "Wide replaceable pads with a heavy ribbed grip.",
      {
        length: 422,
        span: 163,
        radius: 39,
        grip: 21,
        sleeve: 0.58,
        bands: 11,
        caps: 27,
        paint: 0xa95338,
        trim: 0x353839,
      },
    ],
  ],
  make(g, p) {
    const { length: l, span, radius: r, grip, taper, sleeve, bands, caps } = p;
    const x = l * 0.43,
      start = x - l,
      pad = Math.min(caps, span * 0.245);
    g.rod(
      "shaft.core",
      "wood",
      [start, 0, 0],
      [x + r * 0.82, 0, 0],
      grip,
      Math.min(r * 0.7, grip * taper),
    );
    g.rod("grip.sleeve", "shell", [start, 0, 0], [start + l * sleeve, 0, 0], grip * 1.18, grip);
    g.rod("head.eye", "steel", [x, 0, -span / 2 + pad], [x, 0, span / 2 - pad], r * 0.94);
    for (const side of [-1, 1])
      g.rod(
        "head.cap" + String(side),
        "accent",
        [x, 0, side * (span / 2 - pad)],
        [x, 0, (side * span) / 2],
        r,
        r * 0.96,
      );
    // Centre the raised bands within the sleeve so changing their count does not alter the grip length.
    for (let i = 0; i < bands; i++) {
      const t = (i + 0.5) / bands,
        a = start + t * l * sleeve,
        rs = grip * (1.25 - 0.18 * t);
      g.rod("grip.band" + String(i), "rubber", [a - 1, 0, 0], [a + 1, 0, 0], rs, rs, 1, true);
    }
  },
});
