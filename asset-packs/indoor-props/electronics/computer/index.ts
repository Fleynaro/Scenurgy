import { push } from "../../technical/actuators";
import { article } from "../../technical/builder";
import { recess, pullout } from "../../technical/recesses";

/** Vented tower with drive caddies, a replaceable fascia, power ring and front connections. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "computer",
  name: "Desktop computer",
  description:
    "Vented tower with drive caddies, a replaceable fascia, power ring and front connections.",
  category: "Electronics",
  axes: {
    width: [150, 310, 210, 1, "mm", "Width across the case."],
    height: [270, 620, 440, 1, "mm", "Case height excluding feet."],
    depth: [250, 580, 415, 1, "mm", "Backplane to fascia depth."],
    bays: [0, 4, 2, 1, "", "Independent media bays above the inlet."],
    vents: [3, 22, 13, 1, "", "Front intake slats."],
    ports: [1, 6, 3, 1, "", "Front connection count."],
    rail: [5, 24, 14, 1, "mm", "Fascia side rail width."],
    feet: [4, 24, 11, 1, "mm", "Isolation pad height."],
  },
  examples: [
    [
      "Graphite tower",
      "Full height two-drive tower with orange controls.",
      { paint: 0x3e4955, trim: 0xff9436, metallic: 0.57 },
    ],
    [
      "Archive workstation",
      "Pale chassis with four removable media bays.",
      { paint: 0xddd5ba, trim: 0x338e86, width: 255, height: 580, bays: 4, ports: 5, vents: 16 },
    ],
    [
      "Mini server",
      "Drive-free narrow enclosure with deep ventilation.",
      { height: 295, depth: 320, bays: 0, vents: 20, rail: 8, paint: 0x116055, trim: 0xffd983 },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, bays, vents, ports, rail, feet } = p;
    const z = d / 2,
      base = feet,
      top = feet + h,
      front = w - 2 * rail;
    // Give an occupied tower a real recessed bay. Do not slide a face
    // off the front of a solid case, or give a drive-free model controls.
    const step = Math.min(38, (h * 0.5 - 12) / Math.max(1, bays));
    if (g.interactive && bays) {
      const height = step * bays,
        upper = top - 52,
        lower = upper - height;
      recess(g, "frame", {
        width: w,
        depth: d,
        bottom: base,
        top,
        x: 0,
        y: upper - height / 2,
        clearWidth: front - 10,
        clearHeight: height,
      });
      for (const [id, lo, hi] of [
        ["top", upper, top - 7.5],
        ["bottom", base + 7.5, lower],
      ] as const)
        g.box("frame.inlay." + id, "rubber", [0, (lo + hi) / 2, z + 2], [front, hi - lo, 6], 2);
      for (let i = 1; i < bays; i++)
        g.box(
          "frame.divider" + String(i),
          "steel",
          [0, upper - i * step, z - d * 0.31],
          [front - 10, 1.5, d * 0.62],
        );
    } else {
      g.box("frame.case", "shell", [0, base + h / 2, 0], [w, h, d], 6);
      g.box("frame.inlay", "rubber", [0, base + h / 2, z + 2], [front, h - 15, 6], 2);
    }
    for (const x of [-1, 1])
      for (const s of [-1, 1])
        g.box(
          "feet.pad" + String(x) + "s" + String(s),
          "rubber",
          [x * w * 0.35, feet / 2, s * d * 0.38],
          [28, feet, 30],
          2,
        );
    g.rod(
      "power.rim",
      "accent",
      [-front * 0.32, top - 29, z + 4],
      [-front * 0.32, top - 29, z + 10],
      13,
    );
    g.rod(
      "power.switch",
      "ink",
      [-front * 0.32, top - 29, z + 9],
      [-front * 0.32, top - 29, z + 12],
      9,
      9,
      1,
    );
    for (let i = 0; i < ports; i++) {
      const x = front * (0.03 + (0.38 * (i + 0.5)) / ports);
      g.box(
        "ports.socket" + String(i),
        "steel",
        [x, top - 29, z + 6],
        [Math.min(12, (0.31 * front) / ports), 8, 3],
        0.6,
        1,
      );
      g.box(
        "ports.slot" + String(i),
        "ink",
        [x, top - 29, z + 8],
        [Math.min(9, (0.22 * front) / ports), 4, 2],
        0,
        0,
      );
    }
    for (let i = 0; i < bays; i++) {
      const y = top - 52 - (i + 0.5) * step;
      const bay = "drives.bay" + String(i);
      if (g.interactive)
        pullout(g, bay, "Drive " + String(i + 1), {
          x: 0,
          y,
          z: z + 4,
          clearWidth: front - 10,
          clearHeight: step - 2,
          depth: Math.min(166, d * 0.6),
        });
      g.box(
        g.interactive ? bay + ".face" : "drives.caddy" + String(i),
        "shell",
        [0, y, z + 7],
        [front - 8, step - 3, 8],
        2,
      );
      g.box(
        g.interactive ? bay + ".latch" : "drives.latch" + String(i),
        "accent",
        [front * 0.32, y, z + 12],
        [18, 4, 3],
        0.8,
        1,
      );
    }
    const opening = h - 76 - step * bays;
    for (let i = 0; i < vents; i++)
      g.box(
        "inlet.slat" + String(i),
        "shell",
        [0, base + 13 + ((i + 0.5) * opening) / vents, z + 6],
        [front - 6, (0.56 * opening) / vents, 4],
        0.7,
        1,
      );
    for (let i = 0; i < 8; i++)
      g.box(
        "panel.slot" + String(i),
        "ink",
        [w / 2, base + h * 0.21 + i * 7, -d * 0.24],
        [1.5, 3, d * 0.29],
        0,
        0,
      );

    g.display("power.rim", "Power indicator", "accent", 0.6);
    push(g, "power.switch", "Power button", [0, 0, -1.6]);
  },
});
