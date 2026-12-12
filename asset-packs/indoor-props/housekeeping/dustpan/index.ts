import { design } from "../../home/design";
import { pair, type P } from "../../home/forge";

export default design({
  id: "dustpan",
  category: "housekeeping",
  name: "Dustpan",
  description: "A tapered scoop with a flexible edge, curved cheeks and an upswept grip.",
  tags: ["cleaning", "scoop", "sweep"],
  palette: [0x37606a, 0x26343a, 0xd7a050],
  controls: {
    width: [275, 160, 357, "Width of the mouth.", "mm"],
    length: [197, 127, 264, "Length of the tray.", "mm"],
    height: [71, 38, 104, "Height of the rear wall.", "mm"],
    taper: [19, 2, 37, "Rear narrowing.", "%"],
    wall: [5, 3, 8, "Floor thickness.", "mm"],
    lip: [18, 7, 32, "Projection of the collecting edge.", "mm"],
    handle: [161, 91, 274, "Grip length.", "mm"],
    lift: [64, 19, 132, "Rise above socket.", "mm"],
    grip: [14, 9, 21, "Grip radius.", "mm"],
  },
  defaultName: "Slate dustpan",
  examples: [
    [
      "Broom pan",
      "Shallow collector and low grip.",
      { width: 334, height: 51, taper: 8, handle: 196, lift: 31, body: 0x9b3031 },
    ],
    [
      "Hand pan",
      "Compact scoop and deep walls.",
      {
        width: 180,
        length: 139,
        height: 82,
        taper: 32,
        handle: 127,
        lift: 98,
        body: 0xc7bba9,
        trim: 0x51736e,
      },
    ],
  ],
  draw(f, p) {
    const { width: w, length: l, height: h, wall: b } = p;
    const half = (t: number) => w * 0.5 * (1 - t * p.taper * 0.01);
    const station = (t: number) => l * (0.5 - t);
    // Cheeks follow the actual tapered floor rather than enclosing a separate box.
    for (const y of [0, b])
      f.sheet(y ? "pan" : "underside", "resin", 1, 1, (u, v) => [
        (2 * v - 1) * half(u),
        y,
        station(u),
      ]);
    for (const s of pair)
      f.sheet("cheek." + String(s), "resin", f.steps / 2, 1, (u, v) => [
        s * half(u),
        v * (b + (h - b) * Math.sin((u * Math.PI) / 2)),
        station(u),
      ]);
    f.panel("back", "resin", [0, 0.5 * h, -l * 0.5], [half(1) * 2, h, b], 2);
    f.panel("squeegee", "stripe", [0, 0.5 * b, l * 0.5 + p.lip * 0.45], [w, b, p.lip], 3);
    const axis = (t: number): P => [0, h * 0.77 + t * p.lift, -l * 0.5 - t * p.handle];
    f.rod("mount", "resin", axis(-0.04), axis(0.39), p.grip * 1.4, p.grip * 0.74);
    f.rod("grip", "grip", axis(0.36), axis(1), p.grip * 0.77, p.grip);
  },
});
