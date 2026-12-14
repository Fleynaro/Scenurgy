import { selector } from "../../technical/actuators";
import { detents } from "../../technical/detents";
import { article } from "../../technical/builder";

/** Cantilevered sewing head with a feed bed, thread spool, presser foot and hand wheel. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "sewing-machine",
  name: "Sewing machine",
  description:
    "Cantilevered sewing head with a feed bed, thread spool, presser foot and hand wheel.",
  category: "Appliances",
  axes: {
    width: [265, 620, 442, 1, "mm", "Length of the machine bed."],
    depth: [119, 301, 196, 1, "mm", "Bed depth."],
    height: [189, 433, 317, 1, "mm", "Arm height above the base."],
    throat: [0.29, 0.65, 0.52, 0.01, "", "Gap between the needle housing and the upright."],
    bed: [18, 67, 38, 1, "mm", "Thickness of the working platform."],
    wheel: [28, 85, 53, 1, "mm", "Hand-wheel radius."],
    spool: [0, 67, 39, 1, "mm", "Height of thread on the bobbin. Zero leaves an empty spindle."],
    selectors: [0, 4, 2, 1, "", "Stitch-selection controls."],
  },
  examples: [
    [
      "Domestic machine",
      "Enamel case with two stitch selectors.",
      { paint: 0xeee8d8, trim: 0x2b8384 },
    ],
    [
      "Mechanical machine",
      "Dark casting, visible hand wheel and a narrow bed.",
      {
        width: 390,
        bed: 21,
        selectors: 0,
        wheel: 74,
        spool: 54,
        paint: 0x282d30,
        trim: 0xc19d5c,
        metallic: 0.66,
      },
    ],
    [
      "Quilting station",
      "Deep throat and long work bed with extra selectors.",
      {
        width: 582,
        height: 393,
        throat: 0.64,
        selectors: 4,
        depth: 293,
        paint: 0xb5d7d3,
        trim: 0xc54b5b,
      },
    ],
  ],
  make(g, p) {
    const { width: w, depth: d, height: h, throat, bed, wheel, spool, selectors } = p;
    const y = bed + h,
      x = w * 0.347,
      needle = x - w * throat;
    g.box("frame.bed", "shell", [0, bed / 2, 0], [w, bed, d], 8);
    g.box("frame.pillar", "shell", [x, bed + h * 0.5, 0], [w * 0.237, h, d * 0.82], 13);
    g.box(
      "frame.arm",
      "shell",
      [(x + needle) / 2, y - h * 0.134, 0],
      [w * (throat + 0.196), h * 0.28, d * 0.7],
      11,
    );
    g.box("head.housing", "shell", [needle, y - h * 0.255, 0], [w * 0.197, h * 0.52, d * 0.74], 10);
    // Both ends of the needle travel use the same bed datum, including on extended-arm models.
    g.rod("head.needle", "steel", [needle, bed, 0], [needle, bed + h * 0.52, 0], 3);
    g.box("head.presser", "steel", [needle, bed + 5, 0], [22, 9, 34], 2, 1);
    g.rod(
      "drive.wheel",
      "rubber",
      [x + w * 0.103, y - h * 0.23, 0],
      [w * 0.553, y - h * 0.23, 0],
      wheel,
    );
    g.rod(
      "drive.cap",
      "accent",
      [w * 0.553, y - h * 0.23, 0],
      [w * 0.564, y - h * 0.23, 0],
      wheel * 0.56,
      wheel * 0.49,
      1,
    );
    g.rod("thread.spindle", "steel", [x, y, 0], [x, y + spool + 17, 0], 4);
    if (spool) g.rod("thread.bobbin", "accent", [x, y + 3, 0], [x, y + spool + 3, 0], 20);
    for (let i = 0; i < selectors; i++) {
      const r = Math.min(19, (w * throat * 0.26) / selectors);
      g.rod(
        "control.dial" + String(i),
        "accent",
        [needle + w * throat * (0.17 + (0.67 * (i + 0.5)) / selectors), y - h * 0.144, d * 0.34],
        [needle + w * throat * (0.17 + (0.67 * (i + 0.5)) / selectors), y - h * 0.144, d * 0.4],
        r,
        r,
        1,
      );
    }

    if (!g.interactive) return;
    // The visible needle and drive wheel share one half-stroke. The foot,
    // support, bobbin and bed stay fixed. This is not cloth simulation.
    g.joint({
      id: "lift",
      path: ["drive"],
      label: "Needle position",
      initial: 0,
      durationTicks: 21,
      stops: detents(["In bed", "Mid travel", "Raised"]),
      motions: [
        { root: "head.needle", kind: "translate", delta: [0, Math.min(46, h * 0.156), 0] },
        {
          root: "drive",
          kind: "hinge",
          pivot: [w * 0.553, y - h * 0.23, 0],
          axis: [1, 0, 0],
          radians: Math.PI,
        },
      ],
    });

    for (let i = 0; i < selectors; i++)
      selector(
        g,
        "control.dial" + String(i),
        "Stitch selector " + String(i + 1),
        [needle + w * throat * (0.17 + (0.67 * (i + 0.5)) / selectors), y - h * 0.144, d * 0.4],
        Math.min(19, (w * throat * 0.26) / selectors),
      );
  },
});
