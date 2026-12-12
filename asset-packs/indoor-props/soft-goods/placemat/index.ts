import { design } from "../../home/design";
import { around, origin, samples, tau, type P } from "../../home/forge";

export default design({
  id: "placemat",
  category: "soft-goods",
  name: "Woven placemat",
  description:
    "An oval tabletop mat made of concentric braided coils with a contrasting border and radial ties.",
  tags: ["table", "dining", "oval", "mat"],
  palette: [0xb88747, 0x77502a, 0xe2c285],
  controls: {
    radius: [216, 134, 291, "Long radius of the mat.", "mm"],
    oval: [73, 55, 100, "Short axis length relative to long axis.", "%"],
    thickness: [6, 4, 13, "Thickness below the braid.", "mm"],
    coils: [14, 6, 22, "Individual raised coils."],
    braid: [81, 39, 98, "Fill of each radial pitch.", "%"],
    bands: [3, 1, 6, "Every nth row uses a contrasting colour."],
    ties: [12, 0, 23, "Number of rim bindings."],
    tieWidth: [3, 1, 6, "Radius of each tie.", "mm"],
    rim: [6, 2, 11, "Heavy outer binding radius.", "mm"],
  },
  defaultName: "Honey rattan",
  examples: [
    [
      "Round reed mat",
      "Full circular field with broad coils and no ties.",
      { radius: 173, oval: 100, coils: 9, braid: 92, bands: 2, ties: 0 },
    ],
    [
      "Linen setting",
      "Elongated fine weave and closely spaced bindings.",
      {
        oval: 62,
        coils: 20,
        braid: 67,
        ties: 21,
        body: 0xc8b098,
        accent: 0x617469,
        trim: 0xe7d6c1,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, thickness: h } = p;
    const q = p.oval / 100,
      d = r / (p.coils + 1);
    f.cyl("foundation", "cloth", r, 0, h, origin, r, q);
    // With an elliptical outline the smallest row pitch is along Z; limit the
    // braid by that spacing so tight settings do not swallow adjacent coils.
    const width = d * q * p.braid * 0.005;
    for (let i = 0; i < p.coils; i++)
      if (f.level < 2 || i % p.bands === 0)
        f.ring(
          "coil." + String(i),
          i % p.bands ? "cloth" : "lining",
          d * (i + 1),
          h,
          width,
          origin,
          q,
        );
    f.ring("binding", "seam", r, h, p.rim, origin, q);
    around(p.ties, (a, i) => {
      const path = samples(f.steps, (t) => {
        const s = r + p.rim * 0.91 * Math.cos(t * tau);
        return [s * Math.cos(a), h + p.rim * Math.sin(t * tau), s * q * Math.sin(a)] as P;
      });
      f.tube("tie." + String(i), "lining", path, p.tieWidth, ([7, 5, 3] as const)[f.level], false);
    });
  },
});
