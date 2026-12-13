import type { Point } from "../../apartments/massing";
import type { Draft, Finish, V } from "../../houses/draft";
import { deck } from "../interior/plan";
import type { Commercial } from "../parameters";

/** Actual construction classes for the pack manifest. Reuse the house vocabulary
 * for components with the same role, including stock shared by different styles. */
export const facadeTypes = [
  "ExteriorWall",
  "WallPier",
  "Spandrel",
  "Lintel",
  "ExteriorDoor",
  "DoorFrame",
  "DoorLeaf",
  "DoorHandle",
  "DoorHinge",
  "DoorPanel",
  "Window",
  "ShopWindow",
  "WindowPane",
  "WindowFrame",
  "WindowSill",
  "Mullion",
  "Transom",
  "BoardedWindow",
  "EntranceCanopy",
  "EntranceLamp",
  "CanopyStrut",
  "Column",
  "Capital",
  "ColumnBase",
  "Entablature",
  "Sign",
  "SignLetter",
  "Awning",
  "Valance",
  "WindowArch",
  "Keystone",
  "Tracery",
  "SunFin",
  "Pilaster",
  "StringCourse",
  "TimberBrace",
  "FacadeTruss",
  "SunScreen",
  "Louvre",
] as const;

/** Members emitted by the facade must be present in the prepared pack vocabulary. */
export type Member = (typeof facadeTypes)[number];

/** A directed edge on the finished inner perimeter of one floor. The floor plan and
 * the exterior share stations, even when the entire plan is subsequently rotated. */
export interface Wall {
  /** Unique semantic path within this construction. */ readonly id: string;
  /** Storey owning the wall. */ readonly parent: string;
  /** First station in plan metres, left when looking inward. */ readonly a: Point;
  /** Final station in the same X,Z frame as A. */ readonly b: Point;
  /** Grade is zero. */ readonly floor: number;
  /** Estimated three-metre bays on all levels and wings. */ readonly count: number;
  /** Partition centre stations from A in metres, duplicates allowed. */ readonly contacts: readonly number[];
  /** Street entrance centre on the ground floor in metres from A. */ readonly entrance?: number;
  /** Clear bridge entrance centre, without projecting trim on this wall. */ readonly passage?: number;
  /** Closed exterior only: preserve upper finish and apertures on faced stock. */
  readonly surfaceOnly?: true;
}

/** One cut in a rectangular wall panel, expressed in its station chart. */
export interface Opening {
  /** Door and bridge widths are prescribed by the circulation plan. */ readonly kind:
    | "door"
    | "link"
    | "window";
  /** Horizontal centre measured along AB. */ readonly u: number;
  /** Full span in metres. */ readonly width: number;
  /** Bottom above the walking surface. */ readonly sill: number;
  /** Top above the walking surface. */ readonly head: number;
  /** Space on each jamb allocated to the unit's trim. */ readonly margin: number;
  /** Number of structural lights within one wall opening. */ readonly bays: number;
}

/** Height of the independently checked clear doorway in metres. */
export const entryHead = 2.25;

/** Local orthonormal chart reused for the opening sweep, joinery and exterior relief. */
export class Elevation {
  /** Actual horizontal length AB before corner overlap. */ readonly length: number;
  /** Clear storey height below the upper slab. */ readonly height: number;
  /** Positive Y rotation from local +X towards world -Z, radians. */ readonly yaw: number;
  /** X direction cosine along the edge. */ private readonly x: number;
  /** Z direction cosine along the edge. */ private readonly z: number;
  /** A continuous curtain panel replaces separate rough openings at high counts. */ readonly compact: boolean;
  /** Economise on applied details before combining entire structural bays. */ readonly modular: boolean;

  /** A surface schedule applies only to upper, non-docking elevations.
   * Entrance thresholds and link reveals retain full depth at every level. */
  readonly skin: boolean;

  /** @param d - Transient stock owned by one construction request.
   * @param p - Admitted recipe, immutable across the three visual levels.
   * @param edge - Non-empty inner perimeter segment. Repeated vertices have no
   * well-defined outward normal and must be fixed by the massing operation. */
  constructor(
    readonly d: Draft,
    readonly p: Commercial,
    readonly edge: Wall,
  ) {
    const x = edge.b[0] - edge.a[0],
      z = edge.b[1] - edge.a[1];
    this.length = Math.hypot(x, z);
    if (!(this.length > 0)) throw new RangeError("Empty commercial wall");
    this.x = x / this.length;
    this.z = z / this.length;
    this.yaw = Math.atan2(-z, x);
    this.height = p.storeyHeight - deck;
    // A close-up bay with its own masonry, frame and small fittings costs roughly
    // 30 records. Reserve about half the SDK's 8192 records for circulation, roofs,
    // slabs and entrances. A shared casting and extrusion roughly halve that cost.
    // These construction choices depend on the whole building, never on camera LOD.
    this.modular = edge.count > 130;
    this.compact = edge.count > 280;
    this.skin =
      (edge.surfaceOnly === true || (d.level === 2 && this.modular)) &&
      edge.floor > 0 &&
      edge.passage === undefined;
    d.group(
      edge.id,
      "ExteriorWall",
      this.at(this.length / 2, this.height / 2, -p.wallThickness / 2),
      edge.parent,
    );
  }

