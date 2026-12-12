import { design } from "../../home/design";
import { around, samples, tau, type P } from "../../home/forge";

export default design({
  id: "wall-mirror",
  category: "decor",
  name: "Wall mirror",
  description: "An oval mirrored panel with a shaped rim, beadwork and optional radial rays.",
  tags: ["mirror", "glass", "wall", "oval"],
  palette: [0xbccdd1, 0x684329, 0xd49a51],
  controls: {
    radius: [192, 91, 351, "Horizontal mirror radius.", "mm"],
    oval: [127, 78, 169, "Vertical to horizontal ratio.", "%"],
    rim: [26, 13, 54, "Width of the surround.", "mm"],
    stock: [18, 12, 33, "Frame depth.", "mm"],
    lines: [3, 1, 5, "Raised rim ridges."],
    beads: [28, 0, 43, "Individual decorative studs."],
    bead: [6, 3, 9, "Stud radius.", "mm"],
    rays: [0, 0, 33, "Radial spoke count."],
    reach: [83, 26, 133, "Longest spoke extension.", "mm"],
  },
  defaultName: "Oval walnut",
  examples: [
    [
      "Sunburst",
      "Circular mirror and long alternating rays.",
      { rays: 27, reach: 106, oval: 100, beads: 0, lines: 2, accent: 0xa7622e, trim: 0xe1b860 },
    ],
    [
      "Minimal hall",
      "Tall narrow mirror and a single dark lip.",
      { oval: 153, rim: 16, lines: 1, beads: 0, accent: 0x343536, trim: 0x636767 },
    ],
  ],
  draw(f, p) {
    const { radius: r, rim: w, stock: d } = p;
    const k = p.oval / 100,
      cy = k * (r + w);
    // Sample an ellipse in the wall plane rather than flattening a horizontal
    // ring. All components use the same origin, including bead and spoke roots.
    const point = (a: number, s: number, z: number): P => [
      s * Math.cos(a),
      cy + s * k * Math.sin(a),
      z,
    ];
    f.sheet("back", "handle", 1, f.sides, (u, v) => point(v * tau, (r + w) * u, 0));
    f.sheet("silvering", "mirror", 1, f.sides, (u, v) => point(v * tau, r * u, d * 0.44));
    f.sheet("rim", "handle", 1, f.sides, (u, v) => point(v * tau, r + u * w, d * 0.69));
    for (const [i, s] of [r, r + w].entries())
      f.sheet("wall." + String(i), "handle", 1, f.sides, (u, v) => point(v * tau, s, u * d * 0.69));
    for (let i = 0; i < p.lines; i++)
      f.tube(
        "moulding." + String(i),
        "edge",
        samples(f.sides, (t) => point(t * tau, r + (w * (i + 0.5)) / p.lines, d * 0.69)),
        Math.min(5, w / (p.lines * 2)),
        f.wire,
        false,
      );
    if (f.level < 2)
      around(p.beads, (a, i) => {
        f.orb(
          "bead." + String(i),
          "edge",
          point(a, r + w / 2, 0.74 * d),
          [p.bead, p.bead, p.bead],
          true,
        );
      });
    around(p.rays, (a, i) => {
      f.rod(
        "ray." + String(i),
        "edge",
        point(a, r + w * 0.74, 0),
        point(a, r + w + p.reach * (i % 2 ? 0.61 : 1), 0),
        w * 0.16,
        1.4,
      );
    });
  },
});
