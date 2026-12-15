import sections from "./slices.json";

/** @param z - Position in metres. @param k - Measured profile column.
 * Columns are [longitudinal station, edge half-width, shoulder crown,
 * inner spine edge, spine crown, 13 evenly spaced upper wing samples].
 * Interpolate surrounding measured triangle cuts. Only the short tip
 * and root margins need linear extrapolation (under 5 cm). */
export function section(z: number, k: number) {
  let i = 1;
  while (i < sections.length - 1 && (sections[i]?.[0] ?? Infinity) < z) i++;
  const a = sections[i - 1],
    b = sections[i];
  const left = a?.[0],
    right = b?.[0],
    v = a?.[k],
    w = b?.[k];
  if (
    left === undefined ||
    right === undefined ||
    v === undefined ||
    w === undefined ||
    right <= left
  )
    throw RangeError("Invalid A-wing section sample");
  return v + ((w - v) * (z - left)) / (right - left);
}

/** @param z - Metres from centre. @param x - Fraction across a shoulder.
 * The inboard station can lie inside the cockpit opening. Always use
 * the intact shoulder crown there. Clamp scallops to a thin rolled hem
 * at the outside edge, avoiding overlapping upper and lower surfaces. */
export function ordinate(z: number, x: number) {
  const t = 12 * x,
    i = Math.max(0, Math.min(11, Math.floor(t)));
  const a = i === 0 ? section(z, 2) : section(z, 5 + i);
  const b = section(z, 6 + i);
  return Math.max(0.006, a + (t - i) * (b - a));
}

/** @param begin - Aft limit. @param end - Forward limit. @param stride -
 * Mid and Far retain a strict subset of the surveyed station grid. */
export function stations(begin: number, end: number, stride: number) {
  const list = [begin];
  for (const [i, record] of sections.entries()) {
    const z = record[0];
    if (z !== undefined && z > begin + 0.009 && z < end - 0.009 && i % stride === 0) list.push(z);
  }
  list.push(end);
  return list;
}
