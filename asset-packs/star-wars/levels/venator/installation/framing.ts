import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  PanelWriter,
  add,
  sub,
  mul,
  mid,
  cross,
  front,
  across,
} from "../../../spacecraft/shared/panel-writer";
import { plate, section, trim } from "../../../spacecraft/ships/venator/loft";
import { venatorDatums, venatorSockets } from "../../../spacecraft/ships/venator/mounts";
import type { VenatorRefitParameters } from "../../../spacecraft/ships/venator/refit";

// All points use the same unscaled drawing as the hull. Closed rectangular
// sections keep their sidewalls visible from *inside* a tear. No texture,
// static shadows or extra light sources are hidden in the supporting stock.
const finishes = {
  alloy: { color: [0.65, 0.64, 0.61], roughness: 0.51, metallic: 0.42 },
  web: { color: [0.28, 0.33, 0.39], roughness: 0.63, metallic: 0.26 },
  copper: { color: [0.76, 0.38, 0.16], roughness: 0.47, metallic: 0.38 },
} as const;
type Finish = keyof typeof finishes;
type Role = "chord" | "brace" | "runner" | "deck" | "conduit";
type Anchor = "portWing" | "starboardWing" | "hull";
export interface FrameMember {
  readonly part: string;
  readonly role: Role;
  readonly anchor: Anchor;
}
const root = "venatorFrame";
const normal = (v: Vec3) => mul(v, 1 / Math.hypot(...v));

class Girders extends PanelWriter<VenatorRefitParameters, Finish> {
  protected coat: Finish = "alloy";
  // Only the sizing pass records stock; ordinary builds need no extra table.
  private sizing = true;
  private readonly members: FrameMember[] | undefined;

  constructor(p: VenatorRefitParameters, lod: number, destructible: boolean) {
    super(root, p, lod, p.length / 1000, (p.length * p.beam) / 100000);
    this.members = destructible ? [] : undefined;
  }

  select(anchor: Anchor, row: number, name: string, role: Role, finish: Finish) {
    this.owner = [root, anchor, String(row), name].join(".");
    this.coat = this.level === 2 ? "alloy" : finish;
    if (this.sizing) this.members?.push({ part: this.owner, role, anchor });
  }

  /** Six flat faces, with the broad dimension along the ship axis for
   * transverse ribs and across the ship for longitudinal rails. */
  girder(a: Vec3, b: Vec3, width: number, height: number) {
    const axis = normal(sub(b, a));
    const u = Math.abs(axis[2]) < 0.9 ? front : across;
    const v = mul(normal(cross(axis, u)), height / 2);
    const w = mul(normal(cross(axis, v)), width / 2);
    const loop = (p: Vec3) =>
      [add(add(p, v), w), add(sub(p, v), w), sub(sub(p, v), w), add(sub(p, w), v)] as const;
    const A = loop(a),
      B = loop(b);
    this.sheet(mul(axis, -1), ...A);
    this.sheet(axis, ...B);
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ] as const) {
      this.sheet(sub(mid(A[i], A[j]), a), A[i], A[j], B[j], B[i]);
    }
  }

  fabricate(density: number) {
    const batches = this.build((stock) => {
      structure(stock, density);
      this.sizing = false;
    });
    const meshes = batches.map((batch): GalleryMesh => {
      const finish = batch.id.slice(root.length + 1) as Finish;
      return {
        part: root,
        material: "star-wars:vnt-frame-" + finish,
        ...finishes[finish],
        weathering: 0.22 + this.params.panelDensity * 0.005,
        positions: batch.positions,
        normals: batch.normals,
        indices: batch.indices,
        surfaces: batch.surfaces.map((r) => ({
          ...r,
          part: r.slot.slice(0, r.slot.lastIndexOf(".")),
        })),
      };
    });
    return { meshes, members: this.members };
  }
}

// The side room is rotated into the starboard wing; keep its complete
// width free of ribs on BOTH sides, including the shallow port entrance.
// No structure may pass across the mouth or through the crew passage.
const sideRoom = venatorSockets.aft.width / 2 + 5;
const waist = venatorDatums.aft[2];
const inner = venatorSockets.main.width / 2 + 3.5;
const floorY = venatorDatums.main[1];
const runnerY = floorY - 5.25;
const station = (row: number) => 38 + 20 * row;

/** Stock is added at fixed stations, never by stretching a fixed number
 * of cells. Higher settings only admit more members and preserve IDs and
 * coordinates of the existing ones. Medium retains every second station;
 * fleet distance omits the upper chord, diagonals, conduits and catwalks. */
