import type { Cell, SiteBatch, SitePartRange, SitePlan } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";

// The mandatory input stays usable when optional display work is too large.
// One 8×8 signed owner, or a small independent survey. No world-sized search.
const extraLimit = 512;
const sourceLimit = 384 * 1024;
const bare = (part: SitePartRange) =>
  part.owner === null && (part.part === "ground" || part.part === "bank");

// Only locally projected ranges are aliases. Neither worker-supplied object
// fields nor unrelated snapshots may redirect a pick. Lifetime follows the cut.
const aliases = new WeakMap<SitePartRange, SitePartRange>();
const providers = new WeakMap<SiteBatch, SiteBatch>();

/** @param draw - A resident renderer batch. @returns Unmodified provider
 * triangles for the signed pedestrian sight query and other non-raster reads. */
export function providerBatch(draw: SiteBatch) {
  return providers.get(draw) ?? draw;
}

/** @param run - Current display cut. @returns The exact provider face interval
 * for external selection, including the original object identity. */
export function providerRun(run: SitePartRange) {
  return aliases.get(run) ?? run;
}

/** @param source - One verified material batch. Never edited or shared between owners.
 * @param plan - Survey pitch and extent, not its neighbours' geometry.
 * @param cell - Signed page address, omitted for the retained survey.
 * @param capacity - Optional preflight reservation in new point/triangle pairs.
 * @returns A presentation copy with the same oriented planes and part ownership,
 * or the original on no change, missing authority or overflow. Only index fans
 * and affine points ON existing dry edges are allowed. No skirt, lift, remapping
 * to another page's normals, broadening of a bank or new physical surface.
 *
 * Rasterizers round endpoints *after* perspective division. A coarse A─C and
 * its fine C─B─A neighbour need not agree then, even if B is on line AC.
 * Resolve the same subdivision before projection. The lattice is only for
 * finding split parameters: never snap the provider's actual positions.
 */
