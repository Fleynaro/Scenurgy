import type { Cell, Socket } from "@scenurgy/levels-pack";
import type { Area, Context, Line, PageInput, Pin, XZ } from "../contracts";
import { boundsOf, dice } from "../core";
import { finish, profile } from "./finish";
import {
  cut,
  distance,
  EPS,
  fail,
  floorY,
  indoorLimits,
  points,
  rectangle,
  within,
  type Chamber,
  type Poly,
} from "./geometry";
import { partition, joinPartitions } from "./partition";
import { candidates, couldHost } from "./regions";
import { inferThreshold } from "./threshold";
import { branches, Connections } from "./passages";

interface Site {
  source: string;
  point: XZ;
  floor: number;
  kind: Chamber["kind"];
  context?: Context | undefined;
  yaw?: number | undefined;
  width?: number | undefined;
  depth?: number | undefined;
  height?: number | undefined;
  area?: Area;
  outline?: Poly;
}

/** @param area - Admitted envelope in metres.
 * @returns An anchored convex native cell, never its bounding rectangle. */
function authored(area: Area, vertices: readonly XZ[]): Site {
  const outline: Poly = vertices.map((p) => [p.x, p.z]);
  const center = outline.reduce<XZ>(
    (s, [x, z]) => ({ x: s.x + x / outline.length, z: s.z + z / outline.length }),
    { x: 0, z: 0 },
  );
  const { min, max } = boundsOf(points(outline));
  return {
    source: area.id,
    area,
    kind: area.role === "cave" ? "cave" : "room",
    context: area.context,
    floor: area.floor ?? 0,
    point: center,
    outline,
    width: max.x - min.x,
    depth: max.z - min.z,
  };
}

/** Standalone bounded assembly; no search over historical semantic rules.
 * Hard geometry is installed before seeded infill. The graph is an internal
 * consequence of positions, not an extra relationship vocabulary. */
export class InteriorLayout {
  readonly rooms: Chamber[] = [];
  readonly connection: Connections;
  constructor(private readonly job: PageInput) {
    this.connection = new Connections(job, this.rooms);
  }

  /** @param site - Candidate floor position and geometric controls.
   * @returns Uncommitted shell. IDs stay short enough for nested SDK parts. */
  private room(site: Site): Chamber {
    const { source, point, kind, floor, yaw = 0, width = 11, depth = 10, height = 3.75 } = site;
    const context = this.job.contextAt(point, floor, site.context);
    const id = "r" + String(this.rooms.length);
    if (width < 3 || depth < 3 || width > 52 || depth > 52 || height < 2.7 || height > 4.35)
      fail(source, "Room footprint must be 3–52 m per side, height 2.7–4.35 m", "unsupported");
    const outline = site.outline ?? rectangle(point, yaw, width, depth);
    if (!within(outline, point, 1.15)) fail(source, "Room has insufficient interior clearance");
    const cell: Cell = {
      id,
      width,
      height,
      depth,
      shape: "box",
      at: [point.x, floorY(floor), point.z],
      finish: finish(context, kind === "cave"),
      ports: [],
      outline,
    };
    return {
      id,
      kind,
      point,
      source,
      cell,
      pins: [],
      markers: [],
      adjacent: [],
      context,
      yaw,
      floor,
      ...(site.area ? { area: site.area } : {}),
    };
  }

  private append(site: Site) {
    if (this.rooms.length >= indoorLimits.cells)
      fail(site.source, "Too many indoor volumes", "budget");
    const r = this.room(site);
    if (!this.connection.available(r.cell)) fail(r.source, "Room overlaps another room or passage");
    this.rooms.push(r);
    return r;
  }

  /** @param pin - Exact threshold centre. The bearing is the walker's
   * heading into the room, opposite the wall's outward normal. */
  private entrance(pin: Pin) {
    const floor = pin.floor ?? 0,
      width = pin.width ?? 2.7,
      height = pin.height ?? 2.7,
      yaw = pin.yaw ?? 0;
    const depth = pin.depth ?? 7;
    const point = {
      x: pin.at.x + (Math.sin(yaw) * depth) / 2,
      z: pin.at.z + (Math.cos(yaw) * depth) / 2,
    };
    const prior = this.contains(pin.at, floor);
    if (prior && pin.depth !== undefined)
      fail(pin.id, "Vestibule depth conflicts with an existing room");
    const room =
      prior ??
      this.append({
        point,
        source: pin.id,
        kind: "entry",
        floor,
        width: Math.max(7, width + 2),
        depth,
        height: Math.max(3.75, height + 0.32),
        yaw,
        context: pin.context,
      });
    if (width < 1.8 || width > 10 || height < 2.35 || height > room.cell.height - 0.23)
      fail(pin.id, "Unsupported entry dimensions", "unsupported");
    const port: Socket = {
      via: "entry" + String(room.cell.ports.length),
      at: [pin.at.x, floorY(floor), pin.at.z],
      width,
      height,
      profile: profile(room.context, room.kind === "cave"),
      yaw: -Math.PI / 2 - yaw,
    };
    const fitted = cut(room.cell, port);
    if (!fitted || !within(room.cell.outline, pin.at) || within(room.cell.outline, pin.at, 0.001))
      fail(pin.id, "Entrance must fit a real wall at the requested bearing");
    room.cell = fitted;
    room.markers.push(pin);
  }

