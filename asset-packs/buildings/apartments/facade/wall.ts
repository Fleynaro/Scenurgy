import type { Draft, Finish, V } from "../../houses/draft";
import { deck } from "../interior/plan";
import type { Apartment } from "../parameters";

/** Registered part vocabulary shared with the parent provider. Types describe construction,
 * independent of appearance and without introducing a new namespace for ordinary house parts. */
export const facadeTypes = [
  "ExteriorWall",
  "WallPier",
  "Spandrel",
  "Lintel",
  "Window",
  "WindowFrame",
  "WindowPane",
  "Mullion",
  "Transom",
  "WindowSill",
  "BoardedWindow",
  "ExteriorDoor",
  "DoorFrame",
  "DoorLeaf",
  "DoorPanel",
  "DoorHinge",
  "DoorHandle",
  "EntranceCanopy",
  "EntranceLamp",
  "Balcony",
  "Loggia",
  "BalconyDoor",
  "Deck",
  "Handrail",
  "Infill",
  "Baluster",
  "Canopy",
  "BayWindow",
  "BayApron",
  "BalconyScreen",
  "Corbel",
  "StringCourse",
  "TieBeam",
  "SunFin",
  "LightStrip",
  "Pilaster",
  "TimberBrace",
  "WindowPediment",
  "Tracery",
  "Shutter",
  "WindowCasing",
  "CladdingCourse",
  "Keystone",
] as const;

/** One straight segment of the inner finished perimeter, with constraints already projected
 * onto the segment by the plan. Values are wing-local metres, independent of world yaw. */
export interface FacadeEdge {
  /** Unique path of the wall assembly within the wing and floor. */
  readonly id: string;
  /** Existing storey assembly owning this wall. */
  readonly parent: string;
  /** First X,Z station. Looking from outdoors, A is at the left. */
  readonly a: readonly [number, number];
  /** Last X,Z station. The wing interior lies to the right of the directed edge in plan. */
  readonly b: readonly [number, number];
  /** Zero-based storey, with grade at zero. */
  readonly floor: number;
  /** Optional centre of the entrance measured from A. Only valid at grade. */
  readonly entrance?: number;
  /** Partition centrelines measured from A. Order and duplicates have no significance. */
  readonly contacts?: readonly number[];
  /** Occupied party-wall intervals measured from A. No opening may look into a neighbour. */
  readonly blocked?: readonly (readonly [number, number])[];
  /** Shared estimate of three-metre modules in every wing and floor of this request. */
  readonly count?: number;
}

/** Part names are checked against the exported vocabulary even for tiny fillets. */
export type Member = (typeof facadeTypes)[number];

/** Orthonormal wall chart, with the vertical origin on the walking surface and the depth
 * origin on the OUTSIDE of the wall. Frame conventions are shared by cuts and applied stock. */
export class Wall {
  /** Length AB in plan metres. */
  readonly length: number;
  /** Right-handed orientation of local X about the up axis, radians. */
  readonly yaw: number;
  /** X and Z direction cosines of the tangent. Division once preserves exact axial joints. */
  private readonly tx: number;
  /** Signed Z component of the tangent. */
  private readonly tz: number;
  /** Coarser physical module size for large recipes, fixed before any visual LOD choice.
   * Four tiers reserve most of the 8192-record envelope for the many repeated cuts. */
  readonly tier: number;
  /** Wall terminates under the structural floor above, including under the roof slab. */
  readonly height: number;

  /** @param d - Per-request construction sink.
   * @param p - Resolved controls.
   * @param edge - Nonempty oriented edge. Invalid geometry cannot define an exterior. */
  constructor(
    readonly d: Draft,
    readonly p: Apartment,
    readonly edge: FacadeEdge,
  ) {
    this.height = p.storeyHeight - deck;
    const x = edge.b[0] - edge.a[0],
      z = edge.b[1] - edge.a[1];
    this.length = Math.hypot(x, z);
    if (!(this.length > 0)) throw new RangeError("Empty apartment wall");
    this.tx = x / this.length;
    this.tz = z / this.length;
    this.yaw = Math.atan2(-z, x);
    // A detailed opening with frame, projection and relief costs about 40 records.
    // Reserve space for decks, internal routes and the roof, then progressively share
    // connected wall and frame stock. Extremely tall wings use continuous ribbon windows.
    const count = edge.count ?? 0;
    this.tier = count > 650 ? 3 : count > 265 ? 2 : count > 135 ? 1 : 0;
    d.group(
      edge.id,
      "ExteriorWall",
      this.at(this.length / 2, this.height / 2, -p.wallThickness / 2),
      edge.parent,
    );
  }

  /** @param u - Station along AB.
   * @param y - Elevation relative to the finished floor.
   * @param n - Projection beyond the outer skin. A negative value is a recess.
   * @returns Wing-local point. Rotating tangent (x,z) through a quarter turn gives
   * (-z,x), so det(tangent,up,normal) is +1 even on rear and bevelled elevations. */
  at(u: number, y: number, n: number): V {
    const offset = n + this.p.wallThickness;
    return [
      this.edge.a[0] + u * this.tx - offset * this.tz,
      this.edge.floor * this.p.storeyHeight + y,
      this.edge.a[1] + u * this.tz + offset * this.tx,
    ];
  }

