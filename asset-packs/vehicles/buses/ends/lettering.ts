import type { Bus, Paint, V } from "../mesh";

/** An original 5-column, 7-row sign alphabet. Each row is one five-bit
 * mask, with bit 4 at the viewer's left. Only glyphs in the admitted
 * destination vocabulary and vehicle serials are stored in this table. */
const font: Readonly<Record<string, readonly number[]>> = {
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 2, 4, 8, 31],
  "3": [30, 1, 1, 14, 1, 1, 30],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 16, 30, 1, 1, 30],
  "6": [14, 16, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 1, 14],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  E: [31, 16, 16, 30, 16, 16, 31],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  L: [16, 16, 16, 16, 16, 16, 31],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
};

/** @param b - Assembly inventory. @param id - Hierarchical inscription key.
 * @param type - Semantic role. @param paint - Light or painted surface.
 * @param at - Centre of text in section space. @param outward - Horizontal
 * unit normal. @param text - Uppercase legend. @param width - Free span.
 * @param height - Free cap height. @param last - Coarsest readable LOD.
 * @returns Nothing. The cross product up × outward is the reader's right,
 * including on a side-mounted stop paddle. Adjacent lit columns collapse to
 * one quad per run in each row. The terminal zero bit flushes the final run. */
export function legend(
  b: Bus,
  id: string,
  type: string,
  paint: Paint,
  at: V,
  outward: V,
  text: string,
  width: number,
  height: number,
  last = 1,
) {
  const cols = text.length * 6 - 1;
  // Limit stretching on short names while letting a long name condense.
  const dx = Math.min(width / cols, height / 5),
    dy = height / 7;
  const point = (i: number, j: number): V => {
    const x = (i - cols / 2) * dx;
    return [at[0] + x * outward[2], at[1] + (3.5 - j) * dy, at[2] - x * outward[0]];
  };
  b.add(
    id,
    type,
    at,
    [paint],
    (m) => {
      for (const [k, ch] of Array.from(text).entries()) {
        if (ch === " ") continue;
        const letter = font[ch];
        if (!letter) throw Error("Missing bus sign glyph " + ch);
        for (const [j, row] of letter.entries()) {
          let from = -1;
          for (let i = 0; i <= 5; i++) {
            if (i < 5 && (row & (16 >> i)) !== 0) {
              if (from < 0) from = i;
            } else if (from >= 0) {
              const l = 6 * k + from,
                r = 6 * k + i;
              m.face(paint, outward, point(l, j), point(r, j), point(r, j + 1), point(l, j + 1));
              from = -1;
            }
          }
        }
      }
    },
    last,
  );
}