  private contains(at: XZ, floor: number) {
    return this.rooms.find((r) => r.floor === floor && within(r.cell.outline, at));
  }

  /** @param pin - An existing room may own the pin. Otherwise make an
   * independently fitted room around it; the object itself never moves. */
  private pin(pin: Pin) {
    const floor = pin.floor ?? 0;
    let room = this.contains(pin.at, floor);
    if (!room) {
      if (this.rooms.length >= indoorLimits.cells)
        fail(pin.id, "Too many object-induced rooms", "budget");
      for (const [x, z] of [
        [0, 0],
        [2.2, 0],
        [-2.2, 0],
        [0, 2.2],
        [0, -2.2],
      ] as const) {
        const point = { x: pin.at.x + x, z: pin.at.z + z };
        const option = this.room({
          source: pin.id,
          point,
          floor,
          kind: "room",
          width: 10,
          depth: 9,
        });
        if (this.connection.available(option.cell)) {
          room = option;
          this.rooms.push(room);
          break;
        }
      }
    }
    if (!room) fail(pin.id, "Cannot fit a room at this object pin");
    room.pins.push(pin);
  }

  /** @param lines - Geometric instructions, not room identifiers. Turn and
   * branching points become true landing cells with paired apertures. */
  private strokes(lines: readonly Line[]) {
    const segments = branches(lines);
    const attach = (p: XZ, line: Line) => {
      const existing = this.contains(p, line.floor ?? 0);
      if (existing) return existing;
      const width = Math.max(5.4, (line.width ?? 2.65) * 1.75 + 0.75);
      return this.append({
        source: line.id,
        point: p,
        kind: "landing",
        floor: line.floor ?? 0,
        width,
        depth: width,
        height: Math.max(3.75, (line.height ?? 2.85) + 0.32),
        context: line.context,
      });
    };
    const endpoints = segments.map((s) => ({
      s,
      a: attach(s.start, s.line),
      b: attach(s.end, s.line),
    }));
    for (const { s, a, b } of endpoints)
      if (!this.connection.connect(a, b, s.line.id, s))
        fail(s.line.id, "Corridor cannot preserve this segment and both clear openings");
  }

  /** Join connected components, never just the first two cells. A blocked
   * direct segment may become two valid runs around a landing. */
  private complete() {
    const representative = new Map(this.rooms.map((r) => [r.id, r.id]));
    const group = (id: string) => representative.get(id) ?? id;
    const union = (a: string, b: string) => {
      const A = group(a),
        B = group(b);
      for (const [k, v] of representative) if (v === B) representative.set(k, A);
    };
    for (const { run } of this.connection.links) union(run.from, run.to);
    for (const room of this.rooms) for (const other of room.adjacent) union(room.id, other);
    const pairs = this.rooms
      .flatMap((a, i) =>
        this.rooms.slice(i + 1).map((b) => ({
          a,
          b,
          cost: distance(a.point, b.point) + Math.abs(a.floor - b.floor) * 13,
        })),
      )
      .sort((a, b) => a.cost - b.cost);
    for (const { a, b } of pairs) {
      if (group(a.id) === group(b.id)) continue;
      if (this.connection.connect(a, b, b.source)) union(a.id, b.id);
    }
    for (const { a, b } of pairs) {
      if (group(a.id) === group(b.id)) continue;
      const mid = { x: (a.point.x + b.point.x) * 0.5, z: (a.point.z + b.point.z) * 0.5 };
      const heading = Math.atan2(b.point.z - a.point.z, b.point.x - a.point.x);
      const connected = [14, -14, 24, -24, 36, -36].some((radius) => {
        const point = {
          x: mid.x - radius * Math.sin(heading),
          z: mid.z + radius * Math.cos(heading),
        };
        const via = this.room({
          point,
          floor: Math.trunc((a.floor + b.floor) / 2),
          kind: "landing",
          source: b.source,
          width: 5.8,
          depth: 5.8,
        });
        return this.connection.elbow(a, via, b);
      });
      if (connected) union(a.id, b.id);
    }
    const first = this.rooms[0];
    const orphan =
      first && this.rooms.find((r) => representative.has(r.id) && group(r.id) !== group(first.id));
    if (orphan)
      fail(
        orphan.source,
        "No unobstructed connection with safe landings and treads within the route budget",
        "budget",
      );
  }

