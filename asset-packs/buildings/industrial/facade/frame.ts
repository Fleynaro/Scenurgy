import { ContractFault } from "@scenurgy/contracts";
import { staffDoorWidth, staffDoorX } from "./controls";
import type { Draft, Finish, V } from "../../houses/draft";
import type { Hall, Point } from "../plan";
import type { Industrial } from "../parameters";

/** Existing building vocabulary plus industrial assemblies. Each occurrence has
 * an independent address even where two members share a finish and GPU draw. */
export const facadeTypes = [
  "ExteriorWall",
  "WallPier",
  "Spandrel",
  "Lintel",
  "Column",
  "ColumnBase",
  "TieBeam",
  "TimberBrace",
  "CrossBrace",
  "GussetPlate",
  "Rivet",
  "StringCourse",
  "CladdingCourse",
  "Pilaster",
  "Window",
  "WindowFrame",
  "WindowPane",
  "WindowSill",
  "WindowCasing",
  "Mullion",
  "Transom",
  "Tracery",
  "Keystone",
  "SunFin",
  "BoardedWindow",
  "LightStrip",
  "ExteriorDoor",
  "DoorFrame",
  "DoorLeaf",
  "DoorPanel",
  "DoorHandle",
  "DoorHinge",
  "LoadingGate",
  "GateTrack",
  "ShutterDrum",
  "ShutterSlat",
  "Bollard",
  "WarningStripe",
  "EntranceCanopy",
  "EntranceLamp",
  "Corbel",
  "LoadingDock",
  "DockRamp",
  "DockBumper",
  "Handrail",
  "Baluster",
  "Deck",
] as const;

/** A semantic ID cannot silently introduce a vocabulary entry by misspelling. */
type Member = (typeof facadeTypes)[number];

/** One oriented wall, shared by all storeys. Distances in this chart are metres.
 * The continuous inner line is A→B, parallel to positive u. Local depth n = 0
 * is the EXTERIOR finish, negative values are recesses in the wall. */
export class Elevation {
  /** Stable wall assembly under its hall. */
  readonly id: string;
  /** Clear plan length before allowance for bonded outside corners. */
  readonly length: number;
  /** Clockwise polygon gives outward normal (-tz, tx) in plan. */
  private readonly tx: number;
  /** Z component of the unit tangent. */
  private readonly tz: number;
  /** Rotate stock about Y after any local pitch, in right-handed radians. */
  private readonly yaw: number;
  /** Wall stock starts at the walking plane. Roof stock starts at this upper datum. */
  readonly height: number;
  /** Effective width of each post in this elevation. Tiny corner facets can fit one post only. */
  readonly post: number;
  /** Recipe size class, independent of visual LOD. Reduces secondary lights before main openings. */
  readonly tier: number;
  /** Projection beyond the inner line at A needed to meet the previous outer wall. */
  readonly start: number;
  /** Corresponding extension at B. */
  readonly end: number;
  /** Structural material of the frame. The skin has a separate material assignment. */
  readonly frame: Finish;