  /** @param parent - Owning assembly.
   * @param key - Stable member suffix. Repeated lengths of one section share a member.
   * @param type - Physical member class.
   * @param finish - Registered surface role.
   * @param center - Centre in wall coordinates, metres.
   * @param size - Full width, height, depth in metres.
   * @param solid - Include a persistent box contact in the prepared construction. */
  box(
    parent: string,
    key: string,
    type: Member,
    finish: Finish,
    center: V,
    size: V,
    solid = false,
  ): void {
    this.d.box(parent + "." + key, type, finish, this.at(...center), size, {
      parent,
      rotateY: this.yaw,
      solid,
    });
  }

  /** @param parent - Owning assembly.
   * @param key - Member suffix.
   * @param type - Member class.
   * @param finish - Surface role.
   * @param a - First endpoint in wall metres.
   * @param b - Last endpoint in wall metres.
   * @param width - Full section perpendicular to the line in its vertical plane.
   * @param depth - Full transverse section. The draft computes pitch after converting
   * both endpoints so that a descending rafter on a bevel has the correct world slope. */
  beam(
    parent: string,
    key: string,
    type: Member,
    finish: Finish,
    a: V,
    b: V,
    width: number,
    depth: number,
  ): void {
    this.d.beam(parent + "." + key, type, finish, this.at(...a), this.at(...b), width, depth, {
      parent,
    });
  }
}

/** Sorted rectangular aperture. Each unit owns the free pier share beside its cut. */
export interface Cut {
  /** Horizontal centre from A in metres. */
  readonly u: number;
  /** Full width of the hole in metres. */
  readonly width: number;
  /** Clear distance from a jamb to the edge of its allotted module. */
  readonly margin: number;
  /** Bottom above the walking surface. */
  readonly sill: number;
  /** Top above the walking surface. */
  readonly head: number;
  /** True only for the ground-level entrance. */
  readonly door: boolean;
}

/** @param wall - One straight run.
 * @returns Sorted, disjoint openings. Sweeping the union of blocked stations makes duplicate
 * stops harmless. Pitch is fitted afresh between stops so each room owns usable glazing. */
export function cuts(wall: Wall): Cut[] {
  const { p, edge, tier, length } = wall;
  const result: Cut[] = [];
  // Keep 40 mm wall each side of the partition end for a lining. A band of tower glass
  // can span internal divisions only when the plan supplies no physical contacts.
  const half = p.partitionThickness / 2 + 0.04;
  const blocked = (edge.contacts ?? []).map((u) => ({ lo: u - half, hi: u + half }));
  for (const [a, b] of edge.blocked ?? []) {
    blocked.push({ lo: Math.min(a, b), hi: Math.max(a, b) });
  }
  if (edge.entrance !== undefined && edge.floor === 0) {
    const u = edge.entrance;
    // The two open leaves park on the outside piers, each consuming half the clear width.
    const radius = p.doorWidth * (p.interior ? 1 : 0.5) + 0.18;
    blocked.push({ lo: u - radius, hi: u + radius });
    result.push({ u, width: p.doorWidth, margin: 0.18, sill: 0, head: 2.25, door: true });
  }
  // Blend punched apertures into curtain modules, down to a 60 mm shoe and 240 mm
  // head rail (220 mm slab plus a 20 mm joint). Smaller apertures leave an opaque
  // spandrel. Vertical and horizontal proportions vary independently of module density.
  const glass = p.curtainWall;
  const tall = Math.max(p.modern, p.scifi, p.gothic, p.haussmann);
  const sill = (0.99 - 0.36 * p.glazing - 0.21 * tall) * (1 - glass) + 0.06 * glass;
  // Reserve extra depth in the lintel for a hood mould when arch influence is high.
  const arch = p.ornament * Math.max(p.roman, p.gothic, p.artNouveau, p.russian);
  const head =
    wall.height - 0.02 - (0.56 - 0.25 * p.glazing - 0.2 * tall + 0.2 * arch) * (1 - glass);
  const ratio =
    (0.33 + 0.43 * p.glazing + 0.12 * Math.max(p.modern, p.constructivism)) * (1 - glass) + glass;
  // Increase clear span by combining modules in larger blocks. One curtain unit can still
  // contain many lights, independent of the number of separate holes in its supporting wall.
  const pitch = (4.95 - 2.3 * p.rhythm) * (1 + 0.3 * tier + 0.08 * tier * tier);
  /** @param lo - Start of free span.
   * @param hi - End of span. 0.90 m accommodates a 600 mm light and two 150 mm reveals. */
  function fill(lo: number, hi: number): void {
    const span = hi - lo;
    if (span < 0.9) return;
    const count = tier === 3 ? 1 : Math.max(1, Math.round(span / pitch)),
      step = span / count;
    const reveal = 0.15 - 0.117 * glass;
    const width = Math.min(step - 2 * reveal, Math.max(0.6, ratio * step));
    for (let i = 0; i < count; i++) {
      result.push({
        u: lo + step * (i + 0.5),
        width,
        margin: (step - width) / 2,
        sill,
        head,
        door: false,
      });
    }
  }
  // Retain a corner post at both ends even with maximum glass.
  let cursor = 0.09;
  for (const stop of blocked.sort((a, b) => a.lo - b.lo)) {
    fill(cursor, Math.min(length - 0.09, stop.lo));
    cursor = Math.max(cursor, stop.hi);
  }
  fill(cursor, length - 0.09);
  return result.sort((a, b) => a.u - b.u);
}