export function rasterEdges(
  source: SiteBatch,
  plan: Pick<SitePlan, "size" | "cellSize">,
  cell?: Cell,
  capacity = extraLimit,
): SiteBatch {
  const { positions, indices, parts } = source;
  const n = cell ? frontierSide : plan.size,
    pitch = plan.cellSize;
  const count = positions.length / 3;
  if (
    source.material !== "earth" ||
    n > 31 ||
    plan.size > 31 ||
    !(pitch > 0) ||
    !parts.some(bare) ||
    parts.some((p) => aliases.has(p)) ||
    40 * count + indices.byteLength > sourceLimit ||
    indices.length > 3 * 4096
  )
    return source;

  // Twelfths cover halves, ordinary shore thirds and thirds of a half
  // interval where a signed owner meets the original half-pitch survey cut.
  // Only exact local stock stations (within Float32 storage error) qualify.
  const stride = (n + 1) * 12 + 1;
  const mark = new Uint8Array(stride * stride);
  const address = new Uint32Array(count);
  const axis = (v: number) => {
    const k = 12 * (v / pitch + n / 2);
    const q = Math.round(k);
    return Math.abs(k - q) < 0.0001 && q >= 0 && q < stride ? q : -1;
  };
  for (const p of parts) {
    if (!bare(p)) continue;
    for (let i = p.firstFace * 3; i < 3 * (p.firstFace + p.faceCount); i++) {
      const key = Number(indices[i]);
      if (address[key]) continue;
      const u = axis(Number(positions[3 * key])),
        v = axis(Number(positions[3 * key + 2]));
      if (u < 0 || v < 0) continue;
      const id = v * stride + u;
      mark[id] = 1;
      address[key] = id + 1;
    }
  }
  const baseX = (cell?.[0] ?? 0) * n,
    baseZ = (cell?.[1] ?? 0) * n;
  const knots: [number, number, number][] = [];
  // An unshared perimeter has no visible neighbour at staging time. Both
  // owners independently reserve the same legal knots, even if one is
  // evicted later. The original has a half-station boundary inside the
  // signed lattice. Integer global cells never reach a Float32 attribute.
  const split = (a: number, b: number) => {
    const start = Number(address[a]) - 1,
      end = Number(address[b]) - 1;
    if (start < 0 || end < 0) return;
    const x = start % stride,
      z = Math.floor(start / stride);
    const alongX = z === Math.floor(end / stride);
    if (!alongX && end % stride !== x) return;
    const step = alongX ? 1 : stride;
    const span = Math.abs((end - start) / step);
    if (span < 2 || span > 12) return;
    const fixed = alongX ? z : x;
    const cross = 12 * (alongX ? baseZ : baseX) + fixed;
    const boundary =
      (cell && (fixed === 6 || fixed === 12 * n + 6)) || cross === 0 || cross === plan.size * 12;
    const from = alongX ? x : z,
      sign = Math.sign(end - start);
    let cuts: number[] | undefined;
    for (let i = 1; i < span; i++) {
      if (!mark[start + i * step * sign]) {
        if (!boundary) continue;
        const along = from + i * sign - 6;
        const station = (alongX ? baseX : baseZ) + Math.floor(along / 12);
        const portion = (along + 12) % 12;
        const half = station === -1 || station === plan.size - 1;
        if (
          portion !== 4 &&
          portion !== 6 &&
          portion !== 8 &&
          !(half && (portion === 2 || portion === 3 || portion === 9 || portion === 10))
        )
          continue;
      }
      cuts ??= [];
      cuts.push(count + knots.length);
      knots.push([a, b, i / span]);
    }
    return cuts;
  };

  const changed = new Map<number, number[]>();
  for (const p of parts) {
    if (!bare(p)) continue;
    for (let i = p.firstFace * 3; i < 3 * (p.firstFace + p.faceCount); i += 3) {
      let a = Number(indices[i]),
        b = Number(indices[i + 1]),
        c = Number(indices[i + 2]);
      let ab = split(a, b),
        bc = split(b, c);
      const ca = split(c, a);
      if (!ab && !bc && !ca) continue;
      if (knots.length > extraLimit || (ab && bc && ca)) return source;
      // Rotate (without reversing) the source triangle so CA is unsplit.
      // Fan from C along the first side and then from the last new point
      // along the second. A naive corner fan produces zero-area faces.
      if (ca) {
        if (ab) {
          [a, b, c] = [c, a, b];
          bc = ab;
          ab = ca;
        } else {
          [a, b, c] = [b, c, a];
          ab = bc;
          bc = ca;
        }
      }
      const out: number[] = [];
      if (ab)
        for (const k of ab) {
          out.push(a, k, c);
          a = k;
        }
      if (bc)
        for (const k of bc) {
          out.push(a, b, k);
          b = k;
        }
      out.push(a, b, c);
      changed.set(i, out);
    }
  }
  if (!knots.length || !(knots.length <= capacity)) return source;
  const append = (values: Float32Array, components: number) => {
    const data = new Float32Array(values.length + knots.length * components);
    data.set(values);
    let i = values.length;
    for (const [a, b, t] of knots)
      for (let j = 0; j < components; j++) {
        data[i++] =
          Number(values[a * components + j]) * (1 - t) + Number(values[b * components + j]) * t;
      }
    return data;
  };
  const faces = new Uint16Array(indices.length + 3 * knots.length);
  let cursor = 0;
  const runs = parts.map((original): SitePartRange => {
    const firstFace = cursor / 3;
    for (
      let i = 3 * original.firstFace;
      i < 3 * (original.firstFace + original.faceCount);
      i += 3
    ) {
      const out = changed.get(i);
      if (out) {
        faces.set(out, cursor);
        cursor += out.length;
      } else {
        faces[cursor++] = Number(indices[i]);
        faces[cursor++] = Number(indices[i + 1]);
        faces[cursor++] = Number(indices[i + 2]);
      }
    }
    const projected = {
      owner: original.owner,
      part: original.part,
      firstFace,
      faceCount: cursor / 3 - firstFace,
    };
    aliases.set(projected, original);
    return projected;
  });
  const draw = {
    ...source,
    parts: runs,
    positions: append(positions, 3),
    normals: append(source.normals, 3),
    colors: append(source.colors, 4),
    indices: faces,
  };
  providers.set(draw, source);
  return draw;
}
