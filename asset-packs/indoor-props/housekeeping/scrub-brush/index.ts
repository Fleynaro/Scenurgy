import { design } from "../../home/design";
import { pair, samples, type P } from "../../home/forge";

export default design({
  id: "scrub-brush",
  category: "housekeeping",
  name: "Scrub brush",
  description: "A filleted hardwood block, optional bridge grip and independent bristle groups.",
  tags: ["clean", "brush", "fibre"],
  palette: [0xb68242, 0x613d27, 0xd8aa60],
  controls: {
    length: [175, 115, 249, "Length of the stock.", "mm"],
    width: [69, 49, 102, "Stock width.", "mm"],
    thickness: [22, 13, 35, "Stock thickness.", "mm"],
    height: [37, 23, 61, "Bristle length.", "mm"],
    columns: [13, 7, 19, "Clumps along the brush."],
    rows: [5, 3, 7, "Clumps across the brush."],
    splay: [12, 0, 25, "Outward widening of the footprint.", "%"],
    arch: [43, 0, 69, "Optional bridge rise.", "mm"],
    grip: [10, 6, 15, "Grip radius.", "mm"],
  },
  defaultName: "Scullery brush",
  examples: [
    [
      "Palm block",
      "Short, thick and unhandled.",
      {
        length: 133,
        width: 78,
        thickness: 31,
        arch: 0,
        columns: 15,
        rows: 7,
        splay: 7,
        body: 0xb48a57,
      },
    ],
    [
      "Deck scrubber",
      "High bridge and pronounced splay.",
      { length: 217, width: 82, height: 52, arch: 63, grip: 13, splay: 21, accent: 0xad7c3c },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w, height: h, thickness: b } = p;
    f.panel("stock", "wood", [0, h + 0.5 * b, 0], [l, b, w], w * 0.33);
    // Choose clump thickness from the smaller pitch so a dense brush still
    // resolves into separate groups. The footprint widens only at floor level.
    const size = 0.415 * Math.min(l / p.columns, w / p.rows);
    for (let i = 0; i < p.columns; i++)
      for (let j = 0; j < p.rows; j++) {
        const x = 0.91 * l * ((i + 0.5) / p.columns - 0.5),
          z = 0.88 * w * ((j + 0.5) / p.rows - 0.5);
        const k = 1 + p.splay / 100;
        f.rod(
          "tuft." + String(i) + "." + String(j),
          "fibre",
          [x * k, 0, z * k],
          [x, h, z],
          size,
          size * 0.72,
          ([8, 5, 3] as const)[f.level],
        );
      }
    if (p.arch) {
      f.tube(
        "bridge",
        "handle",
        samples(
          f.steps,
          (t) =>
            [0.345 * l * Math.cos(t * Math.PI), h + b + p.arch * Math.sin(t * Math.PI), 0] as P,
        ),
        p.grip,
      );
      for (const s of pair)
        f.cyl(
          "pin." + String(s),
          "edge",
          p.grip + 1,
          h + b - 1,
          h + b + 5,
          [s * 0.345 * l, 0, 0],
          p.grip,
          1,
          f.wire,
        );
    }
  },
});
