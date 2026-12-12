import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { cosmosHash } from "../geometry";
import type { CosmosVec3 } from "../geometry";
import type { Values, viewing } from "./controls";

/** Shared XYZ orientation and seed space in the two editors. */
type View = Values<typeof viewing>;
/** One full rotation in radians, using a right-handed +Y north frame. */
export const turn = 2 * Math.PI;

/** @param packed - Inspector sRGB8. @returns Linear RGB for the unlit vertex stream.
 * Transfer constants are the standard sRGB piecewise inverse, not an object-lighting curve.
 */
export function linear(packed: number): CosmosVec3 {
  const channel = (byte: number) => {
    const v = (byte & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return [channel(packed >>> 16), channel(packed >>> 8), channel(packed)];
}

/** @param a - Linear colour at zero. @param b - Linear colour at one.
 * @param t - Normalized fraction. @returns Componentwise linear light mixture. */
export function mix(a: CosmosVec3, b: CosmosVec3, t: number): CosmosVec3 {
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
}

/** @param v - Input control angles in degrees. @returns A rigid local-to-display transform.
 * +X is the reference meridian. Apply intrinsic spin, tilt the pole around X, then
 * rotate the resulting line of nodes about +Y. No translation, scaling or reflection.
 */
function rotation(v: View) {
  const rad = turn / 360;
  const c = Math.cos(v.spinDeg * rad),
    s = Math.sin(v.spinDeg * rad);
  const h = Math.cos(v.inclinationDeg * rad),
    j = Math.sin(v.inclinationDeg * rad);
  const a = Math.cos(v.nodeDeg * rad),
    b = Math.sin(v.nodeDeg * rad);
  return (x: number, y: number, z: number): CosmosVec3 => {
    const u = x * c + z * s,
      w = z * c - x * s,
      north = y * h - w * j,
      depth = w * h + y * j;
    return [u * a + depth * b, north, depth * a - u * b];
  };
}

/** @param strength - Per-address concentration (stellar brightness or gas density).
 * @returns A sparse mask of intrinsically bright tracers with a resolved core.
 * Reserve at most one three-plane peak per twelve consecutive kernel addresses;
 * a page is a budget unit, not a spatial tile. Prefix LODs retain winners of
 * complete pages. The two extra fans cost at most 2 × ceil(16000/12) = 2668,
 * even when every sample is bright. No sort or full-LOD allocation is needed.
 */
export function resolvedPeaks(strength: Float32Array): Uint8Array {
  const mask = new Uint8Array(strength.length);
  for (let first = 0; first < strength.length; first += 12) {
    let peak = first;
    for (let i = first + 1; i < Math.min(strength.length, first + 12); i++) {
      if ((strength[i] ?? 0) > (strength[peak] ?? 0)) peak = i;
    }
    mask[peak] = 1;
  }
  return mask;
}

/** Each ray samples an unresolved population, not one pickable World object.
 * Pack by owner first, then by material, so a whole filament or arm is a single
 * contiguous pick range even when its input samples arrived interleaved. */
type Owners = Map<string, number[]>;

/** A job-local collection of optical impostors. No engine scene, camera, global RNG,
 * physics shell or long-lived mutable state. All points use the local reference radius. */
export class OpticalField {
  /** Ordered source-over layers. Each layer becomes one draw independent of point count. */
  private readonly layers = new Map<string, Owners>();
  /** Number of four-triangle radial fans, including the three planes of luminous sources. */
  private count = 0;

  /**
   * @param material - Stable medium ID. @param part - Construction address, not a sample index.
   * @param at - Local XYZ in reference radii. @param radius - Display blur radius in the same units.
   * @param rgb - Linear tint. @param alpha - Pre-exposure central cover, zero omits the feature.
   * @param planes - One stochastic plane per statistical tracer, three orthogonal planes for
   * individually visible sources. Multiple planes prevent a point source vanishing edge-on.
   */
  add(
    material: string,
    part: string,
    at: CosmosVec3,
    radius: number,
    rgb: CosmosVec3,
    alpha: number,
    planes: 1 | 3 = 1,
  ) {
    if (alpha <= 0 || radius <= 0) return;
    // Independent of family-specific sliders: a second check before any vertex allocation.
    if (this.count + planes > 48000) throw new RangeError("Deep-sky optical budget exceeded");
    const owners = this.layers.get(material) ?? new Map<string, number[]>();
    this.layers.set(material, owners);
    const rows = owners.get(part) ?? [];
    owners.set(part, rows);
    for (let axis = 0; axis < planes; axis++)
      rows.push(...at, radius, ...rgb, alpha, planes === 1 ? -1 : axis);
    this.count += planes;
  }

  /** @param family - Stable pack-local object ID. @param v - Admitted inputs, not global scene settings.
   * @param facts - Family-specific declarations with explicit physical units.
   * @returns Worker-transferable batches. One local display metre represents radiusLy light-years;
   * extent includes the blur kernel, any tidal tails and extended halos.
   */
  finish(
    family: string,
    v: View & { readonly radiusLy: number },
    facts: Readonly<Record<string, string | number>>,
  ): GalleryModel {
    if (this.count === 0) throw new RangeError("No visible deep-sky optical population");
    const transform = rotation(v);
    const meshes: GalleryMesh[] = [];
    for (const [material, owners] of this.layers) {
      const samples = Array.from(owners.values()).reduce((sum, rows) => sum + rows.length / 9, 0);
      // Each soft diamond has one centre and four rim vertices. Do not reuse vertices
      // between intersecting fans: their normals and outward CCW windings differ.
      const positions = new Float32Array(samples * 15),
        normals = new Float32Array(samples * 15);
      const colors = new Float32Array(samples * 20);
      const indices =
        samples * 5 <= 65536 ? new Uint16Array(samples * 12) : new Uint32Array(samples * 12);
      const surfaces: NonNullable<GalleryMesh["surfaces"]>[number][] = [];
      let cursor = 0;
      const batch = family + "." + material;
      for (const [part, rows] of owners) {
        const firstIndex = cursor * 12;
        for (let offset = 0; offset < rows.length; offset += 9) {
          // Compact rows are written only by add(); nine scalars per fan. Use a local
          // address so removing a different slot cannot rotate a surviving population.
          const x = rows[offset] ?? 0,
            y = rows[offset + 1] ?? 0,
            z = rows[offset + 2] ?? 0,
            r = rows[offset + 3] ?? 0;
          const red = rows[offset + 4] ?? 0,
            green = rows[offset + 5] ?? 0,
            blue = rows[offset + 6] ?? 0;
          const opacity = rows[offset + 7] ?? 0,
            axis = rows[offset + 8] ?? 0;
          // Geometric area varies with viewing angle. Isotropic normal directions
          // (uniform cos polar angle, uniform azimuth) avoid a privileged flat view.
          const phi = axis < 0 ? turn * cosmosHash(v.seed, offset, 304) : (axis * turn) / 4;
          const mu = axis < 0 ? 2 * cosmosHash(v.seed, offset, 305) - 1 : axis === 2 ? 1 : 0;
          const cx = Math.cos(phi),
            sz = Math.sin(phi),
            q = Math.sqrt(1 - mu * mu);
          const normal = transform(q * cx, mu, q * sz);
          // An orthonormal right-handed tangent pair u, v=n×u. Thus u×v=n even
          // at the pole, unlike cross(n,Y) which would collapse to zero.
          const u = transform(-sz, 0, cx),
            w = transform(mu * cx, -q, mu * sz);
          const center = transform(x, y, z);
          const base = cursor * 5;
          for (let k = 0; k < 5; k++) {
            const index = base + k;
            const delta = k % 2 === 1 ? u : w;
            const width = k === 0 ? 0 : k < 3 ? r : -r;
            positions[index * 3] = center[0] + delta[0] * width;
            positions[index * 3 + 1] = center[1] + delta[1] * width;
            positions[index * 3 + 2] = center[2] + delta[2] * width;
            normals.set(normal, index * 3);
            colors[index * 4] = red;
            colors[index * 4 + 1] = green;
            colors[index * 4 + 2] = blue;
            // A dark dust sample attenuates, rather than emits. Changing artistic
            // exposure cannot change the dust column itself. No opaque depth sheet.
            colors[index * 4 + 3] =
              k === 0 ? Math.min(0.995, opacity * (material === "dust" ? 1 : v.exposure)) : 0;
            if (k === 0) continue;
            const t = cursor * 12 + (k - 1) * 3;
            indices[t] = base;
            indices[t + 1] = index;
            indices[t + 2] = base + 1 + (k % 4);
          }
          cursor++;
        }
        const owner = family + "." + part;
        surfaces.push({
          part: owner,
          slot: parseLocalId(owner + "." + material, ""),
          firstIndex,
          indexCount: cursor * 12 - firstIndex,
        });
      }
      meshes.push({
        part: batch,
        material: batch,
        color: [1, 1, 1],
        unlit: true,
        positions,
        normals,
        colors,
        indices,
        surfaces,
      });
    }
    return {
      meshes,
      presentation: "space",
      facts: {
        ...facts,
        seed: v.seed,
        lod: v.lod,
        primaryRadius: 1,
        radiusLy: v.radiusLy,
        displayScale: "1 display metre = reference radius",
        optics: "Unlit, translucent samples; no solid surfaces",
        opticalFans: this.count,
        triangles: this.count * 4,
        bufferBytes: meshes.reduce(
          (sum, m) =>
            sum +
            m.positions.byteLength +
            m.indices.byteLength +
            (m.colors?.byteLength ?? 0) +
            (m.normals?.byteLength ?? 0),
          0,
        ),
      },
    };
  }
}
