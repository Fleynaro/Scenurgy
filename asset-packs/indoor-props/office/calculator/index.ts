import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Desktop calculator with recessed display, addressable seven-segment digits, arithmetic keys and a solar strip. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "calculator",
  name: "Calculator",
  description:
    "Desktop calculator with recessed display, addressable seven-segment digits, arithmetic keys and a solar strip.",
  category: "Office",
  axes: {
    width: [69, 213, 128, 1, "mm", "Case width."],
    length: [101, 293, 183, 1, "mm", "Case depth along the key columns."],
    thickness: [6, 31, 19, 1, "mm", "Height at the screen end."],
    columns: [4, 8, 5, 1, "", "Numeric and operator columns."],
    rows: [4, 8, 5, 1, "", "Number of key rows."],
    digits: [3, 12, 7, 1, "", "Number of visible digit places."],
    solar: [0, 7, 4, 1, "", "Small upper solar cells. Zero removes the strip."],
    entry: [0, 9999999, 30248, 1, "", "Non-negative display value, truncated to available places."],
  },
  examples: [
    ["Desk total", "Five-column keyboard with a solar strip.", { paint: 0x384956, trim: 0xe58549 }],
    [
      "Pocket",
      "Narrow, thin four-column layout without solar cells.",
      {
        width: 73,
        length: 119,
        thickness: 8,
        columns: 4,
        rows: 4,
        digits: 6,
        solar: 0,
        entry: 9157,
        paint: 0xe2ccad,
        trim: 0x74343a,
      },
    ],
    [
      "Engineering",
      "Large keypad with many columns and a long register.",
      {
        width: 170,
        length: 236,
        columns: 7,
        rows: 8,
        digits: 11,
        solar: 6,
        entry: 7182818,
        paint: 0x223432,
        trim: 0x64bab8,
      },
    ],
  ],
  make(g, p) {
    const { width: w, length: d, thickness: h, columns, rows, digits, solar, entry } = p;
    g.box("case.housing", "shell", [0, h / 2, 0], [w, h, d], 4);
    g.box("display.glass", "screen", [0, h, -d * 0.296], [w * 0.88, 2, d * 0.185], 0.72);
    for (let i = 0; i < solar; i++)
      g.box(
        "power.cell" + String(i),
        "rubber",
        [w * ((0.44 * (i + 0.5)) / solar - 0.44), h, -d * 0.433],
        [(w * 0.39) / solar, 2, 0.047 * d],
        0.6,
        1,
      );
    // Seven bits represent the three horizontals, two upper sides and two lower
    // sides. Leading spaces are empty; the printed examples are never special cases.
    const masks = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f];
    const digitPitch = Math.min((w * 0.8) / digits, d * 0.079);
    for (let i = 0; i < digits; i++) {
      const empty = i > 0 && 10 ** i > entry;
      if (!g.interactive && empty) break;
      const digit = empty ? 10 : Math.floor(entry / 10 ** i) % 10,
        mask = masks[digit] ?? 0,
        x = w * 0.391 - (i + 0.5) * digitPitch;
      // A readout register, not a simulated calculator. Each displayed
      // place owns seven retained bars. A disabled bar sits behind the
      // opaque window. Adjacent detents flip only the differing bits;
      // the last detent is a blank, so leading spaces reset exactly.
      const motions: {
        kind: "translate";
        root: string;
        phase: readonly [number, number];
        delta: readonly [number, number, number];
      }[] = [];
      for (let j = 0; j < 7; j++)
        if (g.interactive || (mask >> j) & 1) {
          const root = "display.digit" + String(i) + "bar" + String(j);
          if (g.interactive)
            for (let n = 0; n < 10; n++) {
              const from = ((masks[n] ?? 0) >> j) & 1,
                to = ((masks[n + 1] ?? 0) >> j) & 1;
              if (from !== to)
                motions.push({
                  root,
                  kind: "translate",
                  delta: [0, (to - from) * 0.7, 0],
                  phase: [n / 10, (n + 1) / 10],
                });
            }
          const vertical = j % 3 !== 0,
            dx = vertical ? (j % 3 === 1 ? -0.31 : 0.31) : 0;
          const z = (Math.floor(j / 3) + (vertical ? 0.5 : 0) - 1) * digitPitch * 0.67 - d * 0.296;
          g.box(
            root,
            "dial",
            [x + dx * digitPitch, h + ((mask >> j) & 1 ? 1.1 : 0.4), z],
            [(vertical ? 0.1 : 0.6) * digitPitch, 0.46, (vertical ? 0.6 : 0.1) * digitPitch],
            0,
            0,
          );
        }
      if (g.interactive)
        g.joint(
          {
            path: ["display.digit" + String(i)],
            id: "set",
            label: "Digit " + String(i + 1) + " from right",
            initial: digit / 10,
            durationTicks: 39,
            stops: detents(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "Blank"]),
            motions,
          },
          0,
        );
    }
    g.box("keyboard.plate", "rubber", [0, h, d * 0.135], [w * 0.9, 1, d * 0.62]);
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < columns; i++) {
        const x = w * 0.875 * ((i + 0.5) / columns - 0.5),
          z = d * ((0.598 * (row + 0.5)) / rows - 0.164);
        g.box(
          "keyboard.row" + String(row) + "key" + String(i),
          i === columns - 1 ? "accent" : row ? "dial" : "shell",
          [x, h + 2.8, z],
          [(w * 0.75) / columns, 6, (d * 0.494) / rows],
          1.37,
          1,
        );
        g.box(
          "keyboard.row" + String(row) + "label" + String(i),
          row && i < columns - 1 ? "ink" : "dial",
          [x, h + 5.87, z],
          [(w * 0.24) / columns, 0.45, 1.3],
          0,
          0,
        );
      }
    g.display("display.glass");
  },
});