  /** @param d - One request-local stock schedule.
   * @param hall - Fitted dimensions and protected opening locations.
   * @param index - Directed edge number in the common clockwise ring.
   * @param a - Inner endpoint in absolute site coordinates (X,Z).
   * @param b - Next endpoint in the same ring. */
  constructor(
    readonly d: Draft,
    readonly hall: Hall,
    readonly index: number,
    private readonly a: Point,
    b: Point,
  ) {
    const { p, ring } = hall;
    const x = b[0] - a[0],
      z = b[1] - a[1];
    this.length = Math.hypot(x, z);
    if (!(this.length > 0)) throw new RangeError("Empty industrial wall");
    this.tx = x / this.length;
    this.tz = z / this.length;
    this.yaw = Math.atan2(-z, x);
    this.height = p.floors * p.storeyHeight;
    this.id = hall.id + ".wall" + String(index);
    this.post = Math.min(this.length, p.columnSize);
    this.frame =
      Math.max(p.medieval, p.vernacular) > 0.45
        ? "beam"
        : Math.max(p.brutalist, p.soviet) > 0.55
          ? "stone"
          : "panel";

    // Budget for the whole installation, including small corner faces. Detailed steel
    // sashes cost ~80 records per bay, three-light windows ~40 and ribbons ~20.
    // Switch physical module spacing once per recipe, never when changing residency.
    const work = p.floors * p.bodies * (ring.length - 4 + (2 * (p.width + p.depth)) / p.bayPitch);
    this.tier = work > 180 ? 3 : work > 74 ? 2 : work > 35 ? 1 : 0;

    // The outside lines meet t tan(turn/2) beyond each endpoint. The identity
    // tan(turn/2)=|cross|/(1+dot) avoids inverse trig and is zero on a straight
    // joint. All admitted corners are strictly convex with turn at most 90°.
    const before = ring[(index + ring.length - 1) % ring.length];
    const after = ring[(index + 2) % ring.length];
    if (!before || !after) throw new RangeError("Incomplete industrial wall ring");
    /** @param dx - X component of neighbouring tangent, along the ring.
     * @param dz - Z component in metres. @returns Outer half-joint length. */
    const joint = (dx: number, dz: number) =>
      (p.wallThickness * Math.abs(this.tx * dz - this.tz * dx)) /
      (Math.hypot(dx, dz) + this.tx * dx + this.tz * dz);
    this.start = joint(a[0] - before[0], a[1] - before[1]);
    this.end = joint(after[0] - b[0], after[1] - b[1]);
    d.group(
      this.id,
      "ExteriorWall",
      this.at(this.length / 2, this.height / 2, -p.wallThickness / 2),
      hall.id,
    );
  }

  /** @param u - Station from A.
   * @param y - Absolute altitude from grade.
   * @param n - Projection outside the wall.
   * @returns Site point in a proper orthogonal frame: tangent × up = normal. */
  at(u: number, y: number, n: number): V {
    const offset = n + this.hall.p.wallThickness;
    return [
      this.a[0] + u * this.tx - offset * this.tz,
      y,
      this.a[1] + u * this.tz + offset * this.tx,
    ];
  }

  /** @param parent - Owning assembly.
   * @param key - Address within that assembly.
   * @param type - Semantic role of the stock.
   * @param finish - Independent surface binding.
   * @param center - Local (u,y,n) centre.
   * @param size - Full extents in the same axes.
   * @param solid - Add a persistent box contact in the reference survey.
   * @param pitch - Tilt about local u before yaw, radians. */
  box(
    parent: string,
    key: string,
    type: Member,
    finish: Finish,
    center: V,
    size: V,
    solid = false,
    pitch = 0,
  ): void {
    // Thin sash bars have no contact shape. Flatten their visible faces
    // progressively: horizontal members first in large jobs, then all bars
    // at Far. Every pane, missing light and frame slot remains in situ.
    const sash = type === "WindowFrame" || type === "Transom" || type === "Mullion";
    if (
      sash &&
      !solid &&
      (this.d.level === 2 || (this.d.level === 1 && this.tier >= 2 && size[0] > size[1]))
    ) {
      const x = center[0],
        y = center[1],
        n = center[2] + size[2] / 2;
      const a = size[0] / 2,
        b = size[1] / 2;
      this.face(parent, key, type, finish, [
        [x - a, y - b, n],
        [x + a, y - b, n],
        [x + a, y + b, n],
        [x - a, y + b, n],
      ]);
      return;
    }
    this.d.box(parent + "." + key, type, finish, this.at(...center), size, {
      parent,
      solid,
      rotateY: this.yaw,
      rotateX: pitch,
    });
  }

  /** @param parent - Assembly owning this section.
   * @param key - Member address.
   * @param type - Physical role.
   * @param finish - Independent surface binding.
   * @param from - First endpoint (u,y,n).
   * @param to - Last endpoint (u,y,n).
   * @param section - Section height in the vertical plane, metres.
   * @param depth - Horizontal section thickness, metres.
   * @param solid - Structural contact for exposed braces and handrails. */
  line(
    parent: string,
    key: string,
    type: Member,
    finish: Finish,
    from: V,
    to: V,
    section: number,
    depth = section,
    solid = false,
  ): void {
    this.d.beam(
      parent + "." + key,
      type,
      finish,
      this.at(...from),
      this.at(...to),
      section,
      depth,
      { parent, solid },
    );
  }

