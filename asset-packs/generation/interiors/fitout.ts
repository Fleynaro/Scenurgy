import type { Area, Context, Need, PageInput, Pin, Values, XZ } from "../contracts";
import { dice, pointInPolygon } from "../core";
import {
  distance,
  fail,
  indoorLimits,
  InteriorFault,
  overlap,
  points,
  rectangle,
  within,
  xz,
  type Chamber,
  type Poly,
} from "./geometry";
import { candidates, couldHost } from "./regions";
import { detour } from "./walk";
import { surveyUnit, type Unit } from "./stock";

export interface Occupant {
  unit: Unit;
  point: XZ;
  bearing: number;
  id: string;
  source: string;
  footprint: Poly;
  elevation: number;
}

/** @param room - A convex room with all hard portals already cut.
 * @returns Alternative walkable fans. Every occupied site must leave
 * at least one *common* fan connecting all portals. Testing individual
 * doors independently would miss two pieces together blocking a route. */
function clearance(room: Chamber) {
  const candidates: Poly[][] = [];
  for (const radius of [0, 0.18, 0.32]) {
    for (let i = 0; i < (radius ? 8 : 1); i++) {
      const p = {
        x: room.point.x + Math.cos((i * Math.PI) / 4) * radius * room.cell.width,
        z: room.point.z + Math.sin((i * Math.PI) / 4) * radius * room.cell.depth,
      };
      if (!within(room.cell.outline, p, 1.12)) continue;
      const lanes = [rectangle(p, 0, 1.24, 1.24)];
      for (const port of room.cell.ports) {
        const q = xz(port.at);
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        lanes.push(
          rectangle({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }, yaw, 1.22, distance(p, q) + 0.4),
        );
        // Reserve the inward approach as well, even for a sharp turn after
        // an opening. Native door panels are generated in their open state.
        lanes.push(rectangle(q, Math.PI / 2 - port.yaw, port.width + 0.2, 2.6));
      }
      candidates.push(lanes);
    }
  }
  return candidates;
}

function pinNeed(pin: Pin): Need {
  if (!pin.need) fail(pin.id, "Object pin is missing a class", "invalid");
  if (pin.yaw !== undefined && pin.need.yaw !== undefined && pin.yaw !== pin.need.yaw)
    fail(pin.id, "Pin and native yaw disagree");
  const params: Record<string, Values[string]> = { ...pin.need.params };
  for (const k of ["width", "height", "depth"] as const) {
    if (pin[k] === undefined) continue;
    if (params[k] !== undefined && params[k] !== pin[k])
      fail(pin.id, "Pin and native " + k + " disagree");
    params[k] = pin[k];
  }
  return {
    ...pin.need,
    params,
    ...(pin.yaw === undefined ? {} : { yaw: pin.yaw }),
    context: { ...pin.context, ...pin.need.context },
  };
}

/** @param footprint - Rotated horizontal extent. @param area - Optional
 * room-independent context/quantity region. @returns False also when an
 * edge straddles a re-entrant notch with all corners in the region. */
function insideRegion(footprint: Poly, area: Area) {
  const rect = points(footprint);
  if (!rect.every((p) => pointInPolygon(p, area.points))) return false;
  const turn = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  for (const [i, p] of area.points.entries()) {
    const q = area.points[(i + 1) % area.points.length];
    if (!q || within(footprint, p, 0.00001)) return false;
    for (const [j, a] of rect.entries()) {
      const b = rect[(j + 1) % rect.length];
      if (!b || (turn(a, b, p) * turn(a, b, q) < 0 && turn(p, q, a) * turn(p, q, b) < 0))
        return false;
    }
  }
  return true;
}

/** One room's occupancy lives only for the admission pass. SAT sees rotated
 * furniture and compound supports rather than an arbitrary occupancy grid. */
