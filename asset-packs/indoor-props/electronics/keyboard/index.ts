import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Staggered key matrix with sculpted rows, a wide space bar and an optional numeric island. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "keyboard",
  name: "Keyboard",
  description:
    "Staggered key matrix with sculpted rows, a wide space bar and an optional numeric island.",
  category: "Electronics",
  axes: {
    columns: [
      10,
      16,
      13,
      1,
      "",
      "Main row count across; the final row reserves space for a long key.",
    ],
    rows: [4, 7, 6, 1, "", "Rows including the modifier row."],
    pitch: [14, 23, 19, 1, "mm", "Centre spacing shared by both key fields."],
    travel: [2, 12, 7, 1, "mm", "Visible key height above the switch plate."],
    stagger: [0, 5, 3, 1, "mm", "Lateral offset every other row."],
    rim: [3, 16, 8, 1, "mm", "Edge allowance around the keys."],
    padColumns: [0, 5, 4, 1, "", "Number pad width in keys. Zero removes the entire island."],
    rise: [0, 12, 6, 1, "mm", "Total sculpting rise from front row to rear."],
  },
  examples: [
    [
      "Workstation",
      "Full number pad with tall, dark keycaps.",
      { paint: 0x36425a, trim: 0x64dacc },
    ],
    [
      "Travel board",
      "Flat compact keyboard without a numeric block.",
      {
        columns: 11,
        rows: 5,
        padColumns: 0,
        travel: 3,
        rise: 1,
        pitch: 16,
        paint: 0xe0d7c3,
        trim: 0xff7b49,
      },
    ],
    [
      "Terminal",
      "Thick rim, deep caps and separate macro column.",
      {
        columns: 15,
        rows: 7,
        padColumns: 1,
        travel: 11,
        rise: 10,
        rim: 14,
        paint: 0xb6ad96,
        trim: 0xe48b36,
      },
    ],
  ],
  make(g, p) {
    const { columns, rows, pitch, travel, stagger, rim, padColumns, rise } = p;
    const island = padColumns ? (padColumns + 0.6) * pitch : 0;
    const w = columns * pitch + island + 2 * rim + stagger,
      d = rows * pitch + 2 * rim;
    g.box("chassis.shell", "shell", [0, 7, 0], [w, 14, d], 4);
    g.box("chassis.plate", "ink", [0, 14, 0], [w - rim, 2, d - rim], 0.7);
    // Reserve one switch pitch at each end of the bottom row before widening its centre key.
    // The plate, not a blank slab pretending to contain switches, remains at distance.
    for (let row = 0; row < rows; row++) {
      const z = (row - (rows - 1) / 2) * pitch,
        h = travel + rise * (1 - row / (rows - 1));
      for (let i = 0; i < columns + padColumns; i++) {
        const bottom = row === rows - 1,
          wide = bottom && i === 3;
        const span = wide ? columns - 6 : 1;
        if (bottom && i > 3 && i < columns - 3) continue;
        const x =
          -w / 2 +
          rim +
          (i + span / 2) * pitch +
          (i < columns ? stagger * (row % 2) : stagger + 0.6 * pitch);
        const id = "keys.r" + String(row) + ".c" + String(i);
        const dedicated = wide || (!row && !i) || (i === columns - 1 && row === rows - 2);
        const stock = dedicated ? "accent" : row === 0 || i >= columns ? "rubber" : "dial";
        g.box(
          id + ".cap",
          stock,
          [x, 15 + h / 2, z],
          [pitch * span - 1.6, h, pitch - 1.6],
          1.1,
          wide ||
            row === 0 ||
            row === rows - 1 ||
            i === 0 ||
            i === columns - 1 ||
            i === columns + padColumns - 1
            ? 2
            : 1,
        );
        // The three marked key assemblies are individual switches. Keep
        // the hundreds of ordinary legend/cap ranges in the static batch:
        // one extra draw for each ordinary glyph would dominate this prop.
        if (g.interactive && dedicated) {
          const name = wide ? "Space" : row === 0 ? "Escape" : "Return";
          g.joint({
            path: [id],
            id: "travel",
            label: name + " key",
            initial: 0,
            durationTicks: 9,
            stops: detents(["Released", "Depressed"]),
            motions: [{ root: id, kind: "translate", delta: [0, -Math.min(4, travel * 0.75), 0] }],
          });
        }
        if (!wide)
          g.box(
            id + ".legend",
            stock === "dial" ? "ink" : "paper",
            [x - 2, 15.2 + h, z - 2],
            [pitch * 0.27, 0.45, 1.3],
            0,
            0,
          );
      }
    }
  },
});