function structure(m: Girders, density: number) {
  for (let row = -18; row <= 17; row++) {
    const z = station(row);
    const major = row % 4 === 0;
    const half = row % 2 === 0;
    // Stagger additions over fixed stations. A stride of 17 is coprime to
    // 43, so raising density fills gaps rather than sweeping from the stern.
    const threshold = major ? 1 : (half ? 8 : 54) + (((row + 18) * 17 + 18) % 43);
    if (density < threshold || (m.level === 2 && !major) || (m.level === 1 && !half)) continue;
    if (Math.abs(z - waist) < sideRoom) continue;
    const f = section(z);
    const outer = f[1] + 0.69 * (f[2] - trim(f) - f[1]);
    // Both ends of the braced web follow the actual tapered section. Pull
    // them in from the plating to leave room for caps and swept shoulders.
    const low = -0.69 * f[3],
      high = 0.74 * f[3];
    for (const sign of [-1, 1]) {
      const anchor = sign < 0 ? "portWing" : "starboardWing";
      const a: Vec3 = [inner * sign, low, z],
        b: Vec3 = [outer * sign, plate(f, outer, -1)[1] * 0.74, z];
      const c: Vec3 = [inner * sign, high, z],
        d: Vec3 = [outer * sign, plate(f, outer)[1] * 0.75, z];
      m.select(anchor, row, "lower", "chord", "alloy");
      m.girder(a, b, major ? 4.6 : 2.9, major ? 3.2 : 2.2);
      if (m.level === 2) {
        // Retain only the short heel that joins the deeper rib to the rail.
        m.select(anchor, row, "post", "chord", "alloy");
        m.girder(a, [sign * inner, runnerY, z], 3.4, 2.7);
        continue;
      }
      m.select(anchor, row, "upper", "chord", "web");
      m.girder(c, d, 3.1, 2.3);
      m.select(anchor, row, "post", "chord", "alloy");
      m.girder(a, c, 3.4, 2.7);
      m.select(anchor, row, "return", "brace", "web");
      m.girder(b, d, 2.7, 2.4);
      if (m.level === 0 && density >= 26) {
        const apex = mid(a, b);
        m.select(anchor, row, "inboard", "brace", "web");
        m.girder(c, apex, 2.2, 1.65);
        m.select(anchor, row, "outboard", "brace", "alloy");
        m.girder(apex, d, 2.2, 1.65);
      }
    }
    // Transverse ties run UNDER the aperture and its floor. They connect
    // the side posts to a pair of continuous keel rails below the void.
    m.select("hull", row, "tie", "chord", "alloy");
    m.girder([-inner, runnerY, z], [inner, runnerY, z], major ? 4.3 : 2.6, 2.5);
  }

  // Tie the deep ends of the transverse webs together. These longitudinal
  // stringers track the actual lower chord under the swept foredeck instead
  // of projecting a flat grille through the taper. The shallow zig-zag is
  // visible below the first tear and can itself be removed by later edits.
  if (m.level < 2 && density >= 29) {
    for (const sign of [-1, 1]) {
      const owner = sign < 0 ? "portWing" : "starboardWing";
      const node = (row: number, u: number): Vec3 => {
        const z = station(row),
          f = section(z);
        const x = f[1] + 0.69 * (f[2] - trim(f) - f[1]);
        const y = -0.69 * f[3] * (1 - u) + plate(f, x, -1)[1] * 0.74 * u;
        return [sign * (inner + (x - inner) * u), y, z];
      };
      for (let row = -4; row < 16; row += 2) {
        const next = row + 2;
        m.select(owner, row, "stringer", "runner", "web");
        m.girder(node(row, 0.29), node(next, 0.29), 3.4, 2.45);
        if (m.level === 1 || density < 50) continue;
        const [u, v] = row % 4 === 0 ? [0.29, 0.69] : [0.69, 0.29];
        m.select(owner, row, "lattice", "chord", "alloy");
        m.girder(node(row, u), node(next, v), 2.9, 2.05);
        if (density >= 62) {
          m.select(owner, row, "bus", "runner", "copper");
          m.tube(node(row, 0.69), node(next, 0.69), 1.29, 1.29, 6);
        }
      }
    }
  }

  // Segment the continuous rails at the same structural landmarks. This
  // also gives each run its own independent damage identity and pick span.
  for (let row = -18; row < 17; row += 4) {
    const a = station(row),
      b = station(Math.min(row + 4, 17));
    for (const sign of [-1, 1]) {
      const owner = sign < 0 ? "portWing" : "starboardWing";
      const x = sign * inner;
      m.select(owner, row, "rail", "runner", "web");
      m.girder([x, runnerY, a], [x, runnerY, b], 3.7, 3.3);
      if (m.level !== 2 && density >= 18) {
        m.select(owner, row, "deck", "deck", "web");
        m.girder([x * 0.58, runnerY + 1.6, a], [x * 0.58, runnerY + 1.6, b], 14, 1.1);
      }
      if (m.level === 0 && density >= 42) {
        m.select(owner, row, "service", "conduit", "copper");
        m.tube([x * 0.89, runnerY + 0.7, a], [x * 0.89, runnerY + 0.7, b], 1.45, 1.45, 6);
      }
    }
  }
}

/** @returns Only the requested structure; the caller never imports this
 * module at zero density. One material draw per finish, not per member. */
export function frameVenator(
  p: VenatorRefitParameters,
  lod: 0 | 1 | 2,
  density: number,
  destructible: boolean,
) {
  return new Girders(p, lod, destructible).fabricate(density);
}
