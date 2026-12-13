import type { ChannelBed } from "./incision/bed";
import type { Triangle } from "./cavern-check";
import { lintel } from "./descent/sheet";
import type { KarstPlan, Branch } from "./karst-plan";
import { Stock, mix, noise, type SitePoint, type SiteMesh } from "./stream";

/** @param v - Linear progress normalised to a unit interval.
 * @returns A C1 taper with zero rim slope, including beyond either endpoint. */
const smooth = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v));
/** One distinct local corner inside a single semantic surface. */
type Corner = {
  /** Position in metres, not a world-space coordinate. */
  p: SitePoint;
  /** sRGB before the physical material writer decodes it once. */
  tint: number;
  /** Sum of unit normals; an angle check may still split off a sharp face. */
  n: [number, number, number];
};

/** @param plan - Shared split intervals and physical dry envelope.
 * @param seed - Signed stock variation at the owner, not an LOD key.
 * @param channels - Optional independent dry branch elevation model.
 * @returns One mineral field. The same cross section serves the last
 * strip of a parent and the first two strips of its daughters. No wall
 * can add its own random kink to the shared line at a fork. */
export function bedrock(plan: KarstPlan, seed: number, channels?: ChannelBed) {
  const { neck, advance, pitch, lanes } = plan;
  const phase = 2 * Math.PI * noise(seed, 117, 254);
  const fault = 5 * noise(seed, 2, 319);
  const bend = (t: number) => 0.075 * Math.sin(0.77 * t + fault);
  // Each boundary becomes exposed only where its parent actually
  // divided. Do not paint a continuation through the common vestibule.
  const starts = new Map<number, number>([
    [0, 0],
    [lanes, 0],
  ]);
  /** @param b - Binary partition, propagated before its daughters.
   * Record the first exposed axial section of each new rock divider. */
  function trace(b: Branch) {
    if (!b.children) return;
    starts.set(b.children[0].high, b.stop);
    for (const child of b.children) trace(child);
  }
  trace(plan.root);

  /** @param x - Transverse metres. @param z - Axial metres.
   * @param exterior - The exposed mantle never inherits a gallery closure.
   * @returns Nearest potential parting and signed distance in pitches. */
  function joint(x: number, z: number, exterior = false) {
    const t = (-z - neck) / advance,
      u = lanes / 2 + bend(t) * (exterior ? 1 : (channels?.wander(t) ?? 1)) - x / pitch;
    const i = Math.round(u);
    return { i, t, d: i - u };
  }
  return {
    channels,
    /** @param x - Position on a rail. @param z - Station. @returns Roof
     * displacement in metres. Its derivative stays below one, so a
     * transverse row cannot reverse. Both ends of a fork still coincide. */
    overhang(x: number, z: number) {
      return 0.057 * pitch * Math.sin((3 * x) / pitch + 0.83 * z + phase);
    },
    /** @param foot - Original dry support. @param head - Actual roof corner.
     * @returns Shared solution notch. Keep the Z column and all floor
     * heights. The joint steps back towards the underlying split plane,
     * except for a slow common meander. Minimum centred clear half-width:
     * (.5-.075-.19-.057) * 3.2 m = .5696 m (caps and shoulder checks
     * below still use the finished triangles, not that design bound).
     * A channelled section uses the smaller .48 m proven in gap(). */
    notch(foot: SitePoint, head: SitePoint): SitePoint {
      const [x, y, z] = foot,
        { i, t, d } = joint(x, z);
      const bed = 1.27 * i + 0.83 * t + phase;
      const h = 0.37 + 0.14 * Math.sin(bed);
      return [
        x + pitch * (0.049 * Math.cos(1.7 * bed) - d * (0.38 + 0.12 * Math.sin(0.61 * bed))),
        y + (head[1] - y) * h,
        z,
      ];
    },
    /** @param v - Local rock corner. @param ground - Earth rather than stone.
     * @returns Mineral veins and damp deposits derived from the same joint
     * coordinates as the wall. This is albedo, never a transparency mask. */
    colour(v: SitePoint, ground: boolean) {
      const [x, y, z] = v,
        { i, t, d } = joint(x, z, ground && y >= 0);
      const shadow =
        smooth(t + 1 - (starts.get(i) ?? Infinity)) * (1 - smooth((Math.abs(d) - 0.16) / 0.29));
      const vein = 0.43 * x + 0.37 * z + 2.1 * y + phase;
      const bedding =
        0.5 +
        0.17 * Math.sin(vein) +
        0.15 * Math.sin(2.81 * vein - 0.36 * z) +
        0.1 * Math.cos(0.67 * x - 0.39 * z - phase);
      const wash = smooth(-t / 4);
      if (ground) {
        const earth = mix(0x282421, 0xac8869, bedding + 0.13 * wash - 0.38 * shadow);
        return mix(earth, 0x677849, smooth((y + 0.45) / 1.35) * 0.67);
      }
      const saturation = smooth((y + 4.7) / 2.9);
      return mix(0x211d21, 0xac8c70, bedding * 0.72 + 0.36 * saturation - 0.16 + 0.12 * wash);
    },
  };
}

export type MineralField = ReturnType<typeof bedrock>;

/** @param destination - Real stock, including worker budget and semantics.
 * @param field - Installed local geology. @param run - Dry half-depth for a single rolled entrance.
 * Omit for a pre-shaped section with independent collar planes.
 * @returns A local strip writer. Weld normals only within one optical part;
 * retain a crease where opposing planes meet. Store at most one strip,
 * never a second complete cave. No texture, additional draw or exterior prop. */