  /** @param u - Metres along the interior edge.
   * @param y - Metres above this storey's finished floor.
   * @param n - Projection beyond the external skin. Negative values recess the stock.
   * @returns Asset point. A clockwise X,Z ring has its exterior to the left,
   * so the outward unit normal is (-z,x) and local X cross Y equals local Z. */
  at(u: number, y: number, n: number): V {
    const offset = this.p.wallThickness + n;
    return [
      this.edge.a[0] + u * this.x - offset * this.z,
      this.edge.floor * this.p.storeyHeight + y,
      this.edge.a[1] + u * this.z + offset * this.x,
    ];
  }

  /** @param parent - Assembly owning this section.
   * @param id - Full member path, also present in the Near construction.
   * @param type - Registered member class.
   * @param finish - Unchanged optical surface role.
   * @param center - Centre of the exposed face in station coordinates.
   * @param size - Stock extents. Thickness is intentionally omitted by this recipe.
   * An outward facing cut rectangle needs two triangles in place of twelve.
   * Separate sheets for each pier, light and sill preserve real optical holes. */
  sheet(parent: string, id: string, type: Member, finish: Finish, center: V, size: V): void {
    const [u, y, n] = center,
      w = size[0] / 2,
      h = size[1] / 2;
    this.d.face(
      id,
      type,
      finish,
      [-this.z, 0, this.x],
      [
        this.at(u - w, y - h, n),
        this.at(u + w, y - h, n),
        this.at(u + w, y + h, n),
        this.at(u - w, y + h, n),
      ],
      { parent },
    );
  }

  /** @param parent - Enclosing part, already planned in this draft.
   * @param key - Stable suffix under that part. A continuous feature may use several lengths.
   * @param type - Physical meaning of the stock.
   * @param finish - Material role, distinct from the geometry's identity.
   * @param center - Local station, height and projection in metres.
   * @param size - Full local extents in the same order.
   * @param solid - Retain as an oriented collision box at preparation. */
  box(
    parent: string,
    key: string,
    type: Member,
    finish: Finish,
    center: V,
    size: V,
    solid = false,
  ): void {
    const id = parent + "." + key;
    if (this.skin) {
      // Bring glass to the same plane as the surrounding wall so oblique views
      // cannot see daylight through a missing reveal. Keep applied bars and
      // projecting blades ordered with respect to both glass and each other.
      // The 12 mm shoulder in the arch sits between the bars and the trim.
      const n = type === "WindowPane" ? 0 : type === "WindowFrame" ? 0.006 : 0.018 + size[2] * 0.05;
      this.sheet(parent, id, type, finish, [center[0], center[1], n], size);
      return;
    }
    if (this.compact && this.d.level === 1 && this.edge.floor > 0 && type === "WindowFrame") {
      // Medium still shows a full masonry recess and glass thickness. Only
      // the outward plane of the fine curtain grid is visible from the street.
      this.sheet(parent, id, type, finish, [center[0], center[1], center[2] + size[2] / 2], size);
      return;
    }
    this.d.box(id, type, finish, this.at(...center), size, {
      parent,
      rotateY: this.yaw,
      solid,
    });
  }

  /** @param parent - Semantic owner.
   * @param key - Feature suffix independent of visual level.
   * @param type - Registered class of the material length.
   * @param finish - Appearance and substance role.
   * @param from - First local endpoint.
   * @param to - Final local endpoint.
   * @param width - Section width normal to the centreline in the vertical plane.
   * @param depth - Horizontal section thickness, metres. Transform endpoints first
   * so the draft can resolve pitch and yaw even for a diagonal on a bevel. */
  beam(
    parent: string,
    key: string,
    type: Member,
    finish: Finish,
    from: V,
    to: V,
    width: number,
    depth: number,
  ): void {
    if (this.skin) {
      // Only flat diagonal ties and repairs survive at this level. Offset AB
      // sideways by half a section using its unit normal in the station chart.
      const x = to[0] - from[0],
        y = to[1] - from[1],
        scale = width / (2 * Math.hypot(x, y));
      const a = -y * scale,
        b = x * scale,
        n = 0.072;
      this.d.face(
        parent + "." + key,
        type,
        finish,
        [-this.z, 0, this.x],
        [
          this.at(from[0] + a, from[1] + b, n),
          this.at(to[0] + a, to[1] + b, n),
          this.at(to[0] - a, to[1] - b, n),
          this.at(from[0] - a, from[1] - b, n),
        ],
        { parent },
      );
      return;
    }
    this.d.beam(parent + "." + key, type, finish, this.at(...from), this.at(...to), width, depth, {
      parent,
    });
  }
}

