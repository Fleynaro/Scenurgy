import type { Car, Paint, Pen, V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { NivaParameters } from "./parameters";
import { stampings } from "./stampings";

/** Geometry only; no source transforms, maps, animation or renderer survives.
 * The first index refers to the deterministic USDC path order in source.py. */
export type Stamping = readonly [
  source: number,
  owner: string,
  kind: string,
  finish: Paint,
  anchor: V,
  lods: readonly string[],
];
interface Patch {
  points: V[];
  normals: V[];
  faces: number[];
}

/** @param packed - Indexed submesh at the requested distance.
 * @param lift - Body travel only. @returns A local array shared by Pen's two passes. */
function read(packed: string, lift: number): Patch {
  const data = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const r = new DataView(data.buffer);
  const n = r.getUint16(0, true),
    points: V[] = [],
    normals: V[] = [],
    faces: number[] = [];
  let i = 2;
  for (let j = 0; j < n; j++, i += 9) {
    points.push([
      r.getInt16(i, true) / 10000,
      r.getInt16(i + 2, true) / 10000 + lift,
      r.getInt16(i + 4, true) / 10000,
    ]);
    normals.push([r.getInt8(i + 6), r.getInt8(i + 7), r.getInt8(i + 8)]);
  }
  for (; i < r.byteLength; i += 2) faces.push(r.getUint16(i, true));
  return { points, normals, faces };
}
/** @param m - Shared vehicle writer. @param paint - Resolved stock.
 * @param patch - Local indices. The packet has outward winding, including
 * on returns. Signed normals carry direction; Pen normalises their lengths. */
function emit(m: Pen, paint: Paint, { points, normals, faces }: Patch) {
  m.indexed(paint, points, normals, faces);
}
/** @param name - Patch cut on the same four planes in each representation.
 * @param low - Low boot threshold. @returns Body owner, not lamp orientation:
 * on a late car the lower gate travels with the glass; high-corner metal
 * now stays on the shell. On a 2121 the lower stamping is stationary. */
function owner(name: string, low: boolean) {
  switch (name) {
    case "insert":
      return low ? "boot.lower" : "tailPanel.sill";
    case "return":
      return low ? "boot.lowerLiner" : "tailPanel.sillLiner";
    case "flank":
      return low ? "tailPanel.shoulders" : "boot.shoulders";
    case "flankInside":
      return low ? "tailPanel.returns" : "boot.returns";
    default:
      return name;
  }
}
/** @param name - Original drawing leaf. @param stock - Factory finish.
 * @param p - Options. @returns Material key in the shared car palette. */
function coating(name: string, stock: Paint, p: NivaParameters): Paint {
  if (name === "bonnet" && p.contrastBonnet) return "accent";
  if (name.endsWith(".grip") && !p.doorBrightwork) return "black";
  if (name.endsWith(".mirror") && p.paintedMirrors) return "body";
  if (name === "nosePanel.frame" && p.grilleFinish === "black") return "black";
  if (name === "nosePanel.grille" && p.grilleFinish === "bright") return "trim";
  if (name === "front" || name === "rear")
    return p.bumperTrim === "black" ? "black" : p.bumperTrim === "painted" ? "body" : "disc";
  return stock;
}
/** @param points - Closed stationary pane. @param side - Project side
 * glass along X, the windscreen along Z. @returns Convex outer seal.
 * Compute on the selected pane, never on its enclosing hatch/body box. */
function outline(points: readonly V[], side: boolean): V[] {
  const u = side ? 2 : 0;
  const ordered = [...points].sort((a, b) => a[u] - b[u] || a[1] - b[1]);
  const hull = (chain: readonly V[]) => {
    const line: V[] = [];
    for (const c of chain) {
      while (line.length > 1) {
        const a = line[line.length - 2],
          b = line[line.length - 1];
        if (!a || !b) throw Error("Incomplete window outline");
        if ((b[u] - a[u]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[u] - a[u]) > 0.000001) break;
        line.pop();
      }
      line.push(c);
    }
    line.pop();
    return line;
  };
  return [...hull(ordered), ...hull(ordered.reverse())];
}

/** @param car - Host car. @param p - Active equipment settings.
 * Create semantic part declarations first. No geometry decode or detached
 * references during prepare; skip individual fittings before allocation. */
export function addStock(car: Car, p: NivaParameters) {
  const lift = p.ride / 1000;
  const off = new Set<number>([
    ...(!p.radio ? [64, 65] : []),
    ...(!p.floorMats ? [28] : []),
    ...(!p.handbrake ? [44] : []),
  ]);
  for (const [i, name, type, stock, [x, y, z], levels] of stampings) {
    if (off.has(i) || (!p.mirrorPair && name.startsWith("rightFrontDoor.mirror"))) continue;
    const id = owner(name, p.tail === "low"),
      paint = coating(name, stock, p);
    let patch: Patch | undefined;
    // One selected representation for both the counting and writing passes.
    const geometry = (level: number) => {
      const data = levels[level];
      if (!data) throw RangeError("Missing Niva plate representation: " + id);
      return (patch ??= read(data, lift));
    };
    car.add(
      id,
      id === "boot.lower" ? "Tailgate" : type,
      [x, y + lift, z],
      [paint],
      (m) => {
        emit(m, paint, geometry(m.level));
      },
      levels.length - 1,
    );
    if (type === "Windshield" || type === "SideWindow" || type === "RearWindow") {
      let edge: V[] | undefined;
      car.add(
        id + ".seal",
        "WindowSeal",
        [x, y + lift, z],
        ["rubber"],
        (m) => {
          edge ??= outline(geometry(m.level).points, type === "SideWindow");
          for (const [k, a] of edge.entries()) {
            const b = edge[(k + 1) % edge.length];
            if (!b) throw Error("Open window outline");
            if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.003)
              m.rod("rubber", a, b, 0.014, m.level ? 4 : 6, false);
          }
        },
        1,
      );
    }
    if (id === "bonnet") {
      car.add(
        "bonnet.reinforcement",
        "BonnetSurround",
        [x, y + lift, z],
        ["rubber", "body"],
        (m) => {
          const { points, faces } = geometry(m.level);
          const at = (q: V, dy: number): V => [q[0], q[1] + dy, q[2]];
          // Close off the underside using the same registered cut. Draw the
          // narrow edge return only on the four free sides of the stamped leaf.
          const corner = (j: number): V => {
            const q = points[faces[j] ?? -1];
            if (!q) throw RangeError("Missing bonnet corner");
            return q;
          };
          for (let j = 0; j < faces.length; j += 3) {
            const u = corner(j),
              v = corner(j + 1),
              w = corner(j + 2);
            m.face("body", [0, -1, 0], at(u, -0.009), at(v, -0.009), at(w, -0.009));
            for (const [a, b] of [
              [u, v],
              [v, w],
              [w, u],
            ] as const) {
              const edge =
                Math.abs(Math.abs(a[0]) - 0.66766) < 0.00012 && Math.abs(a[0] - b[0]) < 0.0001;
              const end =
                (Math.abs(a[2] - 0.7531) < 0.0002 || Math.abs(a[2] - 1.67028) < 0.0002) &&
                Math.abs(a[2] - b[2]) < 0.0001;
              if ((edge || end) && Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.001) {
                const n: V = edge ? [Math.sign(a[0]), 0, 0] : [0, 0, Math.sign(a[2] - 1.2)];
                m.face("rubber", n, a, b, at(b, -0.009), at(a, -0.009));
                m.rod("rubber", a, b, 0.0027, 4, false);
              }
            }
          }
        },
        1,
      );
    }
    if (id === "cabin")
      car.add("cabin.interior", "PassengerCompartment", [0, 0.595 + lift, 0], [], () => {}, -1);
  }
}