  /** Seeded sparse completion grows one frontier at a time. Rejected
   * alternatives never reserve a doorway or consume a random stream. */
  private grow() {
    const seed = this.job.map.seed;
    const count = 4 + Math.floor(dice(seed, "indoor/count") * 2);
    for (let k = 0; k < 48 && this.rooms.length < count; k++) {
      const draw = (channel: string) => dice(seed, "indoor/" + String(k) + "/" + channel);
      const parent = this.rooms[Math.floor(draw("parent") * this.rooms.length)];
      if (!parent) return;
      const theta = (draw("heading") * 2 - 1) * Math.PI;
      const size = 16 + draw("distance") * 9;
      const point = {
        x: parent.point.x + Math.cos(theta) * size,
        z: parent.point.z + Math.sin(theta) * size,
      };
      if (
        !this.job.map.features.length &&
        (point.x < 10 || point.x > 118 || point.z < 10 || point.z > 118)
      )
        continue;
      const room = this.room({
        source: "~auto:room:" + String(this.rooms.length),
        point,
        floor: parent.floor,
        width: 8.4 + draw("width") * 5,
        depth: 8.6 + draw("depth") * 4,
        yaw: draw("yaw") * 0.45,
        kind: parent.kind === "cave" ? "cave" : "room",
      });
      if (
        this.connection.available(room.cell) &&
        this.connection.connect(parent, room, room.source)
      )
        this.rooms.push(room);
    }
  }

  /** @param scope - Position and quantity without an authored enclosure.
   * The scope is a placement constraint, not a room outline. Fit a real
   * independent room only when there is no eligible shell at that floor. */
  private accommodate(scope: Area) {
    const options = candidates(scope, this.job.map.seed);
    if (this.rooms.some((r) => couldHost(r, scope, options))) return;
    if (this.rooms.length >= indoorLimits.cells)
      fail(scope.id, "Too many indoor volumes", "budget");
    const count = scope.required?.reduce((n, r) => n + (r.count ?? 1), 0) ?? 0;
    const size = Math.max(11, Math.min(32, Math.ceil(Math.sqrt(count * 13))));
    for (const point of options) {
      const r = this.room({
        kind: "room",
        source: scope.id,
        point,
        floor: scope.floor ?? 0,
        width: size,
        depth: size,
      });
      if (this.connection.available(r.cell)) {
        this.rooms.push(r);
        return;
      }
    }
    fail(scope.id, "No free room site for this required region", "budget");
  }

  /** @returns Connected local shells and their real direction-matched ports. */
  fit() {
    const all = [...this.job.map.features].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const sites = all.filter((f) => f.role !== "context");
    if (sites.length) {
      const { min, max } = boundsOf(
        sites.flatMap((f) => (f.kind === "point" ? [f.at] : [...f.points])),
      );
      if (Math.max(max.x - min.x, max.z - min.z) > indoorLimits.span)
        fail(sites[0]?.id ?? "level", "Interior scope exceeds 512 m", "budget");
    }
    const pins = sites.filter((f): f is Pin => f.kind === "point");
    for (const area of sites)
      if (area.kind === "area") {
        const parts = partition(area, pins).map((ring) => this.append(authored(area, ring)));
        joinPartitions(parts);
      }
    for (const p of pins)
      if (p.role === "room" || p.role === "exit") {
        const prior = this.contains(p.at, p.floor ?? 0);
        if (
          prior?.area &&
          distance(prior.point, p.at) < EPS &&
          p.width === undefined &&
          p.height === undefined &&
          p.depth === undefined &&
          p.yaw === undefined &&
          p.context === undefined
        ) {
          prior.markers.push(p);
          continue;
        }
        this.append({
          source: p.id,
          point: p.at,
          kind: p.role,
          floor: p.floor ?? 0,
          width: p.width,
          depth: p.depth,
          height: p.height,
          yaw: p.yaw,
          context: p.context,
        });
      }
    for (const p of pins) if (p.role === "entry") this.entrance(p);
    const lines = sites.filter((f): f is Line => f.kind === "line");
    this.strokes(lines);
    for (const p of pins) if (p.role === "object") this.pin(p);
    for (const area of all)
      if (area.kind === "area" && area.role === "context" && area.required?.length)
        this.accommodate(area);
    if (!this.rooms.length)
      this.entrance({ kind: "point", role: "entry", id: "~auto:entrance", at: { x: 64, z: 48 } });
    const scope = boundsOf(this.rooms.map((r) => r.point));
    if (Math.max(scope.max.x - scope.min.x, scope.max.z - scope.min.z) > indoorLimits.span)
      fail(this.rooms[0]?.source ?? "level", "Induced room centres exceed 512 m", "budget");
    this.complete();
    if (!lines.length && !sites.some((f) => f.kind === "area") && this.rooms.length < 4)
      this.grow();
    inferThreshold(this.connection);
    return { rooms: this.rooms, links: this.connection.links };
  }
}
