import { detents } from "../../technical/detents";
import { article } from "../../technical/builder";

/** Framed counting rack with horizontal rods, independently split beads and a graduated divider. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "abacus",
  name: "Abacus",
  description:
    "Framed counting rack with horizontal rods, independently split beads and a graduated divider.",
  category: "Office",
  axes: {
    rows: [3, 12, 7, 1, "", "Horizontal counting rows."],
    beads: [4, 13, 10, 1, "", "Bead count per row."],
    radius: [6, 19, 11, 1, "mm", "Outer bead radius."],
    thickness: [6, 24, 13, 1, "mm", "Axial width of a bead."],
    travel: [39, 213, 92, 1, "mm", "Empty working run on every rail."],
    clearance: [3, 18, 7, 1, "mm", "Air gap between rows."],
    frame: [7, 31, 18, 1, "mm", "Cross-section of rails around the rack."],
    shift: [0, 12, 3, 1, "", "Initial count shifted to the left on the first row."],
    stride: [0, 7, 2, 1, "", "Count increment between adjacent rows."],
  },
  examples: [
    [
      "Classroom rack",
      "Seven rows with grouped colour changes.",
      { paint: 0x925b35, trim: 0xbb3d34 },
    ],
    [
      "Small counter",
      "Four lines of six beads and a thin frame.",
      {
        rows: 4,
        beads: 6,
        radius: 8,
        travel: 58,
        frame: 12,
        shift: 1,
        stride: 1,
        paint: 0x31697c,
        trim: 0xe1ad4a,
      },
    ],
    [
      "Ledger rack",
      "Tall twelve-rail frame with large beads.",
      {
        rows: 12,
        radius: 15,
        thickness: 19,
        frame: 24,
        travel: 151,
        clearance: 9,
        paint: 0x513228,
        trim: 0x266957,
      },
    ],
  ],
  make(g, p) {
    const { rows, beads, radius: r, thickness: t, travel, clearance, frame: f, shift, stride } = p;
    const h = rows * (r * 2 + clearance),
      w = beads * (t + 1) + travel;
    for (const side of [-1, 1]) {
      g.box(
        "frame.post" + String(side),
        "shell",
        [(side * (w + f)) / 2, h * 0.5, 0],
        [f, h + 2 * f, f * 1.36],
        3,
      );
      g.box(
        "frame.rail" + String(side),
        "shell",
        [0, h * 0.5 + (side * (h + f)) / 2, 0],
        [w, f, f * 1.36],
        3,
      );
    }
    for (let row = 0; row < rows; row++) {
      const y = (h * (row + 0.5)) / rows,
        count = (shift + row * stride) % (beads + 1);
      g.rod("rails.wire" + String(row), "steel", [-w / 2, y, 0], [w / 2, y, 0], 1.7, 1.7, 2, true);
      // The left and right groups share the same empty travel distance. Bead centres
      // always remain inside their rail and moving a bead never changes the rod.
      for (let i = 0; i < beads; i++) {
        const x = (i + 0.5) * (t + 1) - w / 2 + (i >= count ? travel : 0),
          name = "rows.r" + String(row) + "bead" + String(i);
        g.rod(
          name,
          i < Math.ceil(beads / 2) ? "accent" : "wood",
          [x - t / 2, y, 0],
          [x + t / 2, y, 0],
          r,
          r,
          2,
          true,
        );
        g.rod(
          name + "Band",
          "brass",
          [x - t * 0.12, y, 0],
          [x + t * 0.12, y, 0],
          r * 1.03,
          r * 1.03,
          0,
          true,
        );
      }
    }

    if (!g.interactive) return;
    // Each row is a single ordered counter. To add one to the left group,
    // the next bead alone crosses the gap. Successive non-overlapping phases
    // preserve bead order at every fractional stop and on a mid-trip reversal.
    for (let row = 0; row < rows; row++) {
      const count = (shift + row * stride) % (beads + 1);
      g.joint({
        id: "count",
        path: ["row." + String(row)],
        label: "Row " + String(row + 1) + " · left count",
        initial: count / beads,
        durationTicks: beads * 9,
        stops: detents(Array.from({ length: beads + 1 }, (_, k) => String(k))),
        motions: Array.from({ length: beads }, (_, i) => {
          const bead = "rows.r" + String(row) + "bead" + String(i);
          return [bead, bead + "Band"].map((root) => ({
            root,
            kind: "translate" as const,
            delta: [-travel, 0, 0] as const,
            phase: [i / beads, (i + 1) / beads] as const,
          }));
        }).flat(),
      });
    }
  },
});
