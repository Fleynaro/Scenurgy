import { validPort, type RoutePort } from "@scenurgy/routes-pack/core";
import {
  measuredWidth,
  type buildInterchange,
  type buildRoadway,
} from "@scenurgy/routes-pack/roadway";
import { covers } from "@scenurgy/generation/routes/coverage";
import type { Face, HorizontalPatch, RouteMesh } from "@scenurgy/generation/routes/mesh";
import {
  literalFaces,
  literalScale as L,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";

/** The native builders own these data. No proxy boxes or copies of a user-supplied width table. */
export type ClearSpan = Awaited<ReturnType<typeof buildInterchange>>;
export type Approach = Awaited<ReturnType<typeof buildRoadway>>;

/** One straight, level survey in metres; every piece must use the same frame. */
export interface Section {
  /** Axis along the span; longitudinal order need not be traffic order. */ readonly axis: 0 | 2;
  /** Shared centre coordinate on the other horizontal axis. */ readonly center: number;
  /** Two equal lanes, not one painted extrusion. */ readonly lane: number;
  /** Physical footway on each side, including the flush edging. */ readonly walk: number;
  /** Elevation of the common running surface. */ readonly top: number;
  /** Full-depth bearing elevation shared with both approaches. */ readonly bed: number;
}

/** The survey charges every inspected triangle, including ones outside the probe. */
export class Survey {
  remaining = 8192;
  /** @param mesh - One final indexed stream. @param within - Local exact tick rectangle.
   * @returns All touching triangles and global bounds, or no partial measurement. */
  read(mesh: RouteMesh, within: HorizontalPatch) {
    const read = literalFaces(mesh, within, this.remaining);
    if (typeof read === "string") return;
    this.remaining -= read.examined;
    return read;
  }
}

/** @param s - Frame. @param a - Low station. @param b - High station.
 * @param left - Low across-offset. @param right - High across-offset.
 * @returns The rectangle in shared literal ticks. No rounding of either edge. */
export function box(
  s: Section,
  a: number,
  b: number,
  left = -s.lane - s.walk,
  right = s.lane + s.walk,
): HorizontalPatch {
  const lo = s.center + left,
    hi = s.center + right;
  return s.axis === 0
    ? { x0: a * L, x1: b * L, z0: lo * L, z1: hi * L }
    : { x0: lo * L, x1: hi * L, z0: a * L, z1: b * L };
}

/** @param data - Indexed triangles. @param r - Closed rectangle in ticks.
 * @param y - Elevation in metres. @param side - +1 for travel, -1 for soffit.
 * @returns Exact area coverage, including the two limiting seams. */
export function full(data: readonly Face[], r: HorizontalPatch, y: number, side: 1 | -1 = 1) {
  return (
    covers(data, {
      normal: 1,
      sign: side,
      plane: y * L,
      u: 0,
      v: 2,
      u0: r.x0,
      u1: r.x1,
      v0: r.z0,
      v1: r.z1,
    }) === "Covered"
  );
}

/** @param model - One supplied native piece. @param s - Common section.
 * @param key - Start or end port identity. @param along - Nominal end plane.
 * @param sign - Outward direction. @returns All three measured sockets.
 * A complete, solid shelf cannot stand in for a missing traversal contract.
 * The only roundoff admitted in analytic frames is sin/cos at a cardinal
 * axis. The actual indexed planes below must meet exactly. */
function mouth(model: Approach | ClearSpan, s: Section, key: string, along: number, sign: number) {
  const ports = model.ports.filter(
    (p) => p.id === key || p.id === key + ".left" || p.id === key + ".right",
  );
  const other = s.axis === 0 ? 2 : 0;
  const side = (s.axis === 0 ? -1 : 1) * sign * (key.endsWith("start") ? -1 : 1);
  const anchored = (p: RoutePort, v: number) =>
    Math.fround(v) === Math.fround(p.center[other]) && Math.abs(v - p.center[other]) < 1e-12;
  if (ports.length !== 3 || new Set(ports.map((p) => p.id)).size !== 3) return;
  for (const p of ports) {
    if (
      !validPort(p) ||
      p.center[s.axis] !== along ||
      p.center[1] !== s.top ||
      p.forward[s.axis] !== sign ||
      Math.abs(p.forward[other]) > 1e-14 ||
      p.forward[1] !== 0 ||
      p.up[1] !== 1
    )
      return;
    if (p.id === key) {
      if (
        !anchored(p, s.center) ||
        p.surface !== "road" ||
        p.width !== 2 * s.lane ||
        p.profile?.lanes !== 2 ||
        p.profile.laneWidth !== s.lane ||
        p.profile.shoulder !== 0 ||
        Object.keys(p.profile).length !== 3
      )
        return;
    } else if (
      p.surface !== "walk" ||
      p.width !== s.walk ||
      Object.keys(p.profile ?? {}).length ||
      !anchored(p, s.center + (p.id.endsWith("left") ? -side : side) * (s.lane + s.walk / 2))
    )
      return;
    if (measuredWidth(model.contact, { first: 0, last: model.contact.length }, p) !== p.width)
      return;
  }
  return ports;
}

/** @param data - Actual underlay and wearing-course faces. @param s - Full course.
 * @param low - Begin station. @param high - End station.
 * @returns Both outside webs are complete; two detached planes at the right
 * heights alone are not a solid slab. The literal reader only reports Y
 * winding. Recover the side normal exactly on these two longitudinal planes. */
function webs(data: readonly Face[], s: Section, low: number, high: number) {
  const side = s.axis === 0 ? 2 : 0;
  for (const sign of [-1, 1] as const) {
    const plane = (s.center + sign * (s.lane + s.walk)) * L;
    const walls: Face[] = [];
    for (const f of data) {
      if (f.min[side] !== plane || f.max[side] !== plane) continue;
      const [a, b, c] = f.points;
      const determinant =
        BigInt(b[s.axis] - a[s.axis]) * BigInt(c[1] - a[1]) -
        BigInt(b[1] - a[1]) * BigInt(c[s.axis] - a[s.axis]);
      const normal: [number, number, number] = [0, 0, 0];
      normal[side] = (side === 2 ? 1 : -1) * (determinant > 0n ? 1 : determinant < 0n ? -1 : 0);
      walls.push({ ...f, normal });
    }
    if (
      covers(walls, {
        normal: side,
        sign,
        plane,
        u: s.axis,
        v: 1,
        u0: low * L,
        u1: high * L,
        v0: s.bed * L,
        v1: s.top * L,
      }) !== "Covered"
    )
      return false;
  }
  return true;
}

/** @param model - Actual network link or an independent dry approach.
 * @param s - Same physical section for all three pieces. @param survey - Shared finite work.
 * @param bridge - Optional link name and wearing-course underside; absent on bank pavement.
 * @returns Opposing labelled and physically covered end sections, never ownership.
 * Contact is a separate unindexed triangle soup. Do not derive it from draw indices.
 * Read whole surfaces once, charge them once, then check partitions and rectangles. */
export function sectionPiece(
  model: Approach | ClearSpan,
  s: Section,
  survey: Survey,
  bridge?: { id: string; under: number },
) {
  const root = bridge ? "link." + bridge.id + "." : "";
  if (
    model.ports.length !== 6 ||
    model.meshes.length > 32 ||
    model.contact.length % 9 ||
    model.contact.length > 9 * survey.remaining
  )
    return;
  const a = model.ports.find((p) => p.id === root + "start")?.center[s.axis],
    b = model.ports.find((p) => p.id === root + "end")?.center[s.axis];
  if (
    a === undefined ||
    b === undefined ||
    [a, b].some((n) => literalTick(n) === undefined) ||
    Math.abs(b - a) < 2 ||
    Math.abs(b - a) > 64
  )
    return;
  const low = Math.min(a, b),
    high = Math.max(a, b),
    area = box(s, low, high);
  const start = mouth(model, s, root + "start", a, Math.sign(a - b)),
    end = mouth(model, s, root + "end", b, Math.sign(b - a));
  if (!start || !end) return;
  const collision = survey.read(
    {
      positions: model.contact,
      indices: Uint16Array.from({ length: model.contact.length / 3 }, (_, i) => i),
    },
    area,
  );
  const inside = (hit: typeof collision, ceiling: number) =>
    hit &&
    hit.minM[1] >= s.bed &&
    hit.maxM[1] <= ceiling &&
    hit.minM[0] * L >= area.x0 &&
    hit.maxM[0] * L <= area.x1 &&
    hit.minM[2] * L >= area.z0 &&
    hit.maxM[2] * L <= area.z1;
  if (!collision || !inside(collision, s.top) || !full(collision.faces, area, s.bed, -1)) return;
  const prefix = bridge ? "network." + root : "roadway.run.";
  const ranges = new Map<string, Face[]>();
  for (const batch of model.meshes) {
    const data = survey.read(batch, area);
    // The builder lifts paint and pavement scoring by up to one centimetre.
    // These non-solid details cannot certify either datum or obstruct the joined slab.
    const detail = [
      "routes:divider",
      "routes:joint",
      "routes:paint",
      "routes:kerb",
      "routes:chip",
    ].includes(batch.material);
    if (
      !data ||
      !inside(data, detail ? Math.fround(s.top + 0.01) : s.top) ||
      data.faces.length !== data.examined ||
      !batch.surfaces ||
      batch.surfaces.length > data.examined
    )
      return;
    let cursor = 0;
    for (const range of batch.surfaces) {
      if (
        range.firstIndex !== cursor ||
        range.indexCount <= 0 ||
        range.indexCount % 3 ||
        !range.part.startsWith(prefix)
      )
        return;
      const key = range.part.slice(prefix.length),
        faces = ranges.get(key) ?? [];
      faces.push(...data.faces.slice(cursor / 3, (cursor + range.indexCount) / 3));
      ranges.set(key, faces);
      cursor += range.indexCount;
    }
    if (cursor !== batch.indices.length) return;
  }
  const foundation = bridge?.under ?? s.bed;
  // These are two different full-depth layers. Each has its own exact
  // support plane and side faces; neither can complete a tear in the other.
  const wearing = { ...s, bed: foundation };
  if (
    !webs(collision.faces, wearing, low, high) ||
    !webs(ranges.get("foundation") ?? [], wearing, low, high)
  )
    return;
  if (bridge) {
    const underlay = { ...s, top: foundation };
    if (
      !webs(collision.faces, underlay, low, high) ||
      !webs(ranges.get("bridge.deck") ?? [], underlay, low, high)
    )
      return;
  }
  if (
    !full(ranges.get("foundation") ?? [], area, foundation, -1) ||
    (bridge &&
      (!full(ranges.get("bridge.deck") ?? [], area, s.bed, -1) ||
        !full(collision.faces, area, foundation, -1)))
  )
    return;
  const half = s.lane + s.walk;
  const strips = ["left.sidewalk", "lane.0", "lane.1", "right.sidewalk"];
  // +X runs have their right shoulder at decreasing Z. An opposite-facing
  // approach swaps the labelled halves without moving the required rectangles.
  const positive = b > a;
  if ((s.axis === 0) === positive) strips.reverse();
  const cuts = [-half, -s.lane, 0, s.lane, half];
  for (const [i, name] of strips.entries()) {
    const r = box(s, low, high, cuts[i], cuts[i + 1]);
    if (!full(ranges.get(name) ?? [], r, s.top) || !full(collision.faces, r, s.top)) return;
  }
  return { low, high, first: a < b ? start : end, last: a < b ? end : start };
}
