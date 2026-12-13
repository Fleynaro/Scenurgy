import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { buildBridgeFitting } from "../../../../props/invisible-hand/command-bridge-fittings";
import type { BridgePlan } from "../plan";
import type { BridgeFittingSite } from "./layout";

type Fitting = ReturnType<typeof buildBridgeFitting>;

/** An actual illuminated aperture in a rail's local metre frame. Every
 * occurrence inherits the builder's dimensions, hue and enabled state. */
interface Strip {
  /** Midpoint of the lens projected onto its apron. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Half-length measured along the rail, and vertical half-height. */
  readonly w: number;
  readonly h: number;
}

/** @param lens - Material batch of the standalone console.
 * @returns Bounds of indexed lower diffusers, excluding crown keys. Derive
 * them from part ownership, not the order of the batches or the default
 * number and spacing of bays. A deactivated assembly casts no tint. */
function strips(lens: GalleryMesh): Strip[] {
  const out: Strip[] = [];
  for (const s of lens.surfaces ?? []) {
    if (!s.part.endsWith(".bright")) continue;
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity,
      face = Infinity;
    for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
      const j = 3 * (lens.indices[i] ?? NaN);
      const x = lens.positions[j] ?? NaN,
        y = lens.positions[j + 1] ?? NaN,
        z = lens.positions[j + 2] ?? NaN;
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
      face = Math.min(face, z);
    }
    out.push({
      x: (left + right) / 2,
      y: (bottom + top) / 2,
      z: face,
      w: (right - left) / 2,
      h: (top - bottom) / 2,
    });
  }
  return out;
}

/** A bounded sRGB pigment approximation for soft light spill. This is a
 * static material treatment, not a local Babylon light, bloom effect or
 * optical source. The colour map leaves silhouettes, depth and picking
 * untouched; LevelAssembly charges each shared atlas only once. */
class Spill {
  private readonly field: Float32Array;
  private readonly pixels: Uint8Array;
  /** @param n - Power-of-two texture edge. @param width - Local X span.
   * @param length - Y or Z span. @param start - Lowest Y or Z in metres. */
  constructor(
    private readonly n: number,
    private readonly width: number,
    private readonly length: number,
    private readonly start: number,
  ) {
    this.field = new Float32Array(n * n);
    this.pixels = new Uint8Array(4 * n * n);
  }
  /** Stamp a finite strip with rounded corners and smooth radial falloff.
   * @param u,v - Centre in the projection plane, metres. @param yaw -
   * Clockwise X rotation towards −Z. @param radius - Diffusion distance.
   * @param keep - Restrict a floor deposit to the source's own deck level.
   * Only visit the strip's neighbourhood, not every texel per luminaire. */
  stamp(
    s: Strip,
    u: number,
    v: number,
    yaw: number,
    radius: number,
    keep?: (v: number) => boolean,
  ) {
    const { n, width, length, start } = this;
    const c = Math.cos(yaw),
      d = Math.sin(yaw),
      reach = s.w + radius * 2.6;
    const i0 = Math.max(0, Math.floor(n * (0.5 + (u - reach) / width)));
    const i1 = Math.min(n, Math.ceil(n * (0.5 + (u + reach) / width)));
    const j0 = Math.max(0, Math.floor((n * (v - start - reach)) / length));
    const j1 = Math.min(n, Math.ceil((n * (v - start + reach)) / length));
    for (let j = j0; j < j1; j++) {
      const row = start + ((j + 0.5) * length) / n;
      if (keep && !keep(row)) continue;
      const y = row - v;
      for (let i = i0; i < i1; i++) {
        const x = ((i + 0.5) / n - 0.5) * width - u;
        // The lamp is flat along its length, with a Gaussian skirt off
        // each end. At a mitre take the stronger lobe, never double light.
        const a = Math.max(0, Math.abs(c * x - d * y) - s.w * 0.9);
        const b = Math.max(0, Math.abs(d * x + c * y) - s.h * 0.55);
        const gain = Math.exp(-(a * a + b * b) / (radius * radius));
        const k = j * n + i;
        this.field[k] = Math.max(this.field[k] ?? 0, gain);
      }
    }
  }
  /** @param color - Actual sRGB LED colour. @param power - Scalar emission.
   * @param grain - Surface wear; apply a deterministic brushed dither.
   * Reserve half the base-colour range for highlights. A dim unlit patch
   * remains neutral while the LED hue dominates near a diffuser. */
  develop(color: Vec3, power: number, grain: number) {
    for (let i = 0; i < this.field.length; i++) {
      const shine = (this.field[i] ?? 0) * Math.min(1, power);
      const fleck = ((Math.imul(i ^ 0x45871, 0x9e3779b1) >>> 24) / 255 - 0.5) * grain;
      for (const axis of [0, 1, 2] as const)
        this.pixels[4 * i + axis] = Math.round(
          Math.max(0, Math.min(255, 111 + fleck * 18 + shine * (186 * color[axis] - 36))),
        );
      this.pixels[4 * i + 3] = 255;
    }
  }
  /** @param mesh - Opaque metal. @param deck - XZ rather than XY mapping.
   * @returns Original triangles with a projected colour map and the same
   * PBR substrate. Compensate the shell's uniform fill in linear space. */
  coat(mesh: GalleryMesh, deck: boolean): GalleryMesh {
    const uv = new Float32Array((mesh.positions.length / 3) * 2);
    for (let i = 0; i < uv.length; i += 2) {
      const j = (i / 2) * 3;
      const x = mesh.positions[j] ?? NaN;
      const y = mesh.positions[j + (deck ? 2 : 1)] ?? NaN;
      uv[i] = 0.5 + x / this.width;
      uv[i + 1] = (y - this.start) / this.length;
    }
    // The operator-side doors share the skin batch, not its illumination.
    // Keep their UVs on a neutral texel, otherwise a front LED visibly
    // shines through an opaque cabinet when seen from the upper platform.
    if (!deck)
      for (const part of mesh.surfaces ?? []) {
        if (/\.(?:skirt|port|starboard|shoe)$/u.test(part.part)) continue;
        for (let i = part.firstIndex; i < part.firstIndex + part.indexCount; i++) {
          const k = 2 * (mesh.indices[i] ?? NaN);
          uv[k] = uv[k + 1] = 0.99;
        }
      }
    const lift = Math.min(2.05, 1 / Math.max(0.01, ...mesh.color));
    const [r, g, b] = mesh.color;
    return {
      ...mesh,
      color: [r * lift, g * lift, b * lift],
      emission: (mesh.emission ?? 0) / lift ** 2.2,
      surfaceMap: { width: this.n, height: this.n, uv, rgba: this.pixels },
    };
  }
}

