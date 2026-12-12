import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  checkJoin,
  cross,
  dot,
  joinTolerance,
  offset,
  scale,
  sub,
  validPort,
} from "../core/index.js";
import type { Point, RoutePort } from "../core/index.js";

/** @param a - First end of a physical edge. @param b - Second.
 * @param u - Expected first point. @param v - Expected second point.
 * @returns Worst error, accounting for opposite cap and top winding. */
function edgeError(a: Point, b: Point, u: Point, v: Point) {
  const distance = (x: Point, y: Point) => Math.hypot(...sub(x, y));
  return Math.min(
    Math.max(distance(a, u), distance(b, v)),
    Math.max(distance(a, v), distance(b, u)),
  );
}
/** @param data - Independent triangle source. @param lo - First index.
 * @param hi - Exclusive stop. @param u - First target corner. @param v -
 * Other target corner. @param normal - Outward face normal. @param indices - Omitted for static triangle soup.
 * @returns Actual minimum worst-case gap. Checking an entire shared edge
 * (and not a cloud of nearby points) rejects disconnected slot fragments. */
function findEdge(
  data: Float32Array,
  lo: number,
  hi: number,
  u: Point,
  v: Point,
  normal: Point,
  indices?: Uint16Array | Uint32Array,
) {
  const position = (i: number): Point => {
    const j = 3 * (indices ? (indices[i] ?? NaN) : i);
    return [data[j] ?? NaN, data[j + 1] ?? NaN, data[j + 2] ?? NaN];
  };
  let best = Infinity;
  for (let i = lo; i < hi; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = position(i + j);
      // Reject most triangles on just the first coordinate. This keeps
      // read-back linear even on wide layouts with many detailed sleepers.
      if (Math.abs(a[0] - u[0]) > joinTolerance && Math.abs(a[0] - v[0]) > joinTolerance) continue;
      const b = position(i + ((j + 1) % 3));
      const error = edgeError(a, b, u, v);
      if (error > joinTolerance) continue;
      // A buried fascia or end cap can own the right two vertices while
      // the running surface itself is missing. Require the adjacent true
      // face to point outward on the right side of the tread or underside.
      const area = cross(sub(b, a), sub(position(i + ((j + 2) % 3)), a));
      if (dot(area, normal) > 0.95 * Math.hypot(...area)) best = Math.min(best, error);
    }
  }
  return best;
}
/** @param out - Actual indexed draws and static collision soup.
 * @param ports - Candidate landing contracts, all in local metres.
 * @returns Maximum head or bed edge gap (metres), or a hard refusal for
 * missing, shifted or mislabeled faces. Does not prove whole-run clearance. */
export function verifyRailEdges(
  out: { meshes: readonly GalleryMesh[]; contact: Float32Array },
  ports: readonly RoutePort[],
) {
  let worst = 0;
  const tracks = ports.filter((p) => p.surface === "rail");
  if (
    !ports.every(validPort) ||
    ports.length !== tracks.length * 2 ||
    new Set(ports.map((port) => port.id)).size !== ports.length
  )
    throw new RangeError("Invalid or repeated rail landing");
  if (tracks.length < 2) throw new RangeError("No rail interfaces to verify");
  for (const end of tracks) {
    const deck = ports.find((p) => p.id === end.id + ".deck" && p.surface === "deck");
    const { gauge, headWidth, sleeperHeight, bedDepth, railHeight } = end.profile ?? {};
    if (!deck || !gauge || !headWidth || !sleeperHeight || !bedDepth || !railHeight)
      throw new RangeError("Incomplete rail landing");
    const vertical = dot(sub(end.center, deck.center), end.up);
    if (
      Math.abs(vertical - (sleeperHeight + bedDepth + railHeight)) > joinTolerance ||
      Math.abs(end.width - deck.width) > joinTolerance ||
      Math.hypot(...sub(offset(end, 0, -vertical), deck.center)) > joinTolerance ||
      Math.hypot(...sub(end.forward, deck.forward)) > 1e-6 ||
      Math.hypot(...sub(end.up, deck.up)) > 1e-6
    )
      throw new RangeError("Incorrect rail formation depth or width");
    const run = end.id.split(".")[0] ?? "";
    const probe = (part: string, material: string, u: Point, v: Point, normal: Point) => {
      let optical = Infinity;
      for (const mesh of out.meshes) {
        if (mesh.material !== material) continue;
        for (const s of mesh.surfaces ?? []) {
          if (s.part !== part) continue;
          optical = Math.min(
            optical,
            findEdge(
              mesh.positions,
              s.firstIndex,
              s.firstIndex + s.indexCount,
              u,
              v,
              normal,
              mesh.indices,
            ),
          );
        }
      }
      const physical = findEdge(out.contact, 0, out.contact.length / 3, u, v, normal);
      const error = Math.max(optical, physical);
      if (!(error <= joinTolerance))
        throw new RangeError("Unwitnessed rail edge: " + part + " at " + end.id);
      worst = Math.max(worst, error);
    };
    for (const side of [-1, 1]) {
      // The right vector points OUTWARD and therefore reverses at an entry.
      const lane = side * (end.id.endsWith(".start") ? -1 : 1) > 0 ? "right" : "left";
      probe(
        "rail." + run + "." + lane + ".head",
        "routes:polish",
        offset(end, (side * gauge) / 2),
        offset(end, side * (gauge / 2 + headWidth)),
        end.up,
      );
    }
    probe(
      "rail." + run + ".formation",
      "routes:ballast",
      offset(deck, -deck.width / 2),
      offset(deck, deck.width / 2),
      scale(deck.up, -1),
    );
  }
  return worst;
}

/** Portable subset of a sealed output; these are emitted CPU arrays, never
 * a path-only preview. */
interface Resident {
  readonly ports: readonly RoutePort[];
  readonly meshes: readonly GalleryMesh[];
  readonly contact: Float32Array;
}
/** @param a - First actual formation. @param exit - External running port.
 * @param b - Second formation in the same frame. @param entry - Mating port.
 * @returns Admission of this joint only, or throws a precise mismatch.
 * Re-read both products as their mutable transfer buffers may have changed. */
export function verifyRailJoin(a: Resident, exit: string, b: Resident, entry: string) {
  const socket = (r: Resident, id: string) => {
    const port = r.ports.find((x) => x.id === id);
    if (!port) throw new RangeError("Missing rail joint end " + id);
    return port;
  };
  let nominal = 0;
  for (const suffix of ["", ".deck"]) {
    const first = socket(a, exit + suffix),
      second = socket(b, entry + suffix);
    if (first.surface !== (suffix ? "deck" : "rail"))
      throw new RangeError("Expected running rail and support deck");
    const result = checkJoin(first, second);
    if (!result.ok) throw new RangeError(result.reason);
    // Budget the nominal edit PLUS both observed surface errors. Otherwise
    // two individually legal 90 µm displacements could create a 180 µm seam.
    const half = (port: RoutePort) => (suffix ? port.width / 2 : (port.profile?.gauge ?? NaN) / 2);
    for (const sign of [-1, 1]) {
      for (const x of [0, 1]) {
        const corner = (port: RoutePort, s: number) =>
          offset(port, s * (half(port) + x * (port.profile?.headWidth ?? 0)));
        nominal = Math.max(nominal, Math.hypot(...sub(corner(first, sign), corner(second, -sign))));
      }
    }
  }
  const maxError = nominal + verifyRailEdges(a, a.ports) + verifyRailEdges(b, b.ports);
  if (!(maxError <= joinTolerance)) throw new RangeError("Measured joint tolerance exhausted");
  return { maxError };
}
