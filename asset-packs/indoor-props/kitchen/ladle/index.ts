import { design } from "../../home/design";
import { samples, type P } from "../../home/forge";

export default design({
  id: "ladle",
  category: "kitchen",
  name: "Ladle",
  description: "A deep open scoop on a rising neck with an oval wooden grip and hanging loop.",
  tags: ["kitchen", "spoon", "soup", "serving"],
  palette: [0xbbc3c5, 0x804320, 0xdebc81],
  controls: {
    radius: [47, 33, 79, "Lateral scoop radius.", "mm"],
    depthRatio: [77, 41, 97, "Depth as a share of scoop radius.", "%"],
    oval: [94, 71, 123, "Scoop width perpendicular to the shaft.", "%"],
    wall: [2, 1, 4, "Metal gauge of the bowl.", "mm"],
    length: [211, 122, 312, "Handle length beyond the scoop.", "mm"],
    lift: [116, 48, 183, "Height gain along the handle.", "mm"],
    gripLength: [42, 24, 62, "Fraction of handle covered by the grip.", "%"],
    grip: [11, 7, 16, "Grip radius.", "mm"],
    eye: [9, 5, 15, "Inside scale of the hanging loop.", "mm"],
  },
  defaultName: "Soup service",
  examples: [
    [
      "Punch ladle",
      "Round generous bowl, long shaft and high rise.",
      { radius: 69, depthRatio: 89, oval: 108, length: 281, lift: 163, trim: 0xbaa67b },
    ],
    [
      "Dipping ladle",
      "Narrower and shallower with an extended wooden sleeve.",
      {
        radius: 34,
        oval: 73,
        depthRatio: 63,
        length: 144,
        lift: 56,
        gripLength: 58,
        accent: 0x503224,
      },
    ],
  ],
  draw(f, p) {
    const r = p.radius,
      h = (r * p.depthRatio) / 100,
      w = p.wall;
    const n = f.steps / 2;
    // Return the profile from the rim to the centre with a real liner, rather
    // than treating the scoop as half a sphere with a solid lid.
    const surface = (t: number, inside: boolean): [number, number] => [
      (r - (inside ? w : 0)) * Math.sin((t * Math.PI) / 2),
      h - (h - (inside ? w : 0)) * Math.cos((t * Math.PI) / 2),
    ];
    f.turn(
      "cup",
      "steel",
      [...samples(n, (t) => surface(t, false)), ...samples(n, (t) => surface(1 - t, true))],
      undefined,
      p.oval / 100,
    );
    f.ring("rim", "edge", r - w / 2, h, w * 0.76, undefined, p.oval / 100);
    const axis = (t: number): P => [-r - t * p.length, h + t * p.lift, 0];
    const grip = 1 - p.gripLength / 100;
    f.rod("neck", "steel", axis(-0.015), axis(grip + 0.03), 5, 4);
    f.tube(
      "sleeve",
      "handle",
      samples(f.steps / 2, (t) => axis(grip + (1 - grip) * t)),
      (t) => p.grip * (0.82 + 0.18 * Math.sin(Math.PI * t)),
    );
    f.ring("eye", "edge", p.eye, h + p.lift, 2.5, [-r - p.length - p.eye + 1, 0, 0]);
  },
});