export function mineralSkin(destination: Stock, field: Pick<MineralField, "colour">, run?: number) {
  const faces: { vertex: readonly Corner[]; n: SitePoint }[] = [];
  const vertices = new Map<string, Corner>();
  const arch: Triangle[] = [];
  let current = "",
    ground = false;
  /** Commit the current part, reusing ordered first-use indices only
   * where smoothing does not erase a folded edge. Clears local storage. */
  function flush() {
    // A welded patch carries only one material and one addressed part.
    // Limit both corners and indices before starting a face so even the
    // smallest 4 KiB page can transfer it without an ambiguous tail.
    const points: SitePoint[] = [],
      shading: SitePoint[] = [],
      tints: number[] = [],
      indices: number[] = [];
    const used = new Map<Corner, number>();
    // Sinks consume the corners synchronously, as for the rest of Site stock.
    const send = () => {
      if (!indices.length) return;
      if (destination.mesh.indexed) {
        destination.mesh.indexed(
          destination.owner,
          current,
          ground ? "earth" : "stone",
          points,
          shading,
          tints,
          indices,
        );
      } else {
        // Observer sinks still see every oriented triangle in order.
        destination.mesh.face(
          destination.owner,
          current,
          ground ? "earth" : "stone",
          0,
          points,
          shading,
          tints,
        );
      }
      points.length = 0;
      shading.length = 0;
      tints.length = 0;
      indices.length = 0;
      used.clear();
    };
    for (const { vertex, n } of faces) {
      if (points.length > 29 || indices.length > 177) send();
      for (const corner of vertex) {
        const sum = corner.n,
          length = Math.hypot(...sum);
        // At an acute lip favour the facet over an opposing normal.
        // Do not share a single shading vertex across that crease.
        const unit = length > 1e-7 && sum[0] * n[0] + sum[1] * n[1] + sum[2] * n[2] > length * 0.32;
        const prior = unit && destination.mesh.indexed ? used.get(corner) : undefined;
        if (prior !== undefined) {
          indices.push(prior);
          continue;
        }
        const [x, y, z] = unit ? ([sum[0] / length, sum[1] / length, sum[2] / length] as const) : n;
        if (unit) used.set(corner, points.length);
        indices.push(points.length);
        points.push(destination.point(corner.p));
        shading.push([
          x * destination.cos + z * destination.sin,
          y,
          z * destination.cos - x * destination.sin,
        ]);
        tints.push(corner.tint);
      }
      if (!destination.mesh.indexed) send();
    }
    send();
    faces.length = 0;
    vertices.clear();
  }
  /** @param p - Exact transported corner. @returns The shared accumulator
   * within this optical part. Never snap close but distinct dry features. */
  function point(p: SitePoint) {
    const key = p.join("/");
    let corner = vertices.get(key);
    if (!corner) {
      corner = { p, tint: field.colour(p, ground), n: [0, 0, 0] };
      vertices.set(key, corner);
    }
    return corner;
  }
  /** @param triangle - Local CCW metres, after section transport.
   * Reject a collapsed strip before passing invalid normals to the stock sink. */
  function emit(triangle: Triangle) {
    const [a, b, c] = triangle;
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2],
      s = c[0] - a[0],
      t = c[1] - a[1],
      r = c[2] - a[2];
    const x = v * r - w * t,
      y = w * s - u * r,
      z = u * t - v * s,
      length = Math.hypot(x, y, z);
    if (!(length > 1e-10) || faces.length >= 4160) throw Error("Invalid rock strip");
    const n: SitePoint = [x / length, y / length, z / length];
    const vertex = [point(a), point(b), point(c)];
    for (const corner of vertex) for (const axis of [0, 1, 2] as const) corner.n[axis] += n[axis];
    faces.push({ vertex, n });
  }
  /** @param v - Collar point in local metres.
   * @returns The crown rolled towards daylight, tapering to zero at the
   * graded rim. The subterranean joins, walking floor and all approach
   * triangles stay put. Both incident sheets receive one shared position. */
  function lip(v: SitePoint): SitePoint {
    const [x, y, z] = v;
    if (run === undefined || y <= 0) return v;
    const wave = 0.55 + 0.31 * Math.cos(0.65 * x + 0.28 * z) + 0.12 * Math.sin(0.86 * x + 1.72 * y);
    return [x, y, z + smooth(y / 1.7) * (1 + z / run) * wave];
  }
  /** Rebuild the exposed lintel in its projected plane. A triangle's
   * centroid stays strictly interior under a +Z-only shift, so this new
   * rock relief cannot fold the XY profile or open a crack along its rim.
   * The final reader verifies this independently after Float32 transfer. */
  function close() {
    if (arch.length) {
      for (const [a, b, c] of lintel(arch)) {
        const x = (a[0] + b[0] + c[0]) / 3,
          y = (a[1] + b[1] + c[1]) / 3;
        const z = (a[2] + b[2] + c[2]) / 3;
        const hub: SitePoint = [
          x,
          y,
          z + smooth(y + 1.4) * (0.37 + 0.27 * Math.sin(1.08 * x + 0.67 * y)),
        ];
        emit([a, b, hub]);
        emit([b, c, hub]);
        emit([c, a, hub]);
      }
      arch.length = 0;
    }
    flush();
  }
  const capture: SiteMesh["face"] = (_owner, part, slot, _tint, points) => {
    if (current !== part) {
      close();
      current = part;
      ground = slot === "earth";
    }
    const [a, b, c] = points;
    if (!a || !b || !c || points.length !== 3 || (slot !== "earth" && slot !== "stone"))
      throw Error("Invalid rock section");
    const triangle: Triangle = [lip(a), lip(b), lip(c)];
    if (part === "arch") arch.push(triangle);
    else emit(triangle);
  };
  return {
    stock: new Stock(
      { face: capture, detail: destination.mesh.detail },
      destination.owner,
      [0, 0, 0],
    ),
    finish: close,
  };
}