/** @param p - Real pressure shell with the resolved riser. @returns A
 * preparer for each unique rail and one shared deck coating for this room.
 * A far bridge keeps readable luminous strokes but allocates no spill maps. */
export function bridgeSpill(p: BridgePlan) {
  const n = p.c.lod === 0 ? 128 : 64;
  let floor: Spill | undefined;
  let source: GalleryMesh | undefined;
  return {
    /** @param rail - Repeated local prop. @param sites - Every instance of
     * the same chord. Rotate by the real port fit, not the parent desk yaw. */
    rail(rail: Fitting, sites: readonly BridgeFittingSite[]): Fitting {
      if (p.c.lod === 2 || !sites.length) return rail;
      const lamp = rail.meshes.find((m) => m.material.endsWith(".signal"));
      if (!lamp?.emission) return rail;
      const lamps = strips(lamp);
      if (!lamps.length) return rail;
      source = lamp;
      floor ??= new Spill(n * 2, p.c.width, p.c.depth, p.aft);
      const { min, max } = rail.bounds;
      const face = new Spill(n, 2 * Math.max(-min[0], max[0]) + 0.3, max[1] + 0.3, -0.15);
      for (const s of lamps) {
        const radius = Math.max(0.06, s.h * 2.2);
        face.stamp(s, s.x, s.y, 0, radius);
        for (const at of sites) {
          const [x, y, z] = at.position,
            c = Math.cos(at.yaw),
            d = Math.sin(at.yaw);
          // Push the footprint out from the recessed lens toward the shoe.
          // The metal bends toward local −Z as it approaches ground.
          const front = s.z - 0.56 * s.y;
          floor.stamp(
            s,
            x + c * s.x + d * front,
            z - d * s.x + c * front,
            at.yaw,
            Math.max(0.2, s.y * 1.32),
            (v) => !p.c.rise || (y === 0 ? v <= p.rampTop : v > p.rampTop),
          );
        }
      }
      face.develop(lamp.color, lamp.emission, p.c.wear);
      return {
        ...rail,
        meshes: rail.meshes.map((m) =>
          m.material.endsWith(".skin") || m.material.endsWith(".frame") ? face.coat(m, false) : m,
        ),
      };
    },
    /** @param shell - The original complete shell, before survey masking.
     * Only horizontal plate and inlay batches share the floor projection.
     * Never recolour a silhouette, a glass pane or an actual lamp. */
    room(shell: readonly GalleryMesh[]) {
      if (!floor || !source) return shell;
      floor.develop(source.color, source.emission ?? 0, p.c.wear);
      return shell.map((m) =>
        floor && (m.material.endsWith(".deck") || m.material.endsWith(".inlay"))
          ? floor.coat(m, true)
          : m,
      );
    },
  };
}
