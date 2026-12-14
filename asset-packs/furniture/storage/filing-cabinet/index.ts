import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, hardware, ebony, type Inputs } from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { cabinet, pull } from "../../catalog/joints";

/** Match the retained drawer's physical travel cap. */
const travelLimit = 0.72;

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.49, 1.32, 0.63]),
  ...hardware,
  rows: count("File drawers", 4, 2, 6),
  travel: dial("Selected drawer travel", 0.17, 0, travelLimit),
  target: dial("Drawer from top (fraction)", 0, 0, 1),
  holder: dial("Label frame / width", 0.33, 0.16, 0.55),
  pullWidth: dial("Handle / width", 0.32, 0.16, 0.58),
  base: dial("Plinth / height", 0.06, 0.04, 0.13),
  stock: dial("Case gauge (m)", 0.019, 0.012, 0.028, 0.001),
};
/** Stacked steel drawers carry card-holder frames, individual pulls and a top-edge lock boss. */
export class FilingCabinetBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      y = h * p.base,
      step = (h - y - t) / p.rows,
      a = w - 2 * t,
      active = Math.round(p.target * (p.rows - 1));
    cabinet(b, { w, d, h, y, t, stock: "metal" });
    for (let i = 0; i < p.rows; i++) {
      const far = i === active ? p.travel : 0,
        z = d * 0.49 + far * d * 0.82,
        H = h - t - (i + 0.5) * step;
      const id = "file." + String(i);
      const build = () => {
        b.board("drawer." + id, "metal", [0, H, z], [a * 0.95, step * 0.92, t]);
        if (far > 0 || b.interactive) {
          for (const s of sides)
            b.board(
              "liner." + id + "." + side(s),
              "metal",
              [s * a * 0.43, H, z - d * 0.41],
              [t, step * 0.74, d * 0.82],
            );
          b.board(
            "bottom." + id,
            "metal",
            [0, H - step * 0.35, z - d * 0.41],
            [a * 0.89, t, d * 0.82],
          );
          b.board("back." + id, "metal", [0, H, z - d * 0.82], [a * 0.89, step * 0.74, t]);
        }
        pull(b, id, [0, H - step * 0.085, z + t * 0.48], a * p.pullWidth, t * 0.39);
        b.board(
          "holder." + id,
          "wood",
          [0, H + step * 0.21, z + t * 0.56],
          [a * p.holder, step * 0.22, t * 0.24],
          [0, 0, 0],
          1,
        );
        b.board(
          "label." + id,
          "inset",
          [0, H + step * 0.21, z + t * 0.69],
          [a * p.holder * 0.86, step * 0.16, t * 0.07],
          [0, 0, 0],
          0,
          0,
        );
      };
      if (b.interactive) {
        b.moving(
          {
            path: ["drawer", String(i)],
            id: "open",
            label: "File drawer " + String(i + 1),
            initial: far / travelLimit,
            durationTicks: 34,
            motion: { kind: "translate", delta: [0, 0, travelLimit * d * 0.82] },
          },
          build,
        );
      } else build();
      b.mount("drawer." + String(i), [0, H, z + t * 0.5]);
    }
    b.rod(
      "lock.top",
      "metal",
      [w * 0.37, h - t / 2, d * 0.47],
      [w * 0.37, h - t / 2, d * 0.55],
      t * 0.43,
      1,
      0,
      1,
    );
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new FilingCabinetBuilder(controls), {
  id: "filing-cabinet",
  name: "Filing cabinet",
  category: "Storage",
  description:
    "Stacked steel drawers carry card-holder frames, individual pulls and a top-edge lock boss.",
  galleryMotion: true,
  mass: 39,
  examples: [
    [
      "Records",
      "Four brushed-steel drawers and small card slots.",
      { wood: 0x46433c, inset: 0x80817a, metal: 0x656a6a },
    ],
    [
      "Archive",
      "Green lacquer and a wide central drawer pulled out.",
      {
        wood: 0x303c39,
        inset: 0xb7a588,
        metal: 0x496657,
        rows: 5,
        target: 0.5,
        travel: 0.52,
        height: 1.57,
      },
    ],
    [
      "Compact",
      "Short two-drawer office pedestal.",
      { ...ebony, metal: 0xa1a6b0, rows: 2, height: 0.94, travel: 0, holder: 0.5 },
    ],
  ],
});
