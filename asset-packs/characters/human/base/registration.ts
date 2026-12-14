import { projection } from "./sections";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** @param source - One signed, fixed point reference drawing.
 * @returns Bilinear lookups over compact, privately owned station tables.
 * Each worker decodes only requested endpoints, and only once. The scan
 * itself, including source triangle traversal, is exclusively offline. */
function register(source: string) {
  const bytes = atob(source);
  let offset = 0;
  function grid(rows: number, cols: number) {
    const out = new Float32Array(rows * cols);
    for (let n = 0; n < out.length; n++) {
      const sample = bytes.charCodeAt(offset) | (bytes.charCodeAt(offset + 1) << 8);
      out[n] = (sample >= 32768 ? sample - 65536 : sample) * 0.01;
      offset += 2;
    }
    const read = (i: number) => out[i] ?? NaN;
    return (column: number, height: number) => {
      const u = Math.min(cols - 1, Math.max(0, column)),
        v = Math.min(rows - 1, Math.max(0, height));
      const i = Math.min(cols - 2, Math.floor(u)),
        j = Math.min(rows - 2, Math.floor(v));
      const n = j * cols + i;
      return mix(
        mix(read(n), read(n + 1), u - i),
        mix(read(n + cols), read(n + cols + 1), u - i),
        v - j,
      );
    };
  }

  const tables = {
    portrait: grid(116, 39),
    trunk: grid(35, 25),
    arm: grid(41, 33),
    leg: grid(41, 33),
  };
  if (offset !== bytes.length) throw Error("Invalid Studio registration table");
  return tables;
}
let male: ReturnType<typeof register> | undefined, female: ReturnType<typeof register> | undefined;

/** @param region - Body chart. @param w - Continuous frame blend.
 * @param u - Registered column. @param v - Registered latitude.
 * @returns A measured dimension from the actual source sculpts, mm. */
export function measured(
  region: keyof ReturnType<typeof register>,
  w: number,
  u: number,
  v: number,
) {
  if (w === 1) return (female ??= register(projection.female))[region](u, v);
  const a = (male ??= register(projection.male))[region](u, v);
  return w === 0 ? a : mix(a, (female ??= register(projection.female))[region](u, v), w);
}
