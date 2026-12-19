import type { Lettering } from "../construction/roadside";
import type { Stock } from "../construction/surface";

type Stroke = readonly (readonly [number, number])[];
// Short centre lines of purpose-drawn road lettering. Local baseline is
// zero and ascender one. No texture resolution or platform font dependency.
const shapes: Readonly<Record<string, readonly Stroke[]>> = {
  S: [
    [
      [0.97, 0.85],
      [0.77, 1],
      [0.24, 1],
      [0, 0.85],
      [0, 0.66],
      [0.17, 0.56],
      [0.82, 0.44],
      [1, 0.34],
      [1, 0.16],
      [0.78, 0],
      [0.22, 0],
      [0, 0.16],
    ],
  ],
  T: [
    [
      [0, 1],
      [1, 1],
    ],
    [
      [0.5, 1],
      [0.5, 0],
    ],
  ],
  P: [
    [
      [0, 0],
      [0, 1],
      [0.72, 1],
      [1, 0.88],
      [1, 0.63],
      [0.73, 0.5],
      [0, 0.5],
    ],
  ],
  O: [
    [
      [0, 0.76],
      [0.1, 0.9],
      [0.33, 1],
      [0.67, 1],
      [0.9, 0.9],
      [1, 0.76],
      [1, 0.24],
      [0.9, 0.1],
      [0.67, 0],
      [0.33, 0],
      [0.1, 0.1],
      [0, 0.24],
      [0, 0.76],
    ],
  ],
  "1": [
    [
      [0.15, 0.75],
      [0.55, 1],
      [0.55, 0],
    ],
  ],
  "2": [
    [
      [0, 0.8],
      [0.21, 1],
      [0.74, 1],
      [1, 0.83],
      [1, 0.66],
      [0, 0],
      [1, 0],
    ],
  ],
  "3": [
    [
      [0, 0.9],
      [0.23, 1],
      [0.78, 1],
      [1, 0.84],
      [1, 0.67],
      [0.75, 0.51],
      [0.4, 0.51],
    ],
    [
      [0.75, 0.51],
      [1, 0.35],
      [1, 0.17],
      [0.78, 0],
      [0.21, 0],
      [0, 0.15],
    ],
  ],
  "4": [
    [
      [0.75, 0],
      [0.75, 1],
      [0, 0.32],
      [1, 0.32],
    ],
  ],
  "5": [
    [
      [0.96, 1],
      [0.07, 1],
      [0, 0.5],
      [0.22, 0.58],
      [0.75, 0.58],
      [1, 0.43],
      [1, 0.17],
      [0.78, 0],
      [0.21, 0],
      [0, 0.15],
    ],
  ],
  "6": [
    [
      [0.94, 0.88],
      [0.7, 1],
      [0.34, 1],
      [0.1, 0.87],
      [0, 0.61],
      [0, 0.21],
      [0.22, 0],
      [0.72, 0],
      [1, 0.18],
      [1, 0.39],
      [0.76, 0.56],
      [0.25, 0.56],
      [0, 0.42],
    ],
  ],
  "7": [
    [
      [0, 1],
      [1, 1],
      [0.21, 0],
    ],
  ],
  "8": [
    [
      [0.24, 0.53],
      [0, 0.66],
      [0, 0.85],
      [0.22, 1],
      [0.78, 1],
      [1, 0.85],
      [1, 0.66],
      [0.76, 0.53],
      [0.24, 0.53],
      [0, 0.39],
      [0, 0.16],
      [0.22, 0],
      [0.78, 0],
      [1, 0.16],
      [1, 0.39],
      [0.76, 0.53],
    ],
  ],
  "9": [
    [
      [0.06, 0.12],
      [0.3, 0],
      [0.66, 0],
      [0.9, 0.13],
      [1, 0.39],
      [1, 0.79],
      [0.78, 1],
      [0.28, 1],
      [0, 0.82],
      [0, 0.61],
      [0.24, 0.44],
      [0.75, 0.44],
      [1, 0.58],
    ],
  ],
};
/** @param pen - Physical sign face. @param text - Supported characters.
 * @param paint - Pigment. @param width - Total width. @param height - Cap height. */
export function legend(pen: Lettering, text: string, paint: Stock, width: number, height: number) {
  const pitch = width / text.length;
  for (const [i, c] of Array.from(text).entries()) {
    const strokes = shapes[c === "0" ? "O" : c];
    if (!strokes) throw Error("Unsupported road lettering");
    const cx = pitch * (i + 0.5) - width / 2;
    for (const [j, line] of strokes.entries()) {
      pen.line(
        "char." + String(i) + "." + String(j),
        paint,
        Math.min(0.145 * height, 0.205 * pitch),
        ...line.map(([x, y]) => [cx + (x - 0.5) * pitch * 0.66, (y - 0.5) * height] as const),
      );
    }
  }
}
/** @param pen - Foreground film, including the crossing's zebra bars. */
export function crossing(pen: Lettering, mirror = false) {
  const p = (x: number, y: number) => [mirror ? -x : x, y] as const;
  for (let j = -2; j <= 2; j++)
    pen.block("stripe." + String(j + 2), "ink", p(j * 0.11, -0.255), 0.071, 0.037);
  pen.disk("head", "ink", p(0.049, 0.128), 0.044);
  pen.line("torso", "ink", 0.079, p(0.028, 0.059), p(-0.028, -0.079));
  pen.line(
    "shoulders",
    "ink",
    0.035,
    p(-0.112, -0.05),
    p(-0.069, 0.047),
    p(0.015, 0.048),
    p(0.075, -0.045),
    p(0.143, -0.067),
  );
  pen.line(
    "stride",
    "ink",
    0.049,
    p(-0.153, -0.194),
    p(-0.084, -0.166),
    p(-0.021, -0.061),
    p(0.112, -0.202),
  );
}

/** @param pen - Circular front face. Both silhouettes share the same
 * geometry at equal scale; the second car is distinguished by its pigment. */
export function overtaking(pen: Lettering) {
  for (const [i, mat] of (["warning", "ink"] as const).entries()) {
    const x = (i - 0.5) * 0.34;
    const id = "car." + String(i);
    pen.line(
      id + ".roof",
      mat,
      0.029,
      [x - 0.12, -0.003],
      [x - 0.075, 0.118],
      [x + 0.071, 0.118],
      [x + 0.115, -0.003],
    );
    pen.block(id + ".body", mat, [x, -0.051], 0.264, 0.123);
    for (const side of [-1, 1])
      pen.block(id + ".wheel." + String(side), mat, [x + side * 0.082, -0.119], 0.054, 0.058);
  }
}
/** @param pen - Dark bus body and wheels. @param cut - Contrasting window film. */
export function bus(pen: Lettering, cut: Lettering) {
  pen.block("body", "ink", [0, 0.002], 0.66, 0.31);
  for (const side of [-1, 1])
    pen.disk("wheel." + String(side), "ink", [side * 0.205, -0.136], 0.063);
  for (let j = -2; j <= 2; j++)
    cut.block("window." + String(j + 2), "paint", [0.126 * j, 0.06], 0.104, 0.132);
  cut.block("door", "paint", [0.252, -0.055], 0.104, 0.12);
}
