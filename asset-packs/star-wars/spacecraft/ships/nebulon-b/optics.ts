/** Caller-supplied source is never sampled for its appearance. This is a
 * luminous open-cell optical face; the shared RGB elements are its local
 * enamel and the alpha byte is a fraction of live emission, not a shadow.
 * There is no baked halo or colour beyond the original optical boundary. */
export function faceMap() {
  const size = 128;
  const rgba = new Uint8Array(size * size * 4);
  const sat = (v: number) => Math.min(1, Math.max(0, v));
  const band = (v: number, w: number) => Math.exp((-v * v) / (w * w));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (2 * x + 1) / size - 1,
        v = (2 * y + 1) / size - 1,
        r = Math.hypot(u, v),
        a = Math.atan2(v, u);
      const iris = band(r - 0.79, 0.036),
        arc = band(r - 0.6, 0.022);
      const seam = band(Math.sin(12 * a), 0.15) * sat((r - 0.52) * 7);
      const core = sat(1 - r * r * 1.44),
        edge = sat((0.97 - r) * 7);
      const flux = sat((core * 0.79 + 0.09 + 0.64 * iris + 0.14 * arc) * (1 - 0.45 * seam) * edge);
      const i = 4 * (size * y + x);
      rgba.set(
        [
          18 + 165 * core + 46 * iris,
          44 + 154 * edge + 31 * iris,
          72 + 164 * edge,
          Math.round(255 * flux),
        ],
        i,
      );
    }
  return (q: Float32Array) => {
    const uv = new Float32Array((q.length / 3) * 2);
    for (const axis of [0, 1]) {
      let hi = -Infinity,
        lo = Infinity;
      for (let i = axis; i < q.length; i += 3) {
        lo = Math.min(lo, q[i] ?? NaN);
        hi = Math.max(hi, q[i] ?? NaN);
      }
      if (hi - lo < 1e-6) throw Error("Collapsed optical footprint");
      for (let j = 0; j < q.length / 3; j++)
        uv[2 * j + axis] = ((q[j * 3 + axis] ?? NaN) - lo) / (hi - lo);
    }
    return { width: size, height: size, rgba, uv, emissionMask: true as const };
  };
}