  /** @param parent - Owning assembly.
   * @param key - Surface address.
   * @param type - Registered function of the face.
   * @param finish - Independent surface binding.
   * @param points - Ordered, convex patch in local metres.
   * @param normal - Direction into the visible half-space, in the same chart.
   * Translation cancels for the direction. Draft.face computes exact winding. */
  face(
    parent: string,
    key: string,
    type: Member,
    finish: Finish,
    points: readonly V[],
    normal: V = [0, 0, 1],
  ): void {
    const [u, y, n] = normal;
    this.d.face(
      parent + "." + key,
      type,
      finish,
      [u * this.tx - n * this.tz, y, u * this.tz + n * this.tx],
      points.map((q) => this.at(...q)),
      { parent },
    );
  }
}

/** Opening reserved before secondary window spacing. */
export interface Access {
  /** Zero-based floor reached by the route. */ readonly floor: number;
  /** Bridge portals have no leaf. */ readonly kind: "gate" | "door" | "link";
  /** Clear centre measured along the directed edge. */ readonly u: number;
  /** Distance between the jambs. */ readonly width: number;
  /** The pedestrian/vehicle entry and all links are always unobstructed. */ readonly open: boolean;
  /** A ramp leads from this sill to a raised loading apron. */ readonly dock: boolean;
  /** Stable personnel identifier, independent of neighboring window indices. */
  readonly staff?: true;
}

/** Distance between neighbouring structural posts allocated to one opening or infill module. */
export interface Bay {
  /** Clear lower station after allowing for the half-post. */ readonly lo: number;
  /** Clear upper station before the next half-post. */ readonly hi: number;
  /** Optional reserved opening on precisely one storey. */ readonly access?: Access;
}

/** @param p - Immutable dimensions and requested door roles.
 * @param run - Span remaining on either side of the principal entrance, metres.
 * @param post - Width of each structural post.
 * @returns Clear auxiliary lane width. Fit an integer number without reducing a
 * vehicle lane below 2.4 m. A pedestrian loading door needs only 1.5 m. */
function secondaryWidth(p: Industrial, run: number, post: number): number {
  const count = Math.ceil(Math.max(p.gates - 1, p.docks) / 2);
  // Each neighbouring portal requires a common post plus 200 mm of track and
  // guard space on either side. A short frontage can admit fewer secondary bays.
  const minimum = p.gates > 1 ? 2.4 : 1.5;
  const fit = Math.min(count, Math.floor(run / (minimum + post + 0.4)));
  return fit > 0 ? Math.min(p.gates > 1 ? p.gateWidth : 2.2, run / fit - post - 0.4) : 0;
}

/** @param e - One elevation in a convex ring.
 * @returns Ordered, disjoint clear bays. Front and lateral openings stay
 * centred on the shared plan axes at all sizes, corner cuts and yaw angles.
 * Station boundaries denote post centrelines until the final half-width inset. */
