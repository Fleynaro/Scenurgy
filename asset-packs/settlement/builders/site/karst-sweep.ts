import type { MineralField } from "./karst-mineral";
import type { KarstPlan, Branch } from "./karst-plan";
import { noise, mix, type Stock, type SitePoint } from "./stream";

type Edge = readonly SitePoint[];
interface Ring {
  readonly roof: Edge;
  readonly floor: Edge;
}

/** @param edge - From local +X to local -X across a tunnel.
 * @param i - Integer corner within that profile. @returns The exact welded
 * corner, not a second evaluation of a parent profile at a fork. */
function vertex(edge: Edge, i: number): SitePoint {
  const v = edge[i];
  if (!v) throw Error("Open tunnel edge");
  return v;
}

/** Connect two monotone profiles along the negative Z axis. The first
 * station may be the existing eroded stone arch with a different number
 * of roof and floor samples. A normalised zipper consumes every edge once,
 * never adding T-junctions to the reused aperture.
 * @param a - Front profile. @param b - Next station. @param emit - One oriented triangle. */
export function sweep(
  a: Edge,
  b: Edge,
  emit: (p: SitePoint, q: SitePoint, r: SitePoint) => void,
): void {
  let i = 0,
    j = 0;
  while (i < a.length - 1 || j < b.length - 1) {
    const p = vertex(a, i),
      q = vertex(b, j);
    const fromFront =
      j === b.length - 1 ||
      (i < a.length - 1 && (i + 1) * (b.length - 1) <= (j + 1) * (a.length - 1));
    const r = fromFront ? vertex(a, ++i) : vertex(b, ++j);
    if (p !== r && q !== r && p !== q) emit(p, q, r);
  }
}

/** @param s - Installed stock frame. @param path - Stable binary ancestry.
 * @param row - Consecutive welded contours. @param cap - Whether this passage
 * terminates here; a fork must not leave an invisible wall between children.
 * @param run - Full surveyed depth. @param seed - Shared mineral field.
 * @param mineral - Optional field shared by every side of every junction.
 * Slot order stays contiguous per branch even when split over mesh pages. */
function shell(
  s: Stock,
  path: string,
  row: readonly Ring[],
  cap: boolean,
  run: number,
  seed: number,
  mineral?: MineralField,
): void {
  const range = "passage:" + path + ":";
  const tone = (p: SitePoint, earth: boolean) => {
    const fleck = noise(seed, Math.round((p[0] + p[1]) * 3), Math.round(p[2] * 3));
    // The vestibule remains brighter than either blind end; values are
    // sRGB swatches. The stock mesh linearises once at final batch write.
    const t = Math.max(0, Math.min(1, 0.38 + (0.51 * p[2]) / run + 0.29 * fleck));
    return earth ? mix(0x483d32, 0x796b58, t) : mix(0x353132, 0x736256, t);
  };
  function band(part: string, reverse: boolean) {
    const earth = part === "floor";
    return (p: SitePoint, q: SitePoint, r: SitePoint) => {
      const points = reverse ? [p, r, q] : [p, q, r];
      s.mesh.face(
        s.owner,
        range + part,
        earth ? "earth" : "stone",
        0,
        points.map((v) => s.point(v)),
        undefined,
        mineral ? undefined : points.map((v) => tone(v, earth)),
      );
    };
  }
  const strip = (edge: (r: Ring) => Edge, part: string, reverse = false) => {
    const triangle = band(part, reverse);
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1],
        b = row[i];
      if (!a || !b) throw Error("Missing tunnel section");
      if (mineral?.channels && part === "floor" && a.floor.length === 2) {
        // A single fan rooted at the right toe would carry the high left
        // bank across the path. Split the first rim fan at its middle
        // point, leaving the complete two-corner mouth unmoved.
        const right = vertex(a.floor, 0),
          left = vertex(a.floor, 1);
        const mid = Math.floor((b.floor.length - 1) / 2);
        for (let j = 0; j < mid; j++) triangle(right, vertex(b.floor, j), vertex(b.floor, j + 1));
        triangle(right, vertex(b.floor, mid), left);
        for (let j = mid; j + 1 < b.floor.length; j++)
          triangle(left, vertex(b.floor, j), vertex(b.floor, j + 1));
      } else sweep(edge(a), edge(b), triangle);
    }
  };
  strip((r) => r.floor, "floor");
  strip((r) => r.roof, "vault", true);
  // The reused arch meets the floor at its outer two corners. At such an
  // endpoint the zero-length wall profile must collapse to a single vertex.
  const wall = (r: Ring, right: boolean) => {
    const a = vertex(r.floor, right ? 0 : r.floor.length - 1),
      b = vertex(r.roof, right ? 0 : r.roof.length - 1);
    if (a === b) return [a];
    // Keep the final cap's complete unbroken edge. The zipper transports
    // the intermediate notch into that plane without creating T-junctions.
    if (mineral && !(cap && r === row.at(-1))) return [a, mineral.notch(a, b), b];
    return [a, b];
  };
  strip((r) => wall(r, true), "east", true);
  strip((r) => wall(r, false), "west");
  if (cap) {
    const end = row.at(-1);
    if (!end) throw Error("Missing terminal ring");
    sweep(end.floor, end.roof, band("endwall", false));
  }
}

