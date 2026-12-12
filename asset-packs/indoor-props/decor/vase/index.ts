import { design } from "../../home/design";
import { around, orbit, samples } from "../../home/forge";

export default design({
  id: "vase",
  category: "decor",
  name: "Vase",
  description:
    "A hollow turned vessel with a shaped belly, drawn neck, contrasting foot and applied fluting.",
  tags: ["vessel", "pottery", "decor"],
  palette: [0x226876, 0xac9041, 0xf1dfbe],
  controls: {
    radius: [87, 52, 137, "Largest radius of the belly.", "mm"],
    height: [243, 131, 407, "Vessel height.", "mm"],
    heel: [56, 31, 81, "Diameter of the foot.", "%"],
    waist: [43, 27, 71, "Neck width relative to body.", "%"],
    shoulder: [38, 24, 55, "Height of the widest point.", "%"],
    neck: [78, 64, 86, "Start of straight neck.", "%"],
    flare: [27, 0, 63, "Increase from neck to lip.", "%"],
    ribs: [13, 0, 25, "Applied vertical flutes."],
    rib: [2, 1, 4, "Thickness of flutes.", "mm"],
    wall: [5, 3, 8, "Wall thickness.", "mm"],
  },
  defaultName: "Celadon relief",
  examples: [
    [
      "Apothecary bottle",
      "Tall neck, very narrow lip, no raised flutes.",
      { height: 342, radius: 64, waist: 32, neck: 67, flare: 9, ribs: 0, body: 0x855034 },
    ],
    [
      "Gilded urn",
      "Wide low belly, flared neck and abundant relief.",
      {
        height: 185,
        radius: 123,
        waist: 52,
        flare: 47,
        ribs: 21,
        body: 0x59395e,
        accent: 0xbe9352,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, wall: w } = p;
    const a = p.shoulder / 100,
      b = p.neck / 100,
      foot = (r * p.heel) / 100,
      neck = (r * p.waist) / 100;
    const ramp = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
    // Normalized stations isolate foot, shoulder and neck. The cubic flare
    // grows from a horizontal tangent; changing the lip cannot alter the belly.
    const x = (u: number) =>
      u < a
        ? foot + (r - foot) * Math.sin((Math.PI * u) / (2 * a))
        : u < b
          ? r - (r - neck) * ramp((u - a) / (b - a))
          : neck * (1 + p.flare * 0.01 * ((u - b) / (1 - b)) ** 3);
    f.turn("body", "ceramic", [
      [0, 0],
      ...samples(f.steps * 2, (t) => [x(t), t * h] as const),
      ...samples(f.steps * 2, (t) => [x(1 - t) - w, h - t * (h - w)] as const),
      [0, w],
    ]);
    f.ring("lip", "glaze", x(1) - w / 2, h, w * 0.76);
    f.ring("foot", "slip", foot, 3, 3);
    if (f.level < 2)
      around(p.ribs, (u, i) => {
        f.tube(
          "flute." + String(i),
          "slip",
          samples(f.steps, (t) => {
            const q = 0.07 + t * (b - 0.12);
            return orbit(x(q), q * h, u);
          }),
          p.rib,
          ([6, 4, 3] as const)[f.level],
        );
      });
  },
});
