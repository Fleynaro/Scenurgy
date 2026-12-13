import {
  centre,
  rect,
  unit,
  type Avenue,
  type Deck,
  type PlanPoint,
  type Span,
  type Survey,
} from "./survey";

/** Stations increase down the boulevard, offsets towards its right bank.
 * Keeping both signs in the same basis avoids mirroring one abutment.
 * @param a - Axis in degrees and metres. */
function frame(a: Avenue) {
  const rad = (a.bearing * Math.PI) / 180;
  const co = Math.cos(rad),
    si = Math.sin(rad);
  return {
    ...a,
    lateral: ([x, z]: PlanPoint) => x * co - z * si - a.offset,
    along: ([x, z]: PlanPoint) => x * si + z * co,
    position: (s: number, t: number): PlanPoint => [
      s * si + (a.offset + t) * co,
      s * co - (a.offset + t) * si,
    ],
  };
}
type Cut = ReturnType<typeof frame>;

/** Sutherland–Hodgman halfspace clip. A crossing lies at t=dA/(dA-dB);
 * the branch only interpolates opposite signs, never parallel edges.
 * @param ring - Input convex compartment.
 * @param distance - Inward distance to one cut line.
 * @returns The half retained; structural slivers shorter than 5 cm on a
 * kilometre-scale drawing are collapsed before float32 tessellation. */
function clip(ring: readonly PlanPoint[], distance: (p: PlanPoint) => number): PlanPoint[] {
  let a = ring.at(-1);
  if (!a) return [];
  const out: PlanPoint[] = [];
  let da = distance(a);
  for (const b of ring) {
    const db = distance(b);
    if (da < 0 !== db < 0) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    if (db >= 0) out.push(b);
    a = b;
    da = db;
  }
  return out.filter(([x, z], i) => {
    const prev = out.at(i - 1);
    return prev && Math.hypot(x - prev[0], z - prev[1]) > 0.05;
  });
}

/** Split a plot into the two banks of a cut. Distant plots are not copied.
 * @param input - Survey data. @param cuts - Boulevard frames.
 * @returns Complete distinct raised terraces, keyed by subdivision address. */
function terraces(input: Survey, cuts: readonly Cut[]): Deck[] {
  const { seed, x, z, baseY, relief } = input;
  const decks: Deck[] = [];
  /** @param key - Binary tree key, unaffected by clipping.
   * @param ring - Partial deck polygon. @param path - Ordered bank suffix.
   * @param i - Next cut. */
  function carve(key: number, ring: PlanPoint[], path: string, i: number) {
    if (ring.length < 3) return;
    const cut = cuts[i];
    if (cut) {
      const r = cut.width / 2;
      const side = ring.map(cut.lateral);
      if (Math.min(...side) >= r || Math.max(...side) <= -r) {
        carve(key, ring, path, i + 1);
        return;
      }
      for (const s of [-1, 1]) {
        carve(
          key,
          clip(ring, (p) => s * cut.lateral(p) - r),
          path + "." + String(i) + (s > 0 ? "r" : "l"),
          i + 1,
        );
      }
      return;
    }
    // Narrow cut-offs are exposed utility wells. Do not force an entire bank
    // into the pointed remnant of a diagonal cut.
    let twiceArea = 0;
    for (const [j, a] of ring.entries()) {
      const b = ring.at(j - 1);
      if (b) twiceArea += b[0] * a[1] - b[1] * a[0];
    }
    if (twiceArea < 360) return;
    const [u, v] = centre(ring);
    // A long-wavelength grade and independent plant heights let multiple
    // adjacent roofs read as one buried district, not a plain noise carpet.
    const grade = Math.sin((8 * u) / x + (2 * v) / z) * Math.cos((6 * v) / z - (4 * u) / x);
    const y = baseY + relief * (0.54 + 0.12 * grade + 0.17 * unit(seed, key * 19));
    decks.push({ id: "city.land.bank." + String(key) + path, ring, y });
  }
  /** Bisect the longer dimension, dividing area in proportion to the two
   * integer populations. Jitter the cut ratio to prevent repeated blocks.
   * @param lo - Lower corner. @param hi - Upper corner.
   * @param key - Rooted address. @param n - Remaining compartment quota. */
  function split(lo: PlanPoint, hi: PlanPoint, key: number, n: number) {
    const w = hi[0] - lo[0],
      d = hi[1] - lo[1];
    if (n === 1) {
      // The odd cubic fixes both survey edges. Its derivative is always
      // positive for concentration < 1, so squeezing plots at the core cannot
      // invert shared boundaries or open cracks before the seam cut.
      const warp = (v: number, b: number) => v * (1 - input.concentration * (1 - (v / b) ** 2));
      const a = warp(lo[0], x),
        b = warp(lo[1], z),
        c = warp(hi[0], x),
        d = warp(hi[1], z);
      const m = Math.min((c - a) * 0.15, (d - b) * 0.15, input.seam * 0.5);
      carve(key, rect(a + m, b + m, c - m, d - m), "", 0);
      return;
    }
    const j = key * 19;
    const alongX = w > d * (0.78 + 0.44 * unit(seed, j + 1));
    const left = Math.round(n * (0.36 + 0.28 * unit(seed, j + 2)));
    const t = left / n + (unit(seed, j + 3) - 0.5) * 0.12;
    const a = lo[0] + w * t,
      b = lo[1] + d * t;
    split(lo, alongX ? [a, hi[1]] : [hi[0], b], key * 2, left);
    split(alongX ? [a, lo[1]] : [lo[0], b], hi, key * 2 + 1, n - left);
  }
  split([-x, -z], [x, z], 1, input.coverage);
  return decks;
}

