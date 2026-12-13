import type { AssetPart, GalleryMesh, LocalPose, SurfaceSlot } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { local, paints, sym, type Paint, type Role } from "./identity";
import type { HangarDeckControls, HangarDeckLod } from "./layout";

/** A floor sample in metres; the invariant Y=0 is inserted only on write. */
export type Site = readonly [x: number, z: number];
/** Axis-aligned cut limits in metres, with both upper limits exclusive for ownership. */
export interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}
/** All stock shares a local origin with the shell. No implicit axis swaps. */
export const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const up: Vec3 = [0, 1, 0];
const point = (a: Site): Vec3 => [a[0], 0, a[1]];
/** Cumulative room-local abrasion. The inspector shares the same pixel
 * array across all finishes. A new job always owns fresh transfer buffers;
 * no global texture pool can hold on to detached data. */
function steelGrain(c: HangarDeckControls, lod: HangarDeckLod) {
  if (!c.scuff || lod === 2) return;
  // 512² RGBA8 pixels cost 1 MiB. The middle tier spends one sixteenth
  // of that. The initial offset separates this small 32-bit LCG sequence
  // from the deterministic plate-tag phases driven by the same seed.
  const n = lod === 0 ? 512 : 128,
    pixels = new Uint8Array(n * n * 4);
  let state = c.panelSeed + 979;
  const sample = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  // Layer low-frequency mottling and fine grain. The two square lattices
  // sample neighbouring control points with continuous linear interpolation.
  const lattice = (pitch: number) => {
    const side = n / pitch,
      grid = Float32Array.from({ length: side * side }, sample);
    return (x: number, z: number) => {
      const u = x / pitch,
        v = z / pitch,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j;
      // Close the lattice in both directions before interpolation. Wrapping
      // an independently seeded last row would produce a visible square seam.
      const row = (r: number) =>
        (grid[r * side + i] ?? 0) * (1 - a) + (grid[r * side + ((i + 1) % side)] ?? 0) * a;
      return row(j) * (1 - b) + row((j + 1) % side) * b;
    };
  };
  // 32 broad clouds across each repeat plus four times as many fine stains.
  // The three weights 24,41,19 allocate 84/255 maximum attenuation, so
  // even full scuff leaves the colour bands clearly distinguishable.
  const coarse = lattice(n / 32),
    fine = lattice(n / 128);
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const i = (z * n + x) * 4,
        dust = sample() * 24 + coarse(x, z) * 41 + fine(x, z) * 19;
      const value = 255 - Math.round(c.scuff * dust);
      pixels[i] = value;
      pixels[i + 1] = value;
      pixels[i + 2] = value;
      pixels[i + 3] = 255;
    }
  return { width: n, height: n, rgba: pixels, grain: 0.45, repeatV: true as const };
}
/** Shared plane author. One bounded draw per finish, while each physical
 * occurrence retains its own part-local semantic ID and material range. */
export class ApronStock extends Facets<HangarDeckControls, Paint> {
  readonly parts: AssetPart[] = [{ id: local("apron"), type: sym("part.deck"), pose: origin }];
  readonly slots: SurfaceSlot[] = [];
  private readonly known = new Set<string>();
  private readonly surfaceOwner = new Map<string, string>();
  private counting = true;
  constructor(
    readonly c: HangarDeckControls,
    readonly lod: HangarDeckLod,
  ) {
    super("apron", c, lod, 1);
  }
  /** Resolve one planar primitive before entering the generic two-pass
   * batching writer. Inlays replace their substrate; no decal overlaps. */
  plane(id: string, role: Role, color: Paint, a: Site, b: Site, d: Site, e?: Site) {
    if (this.counting) {
      if (!this.known.has(id)) {
        this.known.add(id);
        this.parts.push({
          id: local(id),
          parent: local("apron"),
          type: sym("part." + role),
          pose: { ...origin, position: [(a[0] + d[0]) * 0.5, 0, (a[1] + d[1]) * 0.5] },
        });
      }
      const key = id + "." + color;
      if (!this.surfaceOwner.has(key)) {
        this.surfaceOwner.set(key, id);
        this.slots.push({
          id: local(key),
          part: local(id),
          appearance: sym("coat." + color),
          substance: sym("substance." + paints[color]),
          optical: { kind: "opaque" },
        });
      }
    }
    this.owner = id;
    this.face(color, up, point(a), point(b), point(d), e ? point(e) : undefined);
  }
  /** @param id - Readable part key shared across regenerated layouts.
   * @param role - Physical role, independent of paint and joint.
   * @param color - Palette channel used to batch this panel.
   * @param x0 - Left cut. @param x1 - Right cut. @param z0 - Lower station.
   * @param z1 - Upper station. All four are room-local metres. */
  tile(id: string, role: Role, color: Paint, x0: number, x1: number, z0: number, z1: number) {
    if (!(x1 > x0 && z1 > z0)) throw RangeError("Degenerate deck panel " + id);
    this.plane(id, role, color, [x0, z0], [x0, z1], [x1, z1], [x1, z0]);
  }
  /** A shared XZ chart in metres aligns the grain across seams. The map
   * modifies reflectance only; the eight physical finish slots remain distinct. */
  bake(rect: Rect, draw: () => void): GalleryMesh[] {
    const c = this.c;
    const palette: Record<Paint, number> = {
      slate: c.slateColor,
      light: c.slateColor,
      amber: c.amberColor,
      ivory: c.whiteColor,
      grout: c.lineColor,
      ink: 0x30383b,
      sand: c.coreColor,
      ring: c.rimColor,
    };
    const pixels = steelGrain(c, this.lod);
    return super
      .build(() => {
        draw();
        this.counting = false;
      })
      .map((b) => {
        const paint = b.id.slice(6) as Paint,
          base = palette[paint];
        const whiten = (n: number) =>
          Math.min(
            1,
            (((base >>> n) & 255) / 255) *
              (paint === "light" ? 1.111 : 1) *
              (pixels ? 1 + c.scuff * 0.114 : 1),
          );
        const coat = paints[paint],
          metal = coat === "alloy";
        const surfaces = b.surfaces.map((s) => {
          const part = this.surfaceOwner.get(s.slot);
          if (!part) throw RangeError("Unowned plate");
          return { ...s, part };
        });
        const uv = new Float32Array(pixels ? (b.positions.length / 3) * 2 : 0);
        if (pixels)
          for (let j = 0; j < uv.length; j += 2) {
            const i = (j / 2) * 3;
            // A fixed 6.4 m chart instead of stretching the 512 px stock
            // over the full flight deck. No extra draw or atlas allocation.
            uv[j] = ((b.positions[i] ?? 0) - rect.x0) / 6.4;
            uv[j + 1] = ((b.positions[i + 2] ?? 0) - rect.z0) / 6.4;
          }
        return {
          part: "apron",
          material: sym("coat." + paint),
          color: [whiten(16), whiten(8), whiten(0)],
          surfaces,
          positions: b.positions,
          normals: b.normals,
          indices: b.indices,
          metallic: metal ? 0.37 : coat === "polymer" ? 0.14 : 0.056,
          roughness: (metal ? 0.82 : 0.75) - 0.56 * c.finishGloss,
          clearFinish: c.finishGloss * (metal ? 0.42 : 0.22),
          weathering: c.scuff * 0.48,
          ...(pixels ? { surfaceMap: { ...pixels, uv } } : {}),
        };
      });
  }
}
