import { design } from "../../home/design";
import { around, orbit, type P } from "../../home/forge";

export default design({
  id: "salt-shaker",
  category: "tableware",
  name: "Salt shaker",
  description:
    "Fluted porcelain salt shaker with screw cap and individually addressed dispensing marks.",
  tags: ["spice", "salt", "seasoning"],
  palette: [0xe5ded1, 0x446d6b, 0xc4a162],
  controls: {
    radius: [31, 22, 49, "Body radius.", "mm"],
    height: [83, 57, 141, "Height up to the cap.", "mm"],
    neck: [72, 49, 91, "Cap width relative to vessel.", "%"],
    cap: [18, 11, 29, "Cap height.", "mm"],
    shoulder: [69, 52, 78, "Shoulder height as a percentage.", "%"],
    flutes: [12, 0, 21, "Relief rib count."],
    rib: [2, 1, 4, "Relief section.", "mm"],
    holes: [6, 3, 12, "Number of outer marks."],
    size: [2, 1, 3, "Dispensing mark radius.", "mm"],
  },
  defaultName: "Brass and porcelain",
  examples: [
    [
      "Plain pantry",
      "Short shell with a low silver cap.",
      { radius: 35, height: 63, cap: 12, flutes: 0, holes: 4, trim: 0xadb2b8 },
    ],
    [
      "Tall cruet",
      "Slender ribs and a narrow shoulder.",
      {
        radius: 27,
        height: 126,
        neck: 62,
        flutes: 17,
        rib: 1,
        body: 0x324e70,
        accent: 0x6682a0,
        holes: 9,
        size: 1,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, cap: c } = p;
    const a = (r * p.neck) / 100,
      y = (p.shoulder * h) / 100;
    f.turn("body", "ceramic", [
      [0, 0],
      [r - 5, 0],
      [r, 5],
      [r, y],
      [a, h - 5],
      [a, h],
      ...(f.live
        ? ([
            [a - 2.5, h],
            [a - 2.5, h - 6],
            [r - 3, y],
            [r - 3, 7],
            [0, 7],
          ] as const)
        : ([[0, h]] as const)),
    ]);
    if (f.level < 2)
      around(p.flutes, (u, i) => {
        f.rod("flute." + String(i), "slip", orbit(r, 6, u), orbit(r, y, u), p.rib);
      });
    f.turn("cap", "edge", [
      ...(f.live
        ? ([
            [0, h + c - 3],
            [a, h + c - 3],
            [a, h],
          ] as const)
        : ([[0, h]] as const)),
      [a + 3, h],
      [a + 3, h + c - 4],
      [a - 1, h + c],
      [0, h + c],
    ]);
    f.ring("collar", "slip", a + 3, h + 0.25 * c, 1.8);
    // Flush inserts stand in for apertures; pitch limits their radii.
    const marker = (id: string, pos: P) => {
      const size = Math.min(p.size, (1.35 * a) / p.holes);
      f.cyl(id, "iron", size, 0, 0.32, pos, size, 1, f.wire);
    };
    marker("centre", [0, h + c, 0]);
    around(p.holes, (u, i) => {
      marker("aperture." + String(i), orbit(a * 0.58, h + c, u));
    });
    // All dispensing inserts travel with the same removable cap. This
    // exposes the actual liner; it does not imply a particle simulation.
    f.live?.parkLid(
      [
        "cap",
        "collar",
        "centre",
        ...Array.from({ length: p.holes }, (_, i) => "aperture." + String(i)),
      ],
      h,
      r + a + p.rib + 18,
    );
  },
});
