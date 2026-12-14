import type { FractureComponent, FractureCoreKind, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { FractureHit, FractureShard } from "./types";
import { at, cross, dot, jitter, offset, sub, unit } from "./geometry";
import { craze } from "./glass";
import { freshEdge, type recessPerimeter, type Cut, type Stamp } from "./section";
import type { SectionStock } from "./projection";

const neutral: Vec3 = [0.29, 0.29, 0.29];
const corePigments: Readonly<Record<FractureCoreKind, Vec3>> = {
  metal: neutral,
  machinery: [0.28, 0.285, 0.3],
  bundles: [0.29, 0.29, 0.31],
  honeycomb: [0.33, 0.33, 0.32],
  wood: [0.51, 0.31, 0.17],
  masonry: [0.47, 0.43, 0.39],
  glass: [0.67, 0.78, 0.8],
  polymer: [0.26, 0.26, 0.25],
};
const origin: Vec3 = [0, 0, 0];
const linear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/** @param component - Author's sRGB pigment. @returns Linear, unlit albedo. */
export function pigment(component: FractureComponent): Vec3 {
  // Unspecified stock is neutral. Only a provider can tint its exposed
  // material; the shared fallback must not shift the colour of a seam.
  const [r, g, b] =
    component.coreColor ?? (component.coreKind ? corePigments[component.coreKind] : neutral);
  return [linear(r), linear(g), linear(b)];
}

/** @param point - A new, exposed boundary point, not an interior tile edge.
 * @param stamp - Shared cross-face frame. The third plane is the first
 * tangent plane, with a deterministic direction per edit.
 * @returns Intermediate shoulder of a chipped lip. Its inset and depth
 * vary smoothly by position, never by face index. The original mouth and
 * the parallel, closed back still have exactly the same outlines. */
function shoulder(point: Vec3, stamp: Stamp): Vec3 {
  const delta = sub(point, stamp.point);
  const tangent = offset(delta, stamp.normal, -dot(delta, stamp.normal));
  const extent = dot(tangent, at(stamp.planes, 2).axis) / stamp.radius;
  const inset = (stamp.depth / stamp.radius) * (0.24 + 0.08 * extent);
  return offset(
    offset(point, tangent, -inset),
    stamp.normal,
    -stamp.depth * (0.32 - 0.09 * extent),
  );
}

/** @param stock - New walls only, never the original outer pigment.
 * @param cut - Clipped polygon on a real face. @param component - Owner profile.
 * @param lipOnly - Unsupported open stock can have a rim, never an end plate.
 * @param perimeter - Closed border of a protected patch, including original panel returns.
 * @returns Nothing. Backfill a shallow dent but leave a true aperture
 * at higher settings. A subsequent contact can remove either. */
export function expose(
  stock: SectionStock,
  cut: Cut,
  component: FractureComponent,
  lipOnly = false,
  perimeter?: ReturnType<typeof recessPerimeter>,
) {
  const { stamp: s, inside } = cut;
  const color = pigment(component);
  // A fallback rim belongs to an unsupported film. Do not invent more
  // stock than its gauge. Independent, non-solid fittings still use
  // their original section and retain their authored local response.
  const recess = component.recessDepth !== undefined;
  // A pane has a thin rough edge, not an opaque metal bevel whose width
  // grows with the contact radius. Even a small chip must not seal the
  // transmitted opening with a fake backing polygon.
  const pane = component.coreKind === "glass";
  const thin = lipOnly || pane;
  const depth = thin ? Math.min(s.depth, component.thickness) : s.depth;
  const slope = thin ? Math.min(0.18, (depth / s.radius) * 0.35) : 0.18;
  const inner = inside.map(({ p }) => {
    if (recess) return offset(p, s.normal, -depth);
    // Shared displacement welds adjacent sections without an edge search.
    const delta = sub(p, s.point);
    return offset(offset(p, delta, -slope), s.normal, -depth + slope * dot(delta, s.normal));
  });
  for (let i = 0; i < inside.length; i++) {
    const j = (i + 1) % inside.length,
      a = at(inside, i),
      next = at(inside, j);
    const x = at(inner, i),
      y = at(inner, j);
    if (perimeter?.has(a) ?? freshEdge(a, next, s)) {
      if (pane) craze(stock, cut, component.part, color, depth, a.p, next.p);
      // Only the perimeter needs a second pair of triangles. Leave large
      // backing polygons and the ordinary through-cut path untouched.
      let left = a.p,
        right = next.p;
      if (recess && !lipOnly) {
        // Chipped shoulders lean inward toward the contact. A panel
        // bordering a doorway can instead have the contact outside its
        // footprint. Keep those endpoint returns exactly normal to stock.
        left = perimeter?.natural(a, s) ? offset(left, s.normal, -0.32 * depth) : shoulder(left, s);
        right = perimeter?.natural(next, s)
          ? offset(right, s.normal, -0.32 * depth)
          : shoulder(right, s);
        stock.add(component.part, color, a.p, next.p, right, component.coreKind);
        stock.add(component.part, color, a.p, right, left, component.coreKind);
      }
      stock.add(component.part, color, left, right, y, component.coreKind);
      stock.add(component.part, color, left, y, x, component.coreKind);
    }
    if (!thin && (s.dent || recess) && i > 1)
      stock.add(component.part, color, at(inner, 0), at(inner, i - 1), x, component.coreKind);
  }
}
interface Candidate {
  readonly score: number;
  readonly center: Vec3;
  readonly mesh: GalleryMesh;
}
/** Keep only twenty samples. No persistent physics body per triangle. */
export class Ejecta {
  private readonly candidates: Candidate[] = [];
  private readonly random: () => number;
  /** @param serial - Instance event ordinal. @param hit - Current contact.
   * @param radius - Common display length. @param force - Normalized amount. */
  constructor(
    serial: number,
    private readonly hit: FractureHit,
    private readonly radius: number,
    private readonly force: number,
  ) {
    this.random = jitter(392389 + serial);
  }
  /** @param mesh - Source finish. @param cut - Removed polygon.
   * @returns Nothing. Even a giant isolated triangle yields many fragments. */
  sample(mesh: GalleryMesh, cut: Cut, component?: FractureComponent) {
    const { inside, stamp } = cut;
    const centroid = inside.reduce<Vec3>((p, v) => offset(p, v.p, 1 / inside.length), origin);
    for (let j = 0; j < inside.length; j++) {
      const a = at(inside, j).p,
        b = at(inside, (j + 1) % inside.length).p;
      const n = cross(sub(a, centroid), sub(b, centroid));
      const score = dot(n, n) * (0.25 + this.random());
      if (
        score < 1e-22 ||
        (this.candidates.length === 20 && score <= at(this.candidates, 19).score)
      )
        continue;
      const center = offset(centroid, sub(offset(a, sub(b, a), 0.5), centroid), 0.66);
      const size = 0.48 + this.random() * 0.52;
      const maxDepth = component?.coreKind === "glass" ? component.thickness : stamp.depth;
      const height = Math.min(maxDepth, Math.sqrt(Math.hypot(...n)) * 0.34);
      const normal = unit(n);
      const positions: number[] = [];
      const front = [centroid, a, b].map((p) => offset(origin, sub(p, center), size));
      for (const face of [front, front.map((p) => offset(p, normal, -height))])
        for (const point of face) positions.push(...point);
      this.candidates.push({
        score,
        center,
        mesh: {
          part: mesh.part,
          material: mesh.material,
          // Chips have no atlas bind. For tinted stock prefer its declared
          // inner pigment to the parent's often-white atlas multiplier.
          color:
            (mesh.colors || mesh.surfaceMap) && component?.coreColor
              ? component.coreColor
              : mesh.color,
          roughness: mesh.roughness ?? 0.8,
          metallic: mesh.metallic ?? 0,
          ...(component?.coreKind === "glass" && mesh.opacity !== undefined
            ? { opacity: mesh.opacity }
            : {}),
          positions: new Float32Array(positions),
          indices: new Uint16Array([
            0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0,
          ]),
        },
      });
      this.candidates.sort((a, b) => b.score - a.score);
      if (this.candidates.length > 20) this.candidates.pop();
    }
  }
  /** @returns Local transforms. Motion gravity belongs to the viewer. */
  emit(): FractureShard[] {
    const range = () => this.random() * 2 - 1;
    return this.candidates.map(({ mesh, center }) => {
      const direction = offset(
        sub(center, this.hit.point),
        this.hit.normal,
        this.radius * (0.23 + this.random()),
      );
      const v = offset(direction, [range(), range(), range()], this.radius * 0.36);
      const multiplier = (0.42 + this.random() * 1.9) * (this.force + 0.35);
      const speed = (this.radius * multiplier) / Math.max(Math.hypot(...v), 1e-8);
      return {
        mesh,
        position: center,
        velocity: offset(origin, v, speed),
        spin: [range() * 4, range() * 4, range() * 4],
        lifetime: 2.4 + this.random() * 3.1,
      };
    });
  }
}
