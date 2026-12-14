import { design } from "../../home/design";
import { pair, samples, type P } from "../../home/forge";

export default design({
  id: "bucket",
  category: "housekeeping",
  name: "Bucket",
  description: "A tapered pail with a rolled seam, adjustable bail and fitted grip.",
  tags: ["water", "pail", "bucket"],
  palette: [0x8d9b9d, 0x694523, 0xc8a667],
  controls: {
    radius: [151, 91, 211, "Mouth radius.", "mm"],
    height: [267, 147, 368, "Shell height.", "mm"],
    base: [76, 58, 99, "Lower radius relative to mouth.", "%"],
    gauge: [5, 2, 9, "Wall gauge.", "mm"],
    bail: [174, 104, 263, "Distance from pivot to wire centre.", "mm"],
    angle: [19, 0, 86, "Swing toward the back.", "deg"],
    wire: [4, 2, 8, "Radius of the bail.", "mm"],
    grip: [14, 7, 22, "Grip radius.", "mm"],
    beads: [2, 0, 5, "Stiffening rings."],
  },
  defaultName: "Galvanized pail",
  examples: [
    [
      "Copper pail",
      "Broad vessel with a folded back loop.",
      { radius: 187, height: 197, body: 0xb5653a, angle: 70, bail: 208, wire: 6, beads: 3 },
    ],
    [
      "Utility bucket",
      "Tall straight sides and a high bail.",
      { height: 327, radius: 134, base: 90, angle: 0, bail: 212, body: 0x3c7586, beads: 1 },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, gauge: w } = p;
    const b = (r * p.base) / 100;
    f.turn("pail", "steel", [
      [0, 0],
      [b, 0],
      [r, h],
      [r - w, h],
      [b - w, w],
      [0, w],
    ]);
    f.ring("heel", "edge", b, 4, 4);
    f.ring("lip", "edge", r, h, w * 0.8);
    // Rotate about the pivot axis. Reserve at least the opening radius when
    // the bail folds down, otherwise a narrow loop would pass through the wall.
    const a = (p.angle * Math.PI) / 180,
      // A retained arc must clear the rolled lip over the entire sweep,
      // not only at its authored angle. Fit in the final transverse frame
      // before undoing Forge's Z stretch to keep its rigid length.
      depth = f.live ? p.depth / 100 : 1,
      pin = f.live ? r + p.wire + w + 5 : r + 5,
      L = f.live
        ? Math.max(p.bail, (r * depth + p.grip + w + 6) / 0.92)
        : Math.max(p.bail, r * Math.sin(a) + p.grip);
    const bend = (t: number): P => [
      pin * Math.cos(t * Math.PI),
      0.91 * h + L * Math.sin(t * Math.PI) * Math.cos(a),
      (-L * Math.sin(t * Math.PI) * Math.sin(a)) / depth,
    ];
    f.tube("bail", "edge", samples(f.live ? Math.max(12, f.steps) : f.steps, bend), p.wire);
    f.tube(
      "grip",
      "handle",
      samples(f.steps / 2, (t) => bend(0.386 + t * 0.228)),
      p.grip,
    );
    for (const s of pair)
      f.rod(
        "pivot." + String(s),
        "edge",
        [s * (r - 12), 0.91 * h, 0],
        [s * (pin + 6), 0.91 * h, 0],
        10,
      );
    for (let i = 0; i < p.beads && f.level < 2; i++) {
      const t = 0.11 + i * 0.082;
      f.ring("band." + String(i), "edge", b + (r - b) * t, h * t, 3);
    }
    f.live?.add({
      id: "swing",
      path: ["bail"],
      label: "Fold bail",
      initial: p.angle / 86,
      durationTicks: 49,
      outputs: ["bail", "grip"].map((part) => ({
        part,
        kind: "hinge",
        axis: [-1, 0, 0],
        pivot: [0, 0.91 * h, 0],
        radians: (86 * Math.PI) / 180,
      })),
    });
  },
});
