import { design } from "../../home/design";
import { around, orbit, pair, samples, type P } from "../../home/forge";

export default design({
  id: "colander",
  category: "kitchen",
  name: "Colander",
  description: "A draining basket of open curved ribs and circular wires on a raised foot.",
  tags: ["strainer", "sieve", "kitchen", "mesh"],
  palette: [0xbdc5cc, 0x733a2d, 0xc89759],
  controls: {
    radius: [124, 86, 176, "Radius at the reinforced lip.", "mm"],
    height: [96, 63, 138, "Basket depth excluding its foot.", "mm"],
    foot: [15, 8, 29, "Elevation provided by the foot.", "mm"],
    base: [44, 32, 63, "Diameter of the flat centre relative to the rim.", "%"],
    ribCount: [28, 14, 45, "Radial struts distributed around the bowl."],
    hoops: [7, 4, 11, "Ring count across the draining surface."],
    wire: [2, 1, 4, "Cross section of the basket wire.", "mm"],
    projection: [42, 25, 64, "Reach of the carrying ears.", "mm"],
    grip: [6, 4, 10, "Cross section of the side grips.", "mm"],
  },
  defaultName: "Market basket",
  examples: [
    [
      "Fine café strainer",
      "Narrow tall bowl, thinner wires and a denser mesh.",
      { radius: 96, height: 113, ribCount: 40, hoops: 10, wire: 1, base: 36, trim: 0xbdc8d1 },
    ],
    [
      "Country wash basket",
      "A large shallow basket with a broad open rim.",
      { radius: 159, height: 73, ribCount: 20, hoops: 5, wire: 3, foot: 21, accent: 0x353534 },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, wire: w, foot: y } = p;
    const b = (r * p.base) / 100;
    f.turn("foot", "steel", [
      [b * 0.91, 0],
      [b, 0],
      [b * 0.91, y],
      [0, y],
    ]);
    f.cyl("centre", "steel", b, y - 2, y + 2);
    // Spaces between the rings remain real openings, including at distance.
    // The lower tessellation only changes curve resolution, never rib count.
    const radius = (t: number) => b + (r - b) * (1 - (1 - t) ** 1.65);
    around(p.ribCount, (a, i) => {
      f.tube(
        "rib." + String(i),
        "steel",
        samples(f.steps / 2, (t) => orbit(radius(t), y + t * h, a)),
        w,
        ([6, 4, 3] as const)[f.level],
      );
    });
    for (let i = 1; i <= p.hoops; i++) {
      const t = i / (p.hoops + 1);
      f.ring("wire." + String(i), "steel", radius(t), y + t * h, w * 0.8);
    }
    f.ring("rim", "edge", r, y + h, w + 2);
    for (const s of pair)
      f.tube(
        "ear." + String(s),
        "handle",
        samples(
          f.steps,
          (t) =>
            [
              s * (r * 0.932 + p.projection * Math.sin(t * Math.PI)),
              y + h,
              0.36 * r * Math.cos(t * Math.PI),
            ] as P,
        ),
        p.grip,
      );
  },
});
