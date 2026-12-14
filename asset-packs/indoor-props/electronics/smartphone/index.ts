import { push } from "../../technical/actuators";
import { article } from "../../technical/builder";

/** A thin glazed handset with configurable bezels, rear optics, side keys and earpiece. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "smartphone",
  name: "Smartphone",
  description:
    "A thin glazed handset with configurable bezels, rear optics, side keys and earpiece.",
  category: "Electronics",
  axes: {
    width: [51, 108, 74, 1, "mm", "Narrow side of the handset."],
    length: [95, 204, 153, 1, "mm", "Long side of the handset."],
    thickness: [5, 23, 9, 1, "mm", "Body below the lens module."],
    rim: [1, 10, 3, 1, "mm", "Inset from the long edges."],
    chin: [3, 21, 8, 1, "mm", "Inset from the ends."],
    cameras: [1, 4, 3, 1, "", "Lenses across the rear housing."],
    lens: [3, 9, 7, 1, "mm", "Lens radius before packing."],
    buttons: [0, 4, 2, 1, "", "Raised volume keys."],
  },
  examples: [
    [
      "Glass handset",
      "Thin border, triple optics and polished band.",
      { paint: 0x485967, trim: 0x8ed0de, metallic: 0.75 },
    ],
    [
      "Rugged phone",
      "Wide bumper with twin camera inserts.",
      { thickness: 19, rim: 8, chin: 14, cameras: 2, buttons: 3, paint: 0x293c39, trim: 0xf4ba42 },
    ],
    [
      "Small handset",
      "Single camera, short panel and large lower bezel.",
      { length: 111, width: 58, chin: 16, cameras: 1, paint: 0xeaddc7, trim: 0xb98e69 },
    ],
  ],
  make(g, p) {
    const { width: w, length: d, thickness: h, rim, chin, cameras, lens, buttons } = p;
    // A simple packing bound keeps four wide lens barrels inside even the smallest body.
    const r = Math.min(lens, w / (2.75 * cameras + 0.6));
    if (g.interactive) {
      // Cut a real side slot in the unoccupied rail rather than dragging
      // the trim out of a solid phone. The connector and card are exposed
      // only once the tray has cleared its jamb. Keep the back optic cluster
      // on the opposite end and independent of both tray and side keys.
      const outer = -w / 2,
        reach = w * 0.47,
        slot = Math.min(22, d * 0.19),
        along = d * 0.14;
      const cut = Math.min(4, h * 0.44),
        wall = (h - cut) / 2,
        low = along - slot / 2,
        high = along + slot / 2;
      g.box("case.band.spine", "shell", [reach / 2, h / 2, 0], [w - reach, h, d]);
      g.box(
        "case.band.front",
        "shell",
        [outer + reach / 2, h / 2, (d / 2 + high) / 2],
        [reach, h, d / 2 - high],
      );
      g.box(
        "case.band.rear",
        "shell",
        [outer + reach / 2, h / 2, (low - d / 2) / 2],
        [reach, h, low + d / 2],
      );
      for (const side of [-1, 1]) {
        g.box(
          "case.band.rim" + String(side),
          "shell",
          [outer + reach / 2, h / 2 + (side * (cut + wall)) / 2, along],
          [reach, wall, slot],
        );
      }
      const floor = h / 2 - cut * 0.38;
      g.box(
        "subscriber.rail",
        "steel",
        [outer + reach * 0.47, floor + cut * 0.1, along],
        [reach * 0.94, cut * 0.2, slot - 1],
      );
      g.box("subscriber.cap", "shell", [outer, h / 2, along], [1.2, cut * 0.94, slot - 0.4], 0.18);
      g.box(
        "subscriber.card",
        "dial",
        [outer + reach * 0.37, floor + cut * 0.36, along],
        [reach * 0.56, cut * 0.32, slot * 0.84],
        0.2,
      );
      for (let i = 0; i < 6; i++)
        g.box(
          "subscriber.contact" + String(i),
          "brass",
          [
            outer + reach * (0.21 + (i % 3) * 0.16),
            floor + cut * 0.56,
            along + slot * (i < 3 ? -0.15 : 0.15),
          ],
          [reach * 0.14, cut * 0.1, slot * 0.27],
          0,
          1,
        );
      g.slide("subscriber", "SIM tray", [-reach * 0.8, 0, 0], ["subscriber"]);
    } else g.box("case.band", "shell", [0, h / 2, 0], [w, h, d], 2.7);
    g.box("panel.glass", "screen", [0, h, 0], [w - 2 * rim, 1, d - 2 * chin], 0.4);
    g.box("panel.speaker", "ink", [0, h, -d / 2 + chin * 0.48], [w * 0.31, 0.8, 1.3], 0.3, 1);
    g.box(
      "panel.gesture",
      "accent",
      [0, h + 0.61, d / 2 - chin - 3],
      [w * 0.35, 0.4, 1.1],
      0.15,
      1,
    );
    for (let i = 0; i < cameras; i++) {
      const x = (i - (cameras - 1) / 2) * r * 2.75;
      g.rod("camera.barrel" + String(i), "steel", [x, 0, -d * 0.32], [x, -2, -d * 0.32], r);
      g.rod(
        "camera.optic" + String(i),
        "screen",
        [x, -1.9, -d * 0.32],
        [x, -2.4, -d * 0.32],
        0.8 * r,
        0.8 * r,
        1,
      );
    }
    for (let i = 0; i < buttons; i++)
      g.box(
        "controls.key" + String(i),
        "accent",
        [w / 2, h / 2, (i - (buttons - 1) / 2) * d * 0.14],
        [2, h * 0.5, d * 0.11],
        0.5,
        1,
      );
    for (let i = 0; i < 6; i++)
      g.rod(
        "audio.hole" + String(i),
        "ink",
        [(i - 2.5) * 3, h / 2, d / 2],
        [(i - 2.5) * 3, h / 2, d / 2 + 0.3],
        0.77,
        0.77,
        0,
        true,
      );

    g.display("panel.glass");
    for (let i = 0; i < buttons; i++)
      push(g, "controls.key" + String(i), "Side key " + String(i + 1), [-0.7, 0, 0]);
  },
});
