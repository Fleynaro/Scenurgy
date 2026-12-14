/** Project face-local, unshared corners onto their dominant material plane.
 * @param positions - Packed XYZ metres in a common fabrication frame.
 * @param normals - Packed face normals, not smoothed normals across creases.
 * @param period - Physical edge length of the square repeat, in metres.
 * @returns Signed UV tile coordinates for a repeatV surface. Do not clamp,
 * normalize by room bounds or apply fract() here: neighbouring panels must
 * meet in phase and a quad spanning N periods needs a nonzero derivative
 * to let the sampler choose the right mip level at grazing incidence.
 * This chart is presentation-only; it does not change any SDK vertex. */
export function metricChart(positions: Float32Array, normals: Float32Array, period: number) {
  if (
    positions.length !== normals.length ||
    positions.length % 3 !== 0 ||
    !(period > 0 && Number.isFinite(period))
  )
    throw RangeError("Invalid material chart");
  const uv = new Float32Array((positions.length / 3) * 2);
  for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
    const x = Math.abs(normals[i] ?? NaN),
      y = Math.abs(normals[i + 1] ?? NaN),
      z = Math.abs(normals[i + 2] ?? NaN);
    if (!Number.isFinite(x + y + z) || x * x + y * y + z * z < 1e-8)
      throw RangeError("Missing material normal");
    // XZ for floors and soffits, ZY for side plates, XY for end caps.
    const up = y >= Math.max(x, z);
    uv[j] = (positions[i + (up || z >= x ? 0 : 2)] ?? NaN) / period;
    uv[j + 1] = (positions[i + (up ? 2 : 1)] ?? NaN) / period;
  }
  return uv;
}
