import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";
import { turn } from "../../technical/mesh";

/** Ported loudspeaker with concentric woofer surrounds, recessed cones and a separate tweeter. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "loudspeaker",
  name: "Loudspeaker",
  description:
    "Ported loudspeaker with concentric woofer surrounds, recessed cones and a separate tweeter.",
  category: "Electronics",
  axes: {
    width: [116, 390, 218, 1, "mm", "Cabinet width."],
    height: [190, 930, 432, 1, "mm", "Cabinet height."],
    depth: [86, 380, 247, 1, "mm", "Enclosure depth."],
    woofers: [1, 4, 2, 1, "", "Number of low-frequency drivers."],
    fill: [0.55, 0.94, 0.87, 0.01, "", "Driver diameter as a fraction of its available cell."],
    tweeter: [16, 64, 34, 1, "mm", "High-frequency driver radius subject to fit."],
    port: [0, 26, 17, 1, "mm", "Bass vent radius. Zero selects a sealed front."],
    screws: [3, 8, 6, 1, "", "Fasteners around each woofer."],
  },
  examples: [
    [
      "Bookshelf pair component",
      "Two drivers and a small front reflex vent.",
      { paint: 0x81543c, trim: 0xc6b29a },
    ],
    [
      "Compact sealed box",
      "Short enclosure with one driver and no port.",
      { width: 158, height: 237, depth: 157, woofers: 1, port: 0, paint: 0x394557, trim: 0xe8aa56 },
    ],
    [
      "Floor column",
      "Four vertically stacked cones in a tall enamel cabinet.",
      {
        height: 897,
        width: 225,
        depth: 308,
        woofers: 4,
        fill: 0.93,
        paint: 0xedeae2,
        trim: 0x455060,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, woofers, fill, tweeter, port, screws } = p;
    const z = d / 2,
      treble = Math.min(tweeter, w * 0.26, h * 0.105);
    g.box("cabinet.box", "shell", [0, h / 2, 0], [w, h, d], 7);
    g.box("cabinet.baffle", "rubber", [0, h / 2, z], [w * 0.91, h * 0.957, 8], 3);
    const pitch = (0.676 * h) / woofers,
      r = Math.min(w * 0.43, pitch * 0.49) * fill;
    for (let i = 0; i < woofers; i++) {
      const y = h * 0.078 + (i + 0.5) * pitch,
        id = "drivers.woofer" + String(i);
      g.rod(id + ".cone", "accent", [0, y, z + 3], [0, y, z + 12], r, r * 0.88);
      g.loop(id + ".surround", "ink", [0, y, z + 10], "xy", r * 0.82, r * 0.82, r * 0.125);
      g.oval(id + ".dustCap", "rubber", [0, y, z + 11], [r * 0.34, r * 0.34, r * 0.21], 1);
      if (g.interactive) {
        // Inspection excursion: the chassis, surround and fasteners stay
        // put. The flexible cone changes its axial depth from the clamped
        // seat; the rigid centre cap follows its tip without being stretched.
        const amplitude = Math.min(3, r * 0.09);
        g.joint({
          path: [id],
          id: "travel",
          label: "Woofer " + String(i + 1) + " excursion",
          initial: 0.5,
          durationTicks: 18,
          stops: detents(["Inward", "Relaxed", "Outward"]),
          motions: [
            {
              root: id + ".cone",
              kind: "axialScale",
              axis: [0, 0, 1],
              anchor: [0, y, z + 3],
              initialScale: 1 - amplitude / 9,
              finalScale: 1 + amplitude / 9,
            },
            { root: id + ".dustCap", kind: "translate", delta: [0, 0, 2 * amplitude] },
          ],
        });
      }
      for (let j = 0; j < screws; j++) {
        const x = Math.cos((turn * j) / screws) * r * 0.96,
          sy = y + Math.sin((turn * j) / screws) * r * 0.96;
        g.rod(
          id + ".screw" + String(j),
          "steel",
          [x, sy, z + 3],
          [x, sy, z + 9],
          r * 0.038,
          r * 0.038,
          0,
          true,
        );
      }
    }
    g.rod("drivers.tweeter", "steel", [0, h * 0.866, z + 3], [0, h * 0.866, z + 9], treble);
    g.oval(
      "drivers.dome",
      "ink",
      [0, h * 0.866, z + 9],
      [treble * 0.67, treble * 0.67, treble * 0.33],
      1,
    );
    if (port)
      g.rod(
        "baffle.vent",
        "ink",
        [w * 0.327, h * 0.91, z + 3],
        [w * 0.327, h * 0.91, z + 7],
        Math.min(port, w * 0.08, h * 0.061),
      );
  },
});