export function bays(e: Elevation): Bay[] {
  const { hall: h, length, index, post, tier } = e,
    { p } = h;
  const result: Bay[] = [];
  const half = post / 2;
  // A narrow curved facet can consist solely of a bonded joint.
  if (length <= post + 0.04) return result;
  /** @param lo - First post centre.
   * @param hi - Next post centre.
   * @param access - Reserved gate, bridge or door where applicable. */
  function append(lo: number, hi: number, access?: Access): void {
    result.push({ lo: lo + half, hi: hi - half, ...(access ? { access } : {}) });
  }
  /** @param lo - Start of unclaimed space.
   * @param hi - End of unclaimed space. On large campuses the repeated
   * bays share ribbon windows. The main steel frame retains its own depth. */
  function divide(lo: number, hi: number): void {
    const pitch = p.bayPitch * (tier === 2 ? 1.6 : 1);
    const count = tier === 3 ? 1 : Math.max(1, Math.round((hi - lo) / pitch));
    for (let j = 0; j < count; j++)
      append(lo + ((hi - lo) * j) / count, lo + ((hi - lo) * (j + 1)) / count);
  }

  // Each quadrant has the same number of edges. Only its axial facet
  // meets the bridge at a right angle, even on the oval and rounded plans.
  const quarter = h.ring.length / 4;
  const link = (index === quarter && h.right) || (index === 3 * quarter && h.left);
  if (index !== 0 && !link) {
    divide(0, length);
    return result;
  }
  const mid = length / 2;
  const kind = link ? "link" : p.gates > 0 ? "gate" : "door";
  const width = link ? 2.2 : kind === "gate" ? Math.min(p.gateWidth, length - post - 0.4) : 1.6;
  const main: Access = {
    u: mid,
    width,
    kind,
    open: true,
    dock: false,
    floor: link ? h.linkFloor : 0,
  };
  const radius = (width + post + 0.4) / 2;
  const extra = link ? 0 : secondaryWidth(p, mid - radius, post);
  // Pack secondary bays alternately right/left. A short remnant cannot carry
  // another post and 600 mm of wall, so give it to the outermost reveal.
  const pitch = extra + post + 0.4;
  const sides: Bay[][] = [];
  let left = mid - radius,
    right = mid + radius;
  for (const sign of [-1, 1]) {
    const side: Bay[] = [];
    const wanted = Math.max(p.gates - 1, p.docks);
    const count =
      extra > 0
        ? Math.min(
            Math.floor((mid - radius + 1e-8) / pitch),
            sign > 0 ? Math.ceil(wanted / 2) : Math.floor(wanted / 2),
          )
        : 0;
    const limit = mid + sign * (radius + pitch * count);
    const remnant = mid - radius - pitch * count;
    const merge = remnant < post + 0.6;
    if (!merge) divide(sign > 0 ? limit : 0, sign > 0 ? length : limit);
    for (let i = 0; i < count; i++) {
      const ordinal = 2 * i + (sign > 0 ? 1 : 2);
      const center = mid + sign * (radius + (i + 0.5) * pitch);
      const gate = ordinal < p.gates;
      const dock = ordinal <= p.docks;
      const open = !gate || e.d.random(e.id + ".opening" + String(ordinal)) < p.openGates;
      const widen = merge && i === count - 1 ? remnant : 0;
      side.push({
        lo: center - extra / 2 - 0.2 - (sign < 0 ? widen : 0),
        hi: center + extra / 2 + 0.2 + (sign > 0 ? widen : 0),
        access: { kind: gate ? "gate" : "door", u: center, width: extra, open, dock, floor: 0 },
      });
    }
    if (merge && !count) {
      if (sign < 0) left = 0;
      else right = length;
    }
    sides.push(side);
  }
  append(left, right, main);
  result.push(...sides.flat());
  const ordered = result.sort((a, b) => a.lo - b.lo);
  if (p.staffEntry && p.staffEntry !== "none" && index === 0) {
    const u = mid + staffDoorX(length, p.staffEntry);
    // Replace a real infill bay, leaving both existing columns and their full
    // structural stock. Do not steal a lane or renumber a vehicle opening.
    // 220 mm beyond each jamb houses the frame/handle and retained pier.
    const allowance = staffDoorWidth / 2 + 0.22;
    const j = ordered.findIndex((b) => !b.access && b.lo <= u - allowance && b.hi >= u + allowance);
    const bay = ordered[j];
    if (!bay)
      throw new ContractFault(
        "InvalidAsset", "/industrial/staffEntry",
        "No unobstructed front bay accommodates the separate staff door",
      );
    ordered[j] = {
      ...bay,
      access: { u, width: staffDoorWidth, floor: 0, kind: "door", open: true, dock: false, staff: true },
    };
  }
  return ordered;
}