class Floor {
  readonly contents: Occupant[] = [];
  private paths: Poly[][];
  constructor(readonly room: Chamber) {
    this.paths = clearance(room);
  }
  accept(item: Occupant, area?: Area, hard = false) {
    const { footprint, unit } = item;
    const { cell } = this.room;
    if (
      unit.main.height + (unit.support?.height ?? 0) > cell.height - 0.48 ||
      !points(footprint).every((p) =>
        within(cell.outline, p, this.room.kind === "cave" ? 0.94 : 0.37),
      ) ||
      (area && area !== this.room.area && !insideRegion(footprint, area)) ||
      this.contents.some((s) => overlap(s.footprint, footprint))
    )
      return false;
    const remaining = this.paths.filter((path) => !path.some((lane) => overlap(lane, footprint)));
    if (!remaining.length && hard) {
      const route = detour(this.room, [...this.contents.map((o) => o.footprint), footprint]);
      if (route) remaining.push(route);
    }
    if (!remaining.length) return false;
    this.paths = remaining;
    this.contents.push(item);
    return true;
  }

  /** Wall slots face inward. Later Halton-like irrational strides fill
   * remaining island space without bias to the first polygon corner. */
  candidate(k: number, host: Unit["main"], phase: number) {
    const { cell, point } = this.room;
    if (k < cell.outline.length * 3) {
      const n = cell.outline.length;
      const i = (Math.floor(phase * n) + k) % n;
      const a = cell.outline[i],
        b = cell.outline[(i + 1) % n];
      if (!a || !b) throw Error("Missing room edge");
      const theta = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const t = Math.floor(k / n) === 0 ? 0.5 : Math.floor(k / n) === 1 ? 0.25 : 0.75;
      const d = (this.room.kind === "cave" ? 1.08 : 0.51) + host.depth / 2;
      return {
        point: {
          x: a[0] + t * (b[0] - a[0]) - Math.sin(theta) * d,
          z: a[1] + t * (b[1] - a[1]) + Math.cos(theta) * d,
        },
        yaw: -theta,
      };
    }
    return {
      point: {
        x: point.x + (((k * 0.754877666 + phase) % 1) - 0.5) * cell.width,
        z: point.z + (((k * 0.569840291 + phase) % 1) - 0.5) * cell.depth,
      },
      yaw: this.room.yaw + ((k % 4) * Math.PI) / 2,
    };
  }
}

/** @param job - Same resolver and context projection as the exterior.
 * @param rooms - Connected shells. @returns Pinned, quota then optional
 * occupants. Requested items cannot be displaced by automatic decorations. */