/** @param plan - Shared, LOD-independent branch tree in physical metres.
 * @param s - Actual stock writer. @param ring - Exposed end of a real
 * entrance, X descending. No hidden cap or overlapping floor survives.
 * @param detail - Detail of this representation, not the physical plan.
 * @param seed - Same stable stock seed as the collar.
 * @param mineral - Optional installed section treatment, never a camera choice.
 * Each axial strip spans disjoint transverse intervals. A parent slab splits
 * by slicing its existing points, so both new surfaces meet on exactly one
 * common line. After that line each incised rib has positive thickness. */
export function extendKarst(
  plan: KarstPlan,
  s: Stock,
  ring: Edge,
  detail: 8 | 16 | 32,
  seed: number,
  mineral?: MineralField,
): void {
  const { lanes, pitch, neck, advance, decline } = plan;
  const across = detail / 4,
    over = detail / 8;
  // The support is a straight ruler across each section. In the new
  // inspection tier four intervals per lane suffice for its pigment;
  // spend the liberated faces on the notch. Preserve *every* axial
  // sample, lane boundary and shared split point. Roof stays full-rate.
  const channels = mineral?.channels;
  const floorAcross = channels ? 3 : mineral ? Math.min(4, across) : across;
  const toe = vertex(ring, 0),
    rim = vertex(ring, ring.length - 1);
  if (!(toe[0] > rim[0]) || toe[1] !== rim[1]) throw Error("Unexpected dry opening");
  const start: Ring = { roof: ring, floor: [toe, rim] };
  function trace(b: Branch, from: Ring): void {
    const rows: Ring[] = [from],
      n = across * (b.high - b.low);
    // At far detail the two half-stations bounding the shared landing
    // cannot be dropped: the lateral turn needs a full dry shoulder.
    const stations: number[] = [];
    for (let j = b.start * over + 1; j <= b.stop * over; j++) {
      if (channels && over === 1 && (j === 2 || j === 3)) stations.push(j - 0.5);
      stations.push(j / over);
    }
    for (const t of stations) {
      const z = -neck - t * advance,
        y = toe[1] - decline * t;
      const floor: SitePoint[] = [],
        roof: SitePoint[] = [];
      // Bend **all** rails by a shared offset, then inset only the two
      // sides of each actual passage. Historical feet keep at least
      // (.5-.075-.19)*3.2 = .752 m; channels trade some of that room
      // for stronger rock dividers and a separately verified dry strip.
      const wander = channels?.wander(t) ?? 1;
      const k = Math.round(t * 4),
        bend = 0.075 * Math.sin(0.77 * t + 5 * noise(seed, 2, 319)) * wander;
      const x = (i: number) => {
        const edge = b.low + i / across;
        const gap =
          channels?.gap(edge * wander + ((1 - wander) * (b.low + b.high)) / 2, t) ??
          0.095 + 0.095 * noise(seed, Math.round(8 * edge), k + 321);
        return (lanes / 2 - edge + bend + (i === 0 ? -gap : i === n ? gap : 0)) * pitch;
      };
      if (channels)
        floor.push(...channels.floor(b.low, b.high, t, y, z, (i) => x((i - b.low) * across)));
      // Interpolate each lane from its clipped endpoints. Perturbing every
      // vertex separately could reverse a very fine edge near a fork.
      for (let i = 0; i <= n; i++) {
        const lo = Math.min(n - across, i - (i % across)),
          a = (i - lo) / across;
        const u = x(lo) * (1 - a) + x(lo + across) * a;
        const edge = Math.sin((Math.PI * i) / n);
        const rise =
          1.96 +
          0.68 * Math.sqrt(Math.max(0, edge)) +
          0.33 * noise(seed, Math.round((b.low + i / across) * 8), k + 371);
        if (!channels && i % (across / floorAcross) === 0) floor.push([u, y, z]);
        const lintel = mineral ? u + mineral.overhang(u, z) * wander : u;
        roof.push(
          channels
            ? [
                lintel + channels.rake(i / across, n / across, t),
                y + channels.vault(b.low + i / across, t, rise),
                z,
              ]
            : [lintel, y + rise, z],
        );
      }
      rows.push({ floor, roof });
    }
    shell(s, b.path, rows, !b.children, neck + 13 * advance, seed, mineral);
    const last = rows.at(-1);
    if (!last) throw Error("Unresolved portal");
    for (const child of b.children ?? []) {
      const offset = (child.low - b.low) * across,
        length = (child.high - child.low) * across + 1;
      trace(child, {
        floor: last.floor.slice(
          (child.low - b.low) * floorAcross,
          (child.high - b.low) * floorAcross + 1,
        ),
        roof: last.roof.slice(offset, offset + length),
      });
    }
  }
  trace(plan.root, start);
}