/** @param survey - Current survey. @param cuts - Lines defining both banks.
 * @param decks - Clipped stock. @returns Width-tested bridge decks. Stations
 * over a conflicting opening, poorly aligned bank or reserved plinth are
 * omitted rather than spanning the wrong surface or moving the tower. */
function crossings(survey: Survey, cuts: readonly Cut[], decks: readonly Deck[]): Span[] {
  const spans: Span[] = [];
  if (!survey.spanInterval) return spans;
  for (const cut of cuts) {
    const half = cut.width / 2;
    const width = Math.min(22, cut.width * 0.29);
    const stations = new Map<number, { left?: Deck; right?: Deck }>();
    for (const deck of decks) {
      for (const s of [-1, 1]) {
        // Endpoints come from the exact same line equation as clipping. A
        // micrometre tolerance accommodates the preceding double arithmetic.
        const edges = deck.ring
          .filter((p) => Math.abs(cut.lateral(p) - s * half) < 1e-6)
          .map(cut.along);
        if (edges.length < 2) continue;
        const first = Math.ceil((Math.min(...edges) + width / 2) / survey.spanInterval);
        const last = Math.floor((Math.max(...edges) - width / 2) / survey.spanInterval);
        for (let i = first; i <= last; i++) {
          const station = stations.get(i) ?? {};
          if (s < 0) station.left = deck;
          else station.right = deck;
          stations.set(i, station);
        }
      }
    }
    for (const [index, { left, right }] of stations) {
      if (!left || !right || Math.abs(left.y - right.y) > cut.width * 0.32) continue;
      const u = index * survey.spanInterval;
      const a = cut.position(u, -half),
        b = cut.position(u, half);
      // Project a generous plan box including both ends onto each axis.
      const x = (a[0] + b[0]) / 2,
        z = (a[1] + b[1]) / 2;
      const w = Math.abs(a[0] - b[0]) + width,
        d = Math.abs(a[1] - b[1]) + width;
      if (
        survey.pads.some(
          (p) => Math.abs(p.x - x) * 2 <= p.width + w && Math.abs(p.z - z) * 2 <= p.depth + d,
        )
      )
        continue;
      spans.push({
        id: "city.land.crossing." + cut.id + "." + String(index),
        ends: [a, b],
        levels: [left.y, right.y],
        width,
        banks: [left.id, right.id],
      });
      if (spans.length > 440) throw new RangeError("Avenue crossing budget exceeded");
    }
  }
  return spans;
}

/** @param input - Admitted survey. @returns Building-independent plan, identical
 * at all LODs and for every lighting state. */
export function planTerraces(input: Survey) {
  const cuts = input.cuts.map(frame);
  const decks = terraces(input, cuts);
  const floor = rect(-input.x, -input.z, input.x, input.z);
  // The actual floor can still be seen beneath each crossing; the boulevard
  // is an inset ribbon on this surface, not a painted silhouette on the city.
  const avenues = cuts
    .map((cut, i) => ({
      id: "city.land.route." + cut.id,
      y: input.baseY + 1.5 + i * 2,
      ring: clip(
        clip(floor, (p) => cut.width * 0.3 - cut.lateral(p)),
        (p) => cut.width * 0.3 + cut.lateral(p),
      ),
    }))
    .filter((d) => d.ring.length >= 3);
  if (decks.length > 1200) throw new RangeError("Terrace clipping budget exceeded");
  return { floor, decks, avenues, spans: crossings(input, cuts, decks) };
}
export type LandPlan = ReturnType<typeof planTerraces>;