export async function furnish(job: PageInput, rooms: readonly Chamber[]) {
  const floors = rooms.map((r) => new Floor(r));
  let count = 0;
  async function place(
    f: Floor,
    id: string,
    source: string,
    need: Need,
    pin?: Pin,
    area?: Area,
    soft = false,
    constrained: readonly XZ[] = [],
  ) {
    job.signal?.throwIfAborted();
    const { room } = f;
    // Inherit the room's own axis overrides, then apply scopes at the actual
    // placement. Distinct global defaults must not erase parent zeroes.
    const parent: Context = { ...room.context, ...area?.context };
    const contextFor = (p: XZ): Context => ({
      ...job.contextAt(p, room.floor, parent),
      ...need.context,
    });
    const firstContext = pin ? contextFor(pin.at) : { ...parent, ...need.context };
    const first = await surveyUnit(job, id, need, firstContext, source);
    const cost = first.support ? 2 : 1;
    if (count + cost > indoorLimits.objects) {
      if (soft) return false;
      fail(source, "Interior object limit reached", "budget");
    }
    const survey = first.support ?? first.main;
    const phase = dice(job.map.seed, id);
    for (let k = 0; k < (pin ? 1 : indoorLimits.candidates); k++) {
      const scoped = k % 2 === 1 ? constrained[Math.floor(k / 2)] : undefined;
      const spot = pin
        ? { point: pin.at, yaw: pin.yaw ?? 0 }
        : scoped
          ? { point: scoped, yaw: room.yaw }
          : f.candidate(k, survey, phase);
      if (area && area !== room.area && !pointInPolygon(spot.point, area.points)) continue;
      const actual = pin ? firstContext : contextFor(spot.point);
      const same =
        Object.keys(actual).length === Object.keys(firstContext).length &&
        Object.entries(actual).every(([k, v]) => firstContext[k] === v);
      const unit = same ? first : await surveyUnit(job, id, need, actual, source);
      const host = unit.support ?? unit.main;
      const bearing = need.yaw ?? spot.yaw;
      const footprint = rectangle(
        spot.point,
        bearing - (host.asset.frontYaw ?? 0),
        host.width,
        host.depth,
      );
      if (
        f.accept(
          { id, source, unit, bearing, footprint, point: spot.point, elevation: room.cell.at[1] },
          area,
          !soft,
        )
      ) {
        count += cost;
        return true;
      }
    }
    return false;
  }

  for (const f of floors)
    for (const pin of f.room.pins) {
      if (!(await place(f, "item/" + pin.id, pin.id, pinNeed(pin), pin)))
        fail(pin.id, "Object obstructs a wall, doorway, required aisle or another item");
    }
  for (const area of [...job.map.features].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  )) {
    if (area.kind !== "area" || !area.required?.length) continue;
    const centres = area.role === "context" ? candidates(area, job.map.seed) : [];
    const available = floors.filter(
      (f) => area === f.room.area || (area.role === "context" && couldHost(f.room, area, centres)),
    );
    for (const need of area.required)
      for (let i = 0; i < (need.count ?? 1); i++) {
        const id = "item/" + area.id + "/" + need.id + "/" + String(i);
        let ok = false;
        for (const f of available)
          if (await place(f, id, area.id, need, undefined, area, false, centres)) {
            ok = true;
            break;
          }
        if (!ok)
          fail(
            area.id,
            "No clear measured position for " + need.classId + " (" + need.id + ") in this region",
            "budget",
          );
      }
  }
  // Use coherent activity groups, not one fixed furnishing for a preset name.
  // A small area near a portal can legitimately have no spare wall slot.
  for (const f of floors) {
    const r = f.room;
    if (r.kind === "landing" || r.kind === "entry" || r.kind === "cave") continue;
    const density = r.context.density ?? 0.65;
    const target = Math.min(8, Math.ceil((r.cell.width * r.cell.depth * density) / 13));
    const traditional = r.context.era === "medieval";
    const groups = [
      ["sofa", "coffee-table", "armchair", "bookcase", "potted-plant", "indoor-bench"],
      ["bed", "nightstand", "wardrobe", "armchair", "potted-plant", "dresser"],
      [
        traditional ? "teapot" : "kettle",
        "chair",
        "chair",
        "bookcase",
        "indoor-bench",
        "sideboard",
      ],
      [
        traditional ? "oil-lamp" : "laptop",
        "chair",
        "writing-desk",
        "bookcase",
        "stool",
        "potted-plant",
      ],
    ];
    const group = groups[Math.floor(dice(job.map.seed, "function/" + r.id) * groups.length)];
    if (!group) continue;
    for (let i = 0; i < target && f.contents.length < target && count < indoorLimits.objects; i++) {
      const classId = group[i % group.length];
      if (!classId) continue;
      try {
        await place(
          f,
          "infill/" + r.id + "/" + String(i),
          r.source,
          { classId },
          undefined,
          undefined,
          true,
        );
      } catch (e) {
        // A custom registry may not offer an optional class. Never swallow
        // cancelled, invalid or broken native construction.
        if (!(e instanceof InteriorFault) || !["unsupported", "conflict"].includes(e.issue.code))
          throw e;
      }
    }
  }
  return floors.flatMap((f) => f.contents);
}
