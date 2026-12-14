import type { GalleryGeometryQuality, GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { parseLocalId } from "@scenurgy/contracts";
import { add, cross, mix, noise, radial, sat, tau, unit, up } from "./arbor";
import type { Curve } from "./arbor";
import type { Growth } from "./controls";

/** @param packed - Editor sRGB8. @returns Linear light for vertex modulation. */
export function linear(packed: number): Vec3 {
  const c = (shift: number) => {
    const x = ((packed >> shift) & 255) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return [c(16), c(8), c(0)];
}

/** @param path - Analytic curve. @param knots - Increasing material stations.
 * @returns Piecewise-linear centreline through the actual rings. Children
 * use this interpolant so they cannot float off a decimated parent. */
export function onWood(path: Curve, knots: readonly number[]): Curve {
  const points = knots.map(path);
  return (t) => {
    for (let i = 1; i < knots.length; i++) {
      const a = Number(knots[i - 1]),
        b = Number(knots[i]);
      if (t <= b)
        return mix(points[i - 1] ?? path(a), points[i] ?? path(b), sat((t - a) / (b - a)));
    }
    return path(Number(knots.at(-1)));
  };
}

/** One new owner per demand. Neither parts nor atlas cells require
 * separate draw calls, scene nodes, or repeated instance buffers. */
export class TreeMesh {
  private readonly xyz: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly uv: number[] = [];
  private readonly ix: number[] = [];
  private readonly surfaces: SurfaceRange[] = [];
  private readonly recess: number[] = [];

  /** @param plumes - Open, pigmented reduction for a non-atlas resident.
   * @param quality - Optional close-up wood budget. Keep the stock centreline,
   * canopy fans, axial sampling, seeded IDs and texture coordinates independent. */
  constructor(
    private readonly plumes = false,
    private readonly quality: GalleryGeometryQuality = "standard",
  ) {}

  /** Flush only the actual carved faces, not a decal or the whole trunk. */
  bindCavity() {
    if (this.recess.length) this.part("hollow", () => this.ix.push(...this.recess));
  }

  /** @param p - Metres. @param n - Unit normal. @param rgb - Linear pigment.
   * @param pigment - Intrinsic stain, grain or local mottling. @param tile - Atlas quadrant.
   * @param u - Horizontal. @param v - Vertical. @returns Vertex index.
   * Padding protects low mip levels near a quadrant boundary. */
  protected vertex(
    p: Vec3,
    n: Vec3,
    rgb: Vec3,
    pigment: number,
    tile: number,
    u: number,
    v: number,
  ) {
    const index = this.xyz.length / 3;
    this.xyz.push(Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2]));
    this.normals.push(n[0], n[1], n[2]);
    this.colors.push(sat(rgb[0] * pigment), sat(rgb[1] * pigment), sat(rgb[2] * pigment), 1);
    this.uv.push(
      ((tile % 2) + 0.015 + 0.97 * sat(u)) * 0.5,
      (Math.floor(tile / 2) + 0.015 + 0.97 * sat(v)) * 0.5,
    );
    return index;
  }

  /** @param a - First. @param b - Second. @param c - Last index.
   * Bent sections can reverse the local diagonal. Orient each quantized
   * face against its own authored normal, then verify via SDK readback. */
  protected face(a: number, b: number, c: number) {
    // One tree contributes hundreds of faces. Read each typed coordinate
    // once rather than allocating two closures per triangle. Keep addition
    // and cross-product order exact, including near-tangent archived faces.
    const i = 3 * a,
      j = 3 * b,
      k = 3 * c,
      p = this.xyz,
      n = this.normals;
    const x = Number(p[i]),
      y = Number(p[i + 1]),
      z = Number(p[i + 2]);
    const bx = Number(p[j]) - x,
      by = Number(p[j + 1]) - y,
      bz = Number(p[j + 2]) - z;
    const cx = Number(p[k]) - x,
      cy = Number(p[k + 1]) - y,
      cz = Number(p[k + 2]) - z;
    const value =
      (by * cz - cy * bz) * (Number(n[i]) + Number(n[j]) + Number(n[k])) +
      (bz * cx - cz * bx) * (Number(n[i + 1]) + Number(n[j + 1]) + Number(n[k + 1])) +
      (bx * cy - cx * by) * (Number(n[i + 2]) + Number(n[j + 2]) + Number(n[k + 2]));
    if (!Number.isFinite(value) || !value) throw Error("Degenerate tree face");
    this.ix.push(a, value > 0 ? b : c, value > 0 ? c : b);
  }

  /** @param key - Stable slot. @param emit - Contiguous surface writer. */
  part(key: string, emit: () => void) {
    const firstIndex = this.ix.length;
    emit();
    const indexCount = this.ix.length - firstIndex;
    if (indexCount <= 0) throw Error("Missing surface for " + key);
    this.surfaces.push({ slot: parseLocalId(key, "/growth"), firstIndex, indexCount });
  }

  /** @param path - Growing axis. @param knots - Ring parameters.
   * @param width - Radius function. @param rays - Circumference segments;
   * two rays give a ribbon. @param rgb - Linear pigment. @param stem -
   * Optional fluting and cavity. @param capped - Close a snapped branch.
   * Project the previous right vector onto each new normal plane. This
   * parallel transport avoids helical seams at nearly vertical tips. */
  tube(
    path: Curve,
    knots: readonly number[],
    width: (t: number) => number,
    rays: number,
    rgb: Vec3,
    stem?: Growth,
    capped = false,
  ) {
    // Only circumferential geometry changes. The same material stations
    // carry every graft, spray and fracture owner. Preserve intentional
    // two-sided ribbons; turning them into solid tubes changes their role.
    const fine = this.quality === "high" || this.quality === "ultra";
    if (this.quality !== "standard" && rays > 2) {
      // A multiple of four keeps an exact sample at the hollow (+Z).
      // 36 and 60 sectors resolve the 9th flute harmonic with at least
      // four angular samples per lobe, instead of just over two.
      if (stem) rays = this.quality === "eco" ? 16 : this.quality === "high" ? 36 : 60;
      else
        rays = Math.max(
          3,
          Math.round(rays * (this.quality === "eco" ? 2 / 3 : this.quality === "high" ? 1.5 : 2)),
        );
    }
    const points = knots.map(path);
    const sections = rays === 2 ? 1 : rays;
    let right: Vec3 = [1, 0, 0];
    for (const [k, t] of knots.entries()) {
      const point = points[k] ?? path(t);
      const tangent = stem ? up : unit(add(points[k + 1] ?? point, points[k - 1] ?? point, -1));
      if (
        k === 0 ||
        Math.abs(tangent[0] * right[0] + tangent[1] * right[1] + tangent[2] * right[2]) > 0.98
      ) {
        right = Math.abs(tangent[1]) > 0.91 ? [1, 0, 0] : unit(cross(up, tangent));
      }
      const across = unit(cross(tangent, right));
      right = unit(cross(across, tangent));
      const current = this.xyz.length / 3;
      const v = k / (knots.length - 1);
      for (let j = 0; j <= sections; j++) {
        const u = j / sections,
          theta = u * tau;
        const outward = add(
          [right[0] * Math.cos(theta), right[1] * Math.cos(theta), right[2] * Math.cos(theta)],
          across,
          Math.sin(theta),
        );
        let barkNormal = outward;
        let r = width(t),
          tone = 1;
        if (stem) {
          const s =
            stem.fluting *
            (0.11 * Math.cos(theta * 5 + t * 2.7) + 0.058 * Math.cos(theta * 9 - t * 5));
          // Fluting and hollows change the wood profile, not its pigment.
          r *= 1 + s;
          if (fine && stem.fluting > 0) {
            // The radial normal of a cylinder erases the grooves, even
            // when its silhouette is sampled densely. For P = r(θ)e(θ)
            // the transverse normal is e − (r′/r)e′. Use the derivative
            // of the underlying continuous bark profile on both UV lips;
            // never smooth across the separately bound heartwood cut.
            const slope =
              (stem.fluting *
                (-0.55 * Math.sin(theta * 5 + t * 2.7) - 0.522 * Math.sin(theta * 9 - t * 5))) /
              (1 + s);
            const tangent = add(
              [
                -right[0] * Math.sin(theta),
                -right[1] * Math.sin(theta),
                -right[2] * Math.sin(theta),
              ],
              across,
              Math.cos(theta),
            );
            barkNormal = unit(add(outward, tangent, -slope));
          }
          if (this.plumes) {
            // Darken the damp collar. Keeping this grain address on the
            // angular generator (not the vertex index) rejoins the UV seam
            // and avoids four horizon rings looking like horizontal stripes.
            const stripe = Math.round(9 * Math.atan2(outward[0], outward[2]));
            tone *= (0.53 + 0.6 * sat(t * 6)) * (0.7 + 0.71 * noise(stem.seed, stripe, 3409));
          }
          if (stem.hollow > 0) {
            // The +Z opening avoids the seam. A gently raised callus surrounds
            // a deep bowl; even the widest opening retains a wall at the back.
            const x = (u - 0.75) / (0.04 + 0.106 * stem.hollow);
            const y = (t / stem.crownBase - stem.hollowHeight) / (0.07 + 0.21 * stem.hollow);
            const q = x * x + y * y,
              recess = stem.hollow * sat(1.6 * (1 - q));
            r *= 1 - 0.93 * recess + 0.1 * stem.hollow * Math.exp(-14 * (q - 1) ** 2);
          }
        }
        const offset = rays === 2 ? right : outward;
        const id = this.vertex(
          add(point, offset, rays === 2 ? r * (2 * u - 1) : r),
          rays === 2 ? across : barkNormal,
          rgb,
          tone,
          0,
          u,
          v,
        );
        if (j && k) {
          const prev = id - sections - 1;
          this.face(prev - 1, prev, id);
          this.face(prev - 1, id, id - 1);
          if (stem?.hollow) {
            const dh = Math.min(
              Math.abs(t / stem.crownBase - stem.hollowHeight),
              Math.abs(Number(knots[k - 1]) / stem.crownBase - stem.hollowHeight),
            );
            const du = Math.min(Math.abs(u - 0.75), Math.abs((j - 1) / sections - 0.75));
            if (
              (du / (0.04 + 0.106 * stem.hollow)) ** 2 + (dh / (0.07 + 0.21 * stem.hollow)) ** 2 <
              0.93
            )
              this.recess.push(...this.ix.splice(-6));
          }
        }
      }
      if ((stem || capped) && rays > 2 && (k === 0 || k === knots.length - 1)) {
        const normal: Vec3 = k === 0 ? [-tangent[0], -tangent[1], -tangent[2]] : tangent;
        const centre = this.vertex(point, normal, rgb, capped ? 1.8 : 0.86, 0, 0.5, 0.5);
        for (let j = 0; j < sections; j++) this.face(centre, current + j, current + j + 1);
      }
    }
  }

  /** @param a - Petiole. @param b - Tip. @param side - Half-width perpendicular
   * to the spray. @param rgb - Linear tint. @param tile - Atlas quadrant.
   * An atlas card carries the same base pigment on both ends. */
  card(a: Vec3, b: Vec3, side: Vec3, rgb: Vec3, tile: number) {
    let normal = unit(cross(side, add(b, a, -1)));
    if (normal[1] < 0) normal = [-normal[0], -normal[1], -normal[2]];
    const start = this.vertex(add(a, side, -1), normal, rgb, 1, tile, 0, 0);
    this.vertex(add(a, side), normal, rgb, 1, tile, 1, 0);
    this.vertex(add(b, side), normal, rgb, 1, tile, 1, 1);
    this.vertex(add(b, side, -1), normal, rgb, 1, tile, 0, 1);
    this.face(start, start + 1, start + 2);
    this.face(start, start + 2, start + 3);
  }

  /** @param a - Shoot root. @param b - Terminal bud. @param spread -
   * Half width of foliage in metres. @param rise - Depth perpendicular to
   * the branch. @param rgb - Original linear leaf pigmentation. A signed
   * terrain stream has no tree alpha atlas, so a textured card there would
   * become an opaque rectangle. Give its occupied envelope actual volume:
   * two pyramids share one triangular belt normal to the shoot axis.
   * The apex faces use the same winding correction as curved bark. */
  fold(a: Vec3, b: Vec3, spread: number, rise: number, rgb: Vec3) {
    const d = unit(add(b, a, -1));
    // A vertical shoot has no unique horizontal perpendicular. Pick a
    // stable transverse frame there instead of dividing by a tiny length.
    const side = unit(cross(Math.abs(d[1]) > 0.999 ? [1, 0, 0] : up, d));
    const normal = unit(cross(d, side));
    const centre = mix(a, b, 0.56);
    const v = (point: Vec3) =>
      this.vertex(point, unit(add(point, centre, -1)), rgb, 1, 1, 0.5, 0.5);
    // Put the lower edge half a radius below the axis: 1 - 2 * .5 = 0,
    // so the centroid sits exactly on the curve, even for leaning boughs.
    const lower = add(centre, normal, -0.5 * rise);
    const root = v(a),
      tip = v(b);
    const start = v(add(centre, normal, rise));
    v(add(lower, side, spread));
    v(add(lower, side, -spread));
    for (let k = 0; k < 3; ++k) {
      const i = start + k,
        j = start + ((k + 1) % 3);
      this.face(root, i, j);
      this.face(tip, j, i);
    }
  }

  /** @param centre - Midpoint on the emitted woody axis in local metres.
   * @param radius - Plan width of this broad spray. @param height - Vertical
   * reach above it. @param needle - Pendant skirt weight, from 0 to 1.
   * @param rgb - Original spray pigment. @param seed - Specimen key.
   * @param address - Stable (shoot, bud) address.
   * Two angularly staggered belts make a cloud around the tip. The five
   * lower lobes carry the skirt; the five upper ones catch skylight. All
   * slopes are encoded by real vertices; there is no atlas in the receiver.
   * Alternate which silhouette recedes, keeping each coarse bud convex in
   * the radial direction so it never turns into a camera-facing sail. */
  cluster(
    centre: Vec3,
    radius: number,
    height: number,
    needle: number,
    rgb: Vec3,
    seed: number,
    address: number,
  ) {
    const draw = (lane: number) => noise(seed, address, lane + 4096);
    const angle = tau * draw(0);
    const plumes = this.plumes;
    const apex = this.vertex(add(centre, up, height), up, rgb, 1, 1, 0.5, 1);
    const foot = this.vertex(
      plumes ? centre : add(centre, up, -height * (0.92 - 0.25 * needle)),
      [0, -1, 0],
      rgb,
      1,
      1,
      0.5,
      0,
    );
    const n = 5;
    // Hold the five skirt tips only on the open reduction. Keep all ten
    // original XZ anchors, the same apex and no point above that apex:
    // the measured canopy fit cannot rescale an existing stem or limb.
    const skirt: Vec3[] | undefined = plumes ? [] : undefined;
    for (let k = 0; k < 2; ++k)
      for (let j = 0; j < n; ++j) {
        const lane = k * n + j;
        const a = angle + (tau / n) * (j + 0.46 * k + 0.21 * (draw(1 + lane) - 0.5));
        const ray = radial(a);
        const scale = k ? 0.84 - 0.53 * needle : 0.97 + 0.11 * needle;
        const factor = scale * (0.76 + 0.45 * draw(12 + lane));
        const heightDraw = draw(24 + lane) - 0.5;
        const elevation = plumes
          ? (k ? 0.52 : -0.3) + 0.75 * heightDraw
          : (k ? 0.61 - 0.11 * needle : -0.31 - 0.13 * needle) + 0.36 * heightDraw;
        // Juvenile and mature foliage already carry their own pigments.
        // Keep seeded mottling independent of the upper/lower ring.
        const mottling = 1 + (plumes ? 0.81 : 0.51) * (draw(35 + lane) - 0.5);
        const point = add(add(centre, ray, radius * factor), up, height * elevation);
        if (!k) skirt?.push(point);
        const altitude = k ? 0.7 + 0.56 * needle : -0.34 + 0.27 * needle;
        this.vertex(point, unit(add(ray, up, altitude)), rgb, mottling, 1, j / n, k);
      }
    if (skirt) {
      // A convex mix of two neighbouring tips and the branch node keeps
      // each spur inside the measured radius. Needle weight lowers these
      // lateral tips without moving its parent or the bore of the trunk.
      const spurs = apex + 2 + n * 2;
      for (let j = 0; j < n; ++j) {
        const lower = skirt[j],
          next = skirt[(j + 1) % n];
        if (!lower || !next) throw Error("Unmeasured shoot");
        const fan = mix(lower, next, 0.31 + 0.35 * draw(51 + j));
        const side = mix(centre, fan, 0.76 + 0.24 * draw(61 + j));
        const crest: Vec3 = [
          side[0],
          centre[1] + height * (0.37 - 0.28 * needle + 0.73 * (draw(71 + j) - 0.5)),
          side[2],
        ];
        const normal = unit(add(unit(add(crest, centre, -1)), up, 0.62));
        this.vertex(crest, normal, rgb, 0.7 + draw(102 + j) * 0.86, 1, j / n, 0.5);
      }
      // Each low and high folded pair shares the actual woody centre.
      // Leave out the web between alternating rays: a hole under a tip
      // must reveal whatever geometry is physically behind this branch.
      for (let j = 0; j < n; ++j) {
        const a = apex + 2 + j,
          prev = spurs + ((j + n - 1) % n);
        this.face(foot, a, prev);
        this.face(a + n, a, prev);
        this.face(apex, a + n, spurs + j);
        this.face(foot, a + n, spurs + j);
      }
      return;
    }
    // Each skew quad shares its diagonal. Wind against actual normals,
    // not a guessed outside plane on the steeper conifer tier.
    for (let j = 0; j < n; ++j) {
      const a = apex + 2 + j,
        b = apex + 2 + ((j + 1) % n);
      this.face(apex, b + n, a + n);
      this.face(foot, a, b);
      this.face(a, a + n, b);
      this.face(b, a + n, b + n);
    }
  }

  /** @returns Tight transferable arrays with one semantic range per occurrence. */
  finish(): GeometryBatch {
    const ix = this.xyz.length / 3 <= 65535 ? Uint16Array.from(this.ix) : Uint32Array.from(this.ix);
    return {
      id: parseLocalId("tree", "/growth"),
      positions: Float32Array.from(this.xyz),
      normals: Float32Array.from(this.normals),
      colors: Float32Array.from(this.colors),
      indices: ix,
      surfaces: this.surfaces,
      mapping: { kind: "uv0", uv: Float32Array.from(this.uv) },
    };
  }
}
