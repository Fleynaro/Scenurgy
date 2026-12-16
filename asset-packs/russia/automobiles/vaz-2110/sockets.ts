import { stripSeat } from "./formed";
import {
  Pen,
  deck,
  type Car,
  type V,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";

type Slot = Car["parts"][number];
type MapPoint = (v: V) => V;

/** Draw an existing component in the surveyed socket. Reuse the native
 * pen's box/rod tessellation; only the final facets change station. The
 * sink still owns ALL geometry, surface batching, IDs and paint circuits.
 * No extra scene nodes or per-frame copies are involved. */
class InSocket extends Pen {
  constructor(
    private readonly sink: Pen,
    private readonly place: MapPoint,
  ) {
    super(sink.level, sink.geometryQuality);
  }
  override face(paint: Paint, n: V, a: V, b: V, c: V, d?: V, smooth?: MapPoint) {
    const A = this.place(a),
      B = this.place(b),
      C = this.place(c);
    this.sink.face(
      paint,
      n,
      A,
      B,
      C,
      d && this.place(d),
      smooth && ((pt: V) => smooth(pt === A ? a : pt === B ? b : pt === C ? c : (d ?? c))),
    );
  }
}

const move = (part: Slot, place: MapPoint): Slot => ({
  ...part,
  at: place(part.at),
  draw: (m) => part.draw(new InSocket(m, place)),
});

/** @param car - Coachbuilder tooling and original deck datums.
 * @param surface - Measured support, if mounted on a curved skin.
 * @param part - Original shared hardware.
 * @param p - Outer shell settings.
 * @returns Same semantic and mechanical part, fitted to the local seat.
 * Do not leave the old shelf above the new bonnet or at the boot corners. */
export function fitted(car: Car, part: Slot, p: TenParameters, surface?: string): Slot {
  const { id, at } = part;
  const lift = p.ride / 1000;
  if (id === "front.plate" || id === "rear.plate") {
    const forward = id === "front.plate";
    const y = forward ? 0.372 : 0.493;
    const z = forward ? 2.14 : -2.127;
    return move(part, ([x, v, w]) => [x, y + lift + v - at[1], z + w - at[2]]);
  }
  if (id.startsWith("bonnet.") && surface) {
    const { d } = car;
    // Raised cowls, extractor blades and lip inserts use the shared native
    // fabrication rules. Measure the *offset* over their previous tooling,
    // then add that same relief to the adopted panel rather than air.
    let height: ReturnType<typeof stripSeat> | undefined;
    const cache = new Map<number, number>();
    const seat = ([x, y, z]: V): V => {
      const key = Math.round((z + 3) * 100000) * 1000000 + Math.round((x + 1) * 100000);
      let offset = cache.get(key);
      if (offset === undefined) {
        height ??= stripSeat(surface, true);
        const t = Math.min(1, Math.max(0, (z - d.frontBase) / (d.nose - d.frontBase)));
        const u = Math.min(1, Math.max(-1, x / d.flank(z, 1)));
        const base = deck(car, 1, u, t)[1] - lift;
        offset = height(z, x, base) - base;
        cache.set(key, offset);
      }
      return [x, y + offset, z];
    };
    // Keep the lightweight recipe path independent of actual tessellation.
    return { ...part, draw: (m) => part.draw(new InSocket(m, seat)) };
  }
  if (id.startsWith("engineBay"))
    return move(part, ([x, y, z]) => {
      const t = Math.max(0, Math.min(1, (z - 0.951) / 1.071));
      return [
        x * 0.938,
        lift + 0.323 + (y - 0.323 - lift) * (0.93 - 0.235 * t * t),
        0.953 + (z - 0.953) * 0.918,
      ];
    });
  if (id.startsWith("cargoWell"))
    return move(part, ([x, y, z]) => [x * 0.929, y - 0.031, -1.326 + (z + 1.326) * 0.916]);
  if (/(?:Front|Rear)Well$/u.test(id)) return move(part, ([x, y, z]) => [x * 0.903, y, z]);
  if (/Door(?:Threshold|\.liner)$/u.test(id))
    return move(part, ([x, y, z]) => [
      x * (0.968 - 0.116 * Math.min(1, Math.max(0, (y - lift - 0.58) / 0.31))),
      y - 0.021,
      z,
    ]);
  if (id.endsWith("Pipe"))
    return move(part, ([x, y, z]) => [x * 1.102, y + 0.042 - p.apronDrop / 1000, z + 0.012]);
  if (/\.(?:handle|lock)$/u.test(id) && id.includes("Door")) {
    const sign = id.startsWith("left") ? 1 : -1;
    const front = id.includes("Front");
    const lock = id.endsWith(".lock");
    const target = front ? -0.04 : -0.931;
    const y = lift + (front ? 0.829 : 0.854) - (lock ? 0.106 : 0);
    const x =
      sign *
      ((lock ? 0.805 : front ? 0.768 : 0.76) + (p.handles === "flush" && !lock ? 0.007 : 0.002));
    return move(part, ([u, v, w]) => [
      x + u - at[0],
      y + v - at[1],
      target + w - at[2] - (lock ? 0.053 : 0),
    ]);
  }
  if (id.endsWith(".moulding") || id.endsWith(".swage")) {
    const side = id.startsWith("left") ? 1 : -1;
    const high = id.endsWith(".swage");
    const aft = id.includes("Quarter"),
      nose = id.includes("Fender");
    // The saloon's rear seam tapers towards the arch. Stop each piece
    // before the stamped edge; no strip should link two moving leaves.
    const [lo, hi]: [number, number] = nose
      ? [0.874, high ? 1.067 : 0.969]
      : aft
        ? [-1.797, -1.13]
        : id.includes("Rear")
          ? [high ? -1.067 : -0.899, -0.211]
          : [-0.193, high ? 0.806 : 0.843];
    const point = (t: number, v: number, seat?: ReturnType<typeof stripSeat>): V => {
      const z = lo + (hi - lo) * t;
      const y = (high ? 0.772 : 0.566) - z * 0.027 - (nose && high ? 0.175 * (z - 0.874) : 0);
      const width =
        (high ? 0.781 : 0.84) - 0.01 * z * z - 0.117 * Math.max(0, Math.abs(z) - 1.212) ** 2;
      const bump = high
        ? 0.0012 + 0.003 * p.shoulderCrease * (1 - v * v)
        : 0.006 + 0.006 * (1 - v * v);
      const depth = high ? 0.005 : 0.021 * (0.86 + Math.min(0.14, 2 * t, 2 * (1 - t)));
      // Keep both edges on the same fold; never sample the distant jamb.
      const centre = seat?.(z, y, width) ?? width;
      const edge = seat?.(z, y + depth * v, centre) ?? centre;
      const x = centre + Math.max(-depth, Math.min(depth, edge - centre));
      return [side * (x + bump), lift + y + depth * v, z];
    };
    const coat = high || p.waistStrip === "painted" ? "body" : "rubber";
    return {
      ...part,
      at: point(0.5, 0),
      paints: [coat],
      draw: (m: Pen) => {
        const seat = surface ? stripSeat(surface) : undefined;
        const count = m.level === 0 ? 14 : m.level === 1 ? 8 : 5;
        for (let i = 0; i < count; i++)
          for (const v of [-1, 1]) {
            const a = i / count,
              b = (i + 1) / count;
            // A station on a folded jamb may sit one level further
            // inboard than its neighbours. Draw both halves with their
            // own normal; a shared diagonal normal can face backwards.
            const A = point(a, 0, seat),
              B = point(b, 0, seat);
            const C = point(b, v, seat),
              D = point(a, v, seat);
            m.face(coat, [side, 0, 0], A, B, C);
            m.face(coat, [side, 0, 0], A, C, D);
          }
      },
    };
  }
  if (id.startsWith("front.") && id.endsWith("Fog"))
    return move(part, ([x, y, z]) => [
      x - Math.sign(x) * 0.107,
      y - 0.058 - p.apronDrop / 1000,
      z - 0.079,
    ]);
  if (id === "front.splitter") return move(part, ([x, y, z]) => [x, y - 0.036, z - 0.038]);
  return part;
}