/** @param wall - A single storey in the wall chart.
 * @returns Ordered disjoint cuts. All stations, including blocked intervals, are
 * recomputed from the same immutable plan for Near, Medium and Far. */
export function openings(wall: Elevation): Opening[] {
  const { p, edge, length, compact, modular } = wall;
  const result: Opening[] = [];
  // Keep 40 mm of lining beyond each partition end. Sorting and a moving maximum
  // effectively union coincident, overlapping and even out-of-bounds intervals.
  const half = p.partitionThickness / 2 + 0.04;
  const stops = edge.contacts.map((u) => ({ lo: u - half, hi: u + half }));
  const u = edge.entrance ?? edge.passage;
  if (u !== undefined) {
    if (edge.entrance !== undefined && (edge.passage !== undefined || edge.floor !== 0))
      throw new RangeError("Conflicting commercial entrances");
    const r = p.doorWidth / 2;
    // A 160 mm reserve takes a jamb and its trim. Reject a partition only when
    // the physical end enters the clearance, not when two decorative margins meet.
    if (
      Math.min(u, length - u) < r + 0.16 ||
      edge.contacts.some((v) => Math.abs(v - u) < r + p.partitionThickness / 2)
    )
      throw new RangeError("Blocked commercial entrance");
    stops.push({ lo: u - r - 0.16, hi: u + r + 0.16 });
    result.push({
      kind: edge.passage !== undefined ? "link" : "door",
      u,
      width: p.doorWidth,
      sill: 0,
      head: entryHead,
      margin: 0.16,
      bays: 1,
    });
  }

  // Display glazing and continuous curtain panels lower their sills independently.
  // Their union leaves 70 mm above the pavement at full strength. A fully opaque
  // panel is useful for exhibition rooms even under a transparent retail podium.
  const display = edge.floor === 0 ? p.storefront : 0;
  const ribbon =
    p.windowStyle === "ribbon" ||
    (p.windowStyle === "auto" && Math.max(p.streamline, p.constructivism) > 0.6);
  const continuity = p.windowStyle === "punched" ? 0 : p.curtainWall;
  const open = 1 - (1 - continuity) * (1 - display);
  if (p.glazing === 0 && open === 0) return result;
  const opaque = 1 - open;
  const sill = 0.07 + opaque * (1.06 - 0.57 * p.glazing);
  const head = wall.height - 0.1 - opaque * (0.62 - 0.43 * p.glazing);
  const fraction = 1 - opaque * (0.84 - 0.65 * p.glazing);
  // Typical pitches vary from 2.4 m to 4.8 m. Wider precast panels leave room
  // in the metadata budget for return walls, links and independently labelled doors.
  const pitch = 4.8 - 2.4 * p.rhythm;
  const grouped = compact || ribbon || continuity > 0.72;
  /** @param lo - First free station.
   * @param hi - Last free station. A 900 mm minimum admits a 540 mm light with
   * two 180 mm reveals. Shorter slivers stay as masonry, including at corners. */
  function fill(lo: number, hi: number): void {
    const span = hi - lo;
    if (span < 0.9) return;
    const bays = Math.max(1, Math.round(span / pitch));
    const n = grouped ? 1 : modular ? Math.ceil(bays / 2) : bays;
    const step = span / n;
    // One shared ribbon occupies N full pitches less the two outer half-piers.
    // Intermediate opaque strips move into its fitted frame, never into the glass
    // contact. Even a short cut gets enough room for the glazing rebate.
    const unit = span / bays;
    const margin = Math.min(
      (step - 0.54) / 2,
      Math.max(0.045 + 0.095 * opaque, (unit * (1 - fraction)) / 2),
    );
    for (let i = 0; i < n; i++)
      result.push({
        kind: "window",
        u: lo + (i + 0.5) * step,
        width: step - 2 * margin,
        margin,
        sill,
        head,
        bays: grouped ? bays : 1,
      });
  }
  // A narrow fixed corner post protects opposing reveals when the two wall
  // thicknesses overlap on a bevel. The pier itself extends beyond the inner edge.
  const end = length - 0.1;
  let cursor = 0.1;
  for (const { lo, hi } of stops.sort((a, b) => a.lo - b.lo)) {
    fill(cursor, Math.min(lo, end));
    cursor = Math.max(cursor, hi);
  }
  fill(cursor, end);
  return result.sort((a, b) => a.u - b.u);
}
