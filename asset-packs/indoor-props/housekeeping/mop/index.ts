import { design } from "../../home/design";
import { around, orbit, origin, samples } from "../../home/forge";

export default design({
  id: "mop",
  category: "housekeeping",
  name: "Mop",
  description: "A rope mop with draping twists of cotton and a socketed pole.",
  tags: ["cleaning", "rope", "cotton"],
  palette: [0xe1d7be, 0x3c777a, 0xd6ac69],
  controls: {
    length: [1200, 690, 1550, "Length above the head.", "mm"],
    shaft: [13, 8, 22, "Radius of the pole.", "mm"],
    height: [211, 133, 312, "Free drop of the loops.", "mm"],
    spread: [94, 52, 128, "Outward reach of the tips.", "mm"],
    yarns: [19, 9, 29, "Number of rope loops."],
    rope: [7, 4, 11, "Rope radius.", "mm"],
    twist: [56, 0, 151, "Angular drift along each loop.", "deg"],
    socket: [49, 23, 73, "Socket radius.", "mm"],
    grip: [122, 48, 241, "Top grip length.", "mm"],
  },
  defaultName: "Cotton deck mop",
  examples: [
    [
      "Sail loft",
      "Wide natural ropes and a longer staff.",
      {
        length: 1428,
        spread: 126,
        twist: 133,
        yarns: 25,
        shaft: 18,
        accent: 0x704326,
        body: 0xbda684,
      },
    ],
    [
      "Utility",
      "Short fine loops and a coloured cuff.",
      {
        length: 953,
        height: 144,
        spread: 66,
        yarns: 15,
        rope: 5,
        accent: 0x345871,
        trim: 0xe89c25,
      },
    ],
  ],
  draw(f, p) {
    const { height: h, shaft: r, length: l, socket: b } = p;
    // Every strand descends and returns to the socket. Angular phase varies
    // continuously with height instead of applying a rigid rotation to the bundle.
    around(p.yarns, (a, i) => {
      f.tube(
        "loop." + String(i),
        "cloth",
        samples(f.steps * 2, (t) => {
          const u = Math.sin(t * Math.PI);
          const reach = b * 0.77 * (1 - u) + u * p.spread * (0.75 + 0.25 * Math.cos(i * 3.79));
          return orbit(
            reach,
            h * (1 - u) + p.rope,
            a + (u * p.twist * Math.PI) / 180 + 0.22 * Math.cos(t * Math.PI),
          );
        }),
        p.rope,
        ([7, 5, 3] as const)[f.level],
      );
    });
    f.cyl("socket", "grip", b, h - 11, h + 57, origin, r + 4);
    f.ring("binding", "stripe", b, h - 9, 4);
    f.cyl("pole", "edge", r, h + 51, h + l);
    f.cyl("grip", "grip", r + 3, h + l - p.grip, h + l);
  },
});
