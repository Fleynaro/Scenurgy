import { address } from "../urban/metric";
import type { Bounds, Instance, Line, PageInput, Pin, XZ } from "../contracts";
import { boundsOf } from "../core/index";
import { expand, featureWidth, touches } from "../core/spatial";
import { outside, PITCH, type LandSurface } from "./fields";
import { clip, type Station } from "./promenade";

type Drive = {
  bounds: Bounds;
  forward: (p: XZ) => number;
  side: (p: XZ) => number;
  roadside: (p: XZ) => number;
  owner: string;
  half: (p: XZ) => number;
  heavy: boolean;
  snow: number;
};

/** @param pin - An accepted farm building, never an arbitrary household item.
 * @param roads - Metric lane segments.
 * @param snow - Local seasonal cover.
 * @returns Shortest crossing on the door ray. A nearby but parallel road, a
 * bridge or a road behind the building is NOT a service connection. */
function entrance(pin: Pin, roads: readonly Line[], snow: number): Drive | undefined {
  const need = pin.need;
  if (!need || (need.classId !== "industrial" && need.classId !== "house")) return;
  const width = Number(need.params?.width),
    depth = Number(need.params?.depth);
  if (!(width >= 3 && depth >= 4 && depth <= 60)) return;
  const angle = need.yaw ?? pin.yaw ?? 0,
    u = Math.sin(angle),
    v = Math.cos(angle);
  const origin = pin.at,
    gate = depth * 0.5 - 0.12;
  const forward = (p: XZ) => (p.x - origin.x) * u + (p.z - origin.z) * v - gate;
  const side = (p: XZ) => (p.x - origin.x) * v - (p.z - origin.z) * u;
  const heavy = need.classId === "industrial";
  const court = heavy ? Math.min(8.4, width * 0.42) : 1.44;
  const mouth = heavy ? 2.86 : 0.93;
  const at = (s: number, d: number) => ({
    x: origin.x + u * (gate + d) + v * s,
    z: origin.z + v * (gate + d) - u * s,
  });
  let nearest = 30,
    selected: Drive | undefined;
  for (const road of roads) {
    if (road.height || featureWidth(road) > 14) continue;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1],
        b = road.points[i];
      if (!a || !b) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        span = Math.hypot(dx, dz);
      if (!span) continue;
      const determinant = u * dz - v * dx;
      if (Math.abs(determinant) < 0.92 * span) continue;
      const nx = (Math.sign(determinant) * dz) / span,
        nz = (-Math.sign(determinant) * dx) / span;
      const roadside = (p: XZ) => (a.x - p.x) * nx + (a.z - p.z) * nz - featureWidth(road) * 0.5;
      const distance = roadside(at(0, 0)) / (nx * u + nz * v);
      if (distance < 2.8 || distance >= nearest) continue;
      const end = at(0, distance),
        along = ((end.x - a.x) * dx + (end.z - a.z) * dz) / span;
      if (Math.min(along, span - along) < mouth + 2) continue;
      nearest = distance;
      const half = (p: XZ) => court + ((mouth - court) * forward(p)) / distance;
      const bounds = boundsOf([
        at(-court, 0),
        at(court, 0),
        at(-mouth - 1, distance + 2),
        at(mouth + 1, distance + 2),
      ]);
      // A split road span retains the same survey address and appends
      // its two stations. Exempt only this frontage from the AABB check.
      const owner = address(address(road.id, i - 1)).slice(0, -1) + ",";
      selected = { bounds, forward, side, roadside, owner, half, heavy, snow };
    }
  }
  return selected;
}

/** @param input - Signed owner, authored pins and actual leased footprints.
 * @param field - The support triangles used by terrain and contact queries.
 * @returns Connected gravel tracks, not a new road, parking lot or foundation.
 * The same triangular clipping as shore walks also works across page edges. */
export function farmAccess(input: PageInput, field: LandSurface) {
  const {
    map,
    bounds: { min, max },
  } = input;
  const drives: Drive[] = [];
  let roads: Line[] | undefined;
  for (const feature of map.features) {
    if (
      feature.kind !== "point" ||
      feature.role !== "object" ||
      outside(feature.at, input.bounds) > 68
    )
      continue;
    const context = input.contextAt(feature.at);
    if (!context.cultivation || field.landscape.survey(feature.at).field >= 0) continue;
    const own = "pin:" + feature.id;
    if (!input.reservations.some((r) => r.id === own)) continue;
    roads ??= map.features.filter((f): f is Line => f.kind === "line" && f.role === "road");
    const drive = entrance(feature, roads, context.snow ?? 0);
    if (!drive || !touches(drive.bounds, input.bounds)) continue;
    if (
      input.reservations.some(
        (r) => r.id !== own && !r.id.startsWith(drive.owner) && touches(r.bounds, drive.bounds),
      )
    )
      continue;
    // Reject the whole route if any part would cross a ford or the support
    // is too steep for a loaded cart. Never truncate a driveway halfway.
    let ok = true;
    for (let z = drive.bounds.min.z; ok && z <= drive.bounds.max.z; z += 2)
      for (let x = drive.bounds.min.x; x <= drive.bounds.max.x; x += 2) {
        const p = { x, z };
        if (
          drive.forward(p) < -1 ||
          drive.roadside(p) < -1 ||
          Math.abs(drive.side(p)) > drive.half(p) + 1
        )
          continue;
        const survey = field.landscape.survey(p);
        if (
          survey.wet < 3 ||
          (drive.roadside(p) > 1.6 && survey.road < 1.6) ||
          Math.abs(field.groundAt({ x: x + 1, z }) - field.groundAt(p)) > 0.24 ||
          Math.abs(field.groundAt({ x, z: z + 1 }) - field.groundAt(p)) > 0.24
        ) {
          ok = false;
          break;
        }
      }
    if (ok) drives.push(drive);
  }
  if (!drives.length) return;
  const used = (p: XZ, r: number) =>
    drives.some(
      (d) => d.forward(p) >= -r && d.roadside(p) >= -r && Math.abs(d.side(p)) < d.half(p) + r,
    );
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  for (const d of drives) {
    const bounds = expand(d.bounds, PITCH);
    const emit = (a: Station, b: Station, c: Station) => {
      const reach = clip(clip([a, b, c], 0, true, d.forward), -0.21, true, d.roadside);
      if (reach.length < 3) return;
      const edges = d.heavy ? [-1, -0.52, -0.29, 0.29, 0.52, 1] : [-1, 1];
      for (let k = 1; k < edges.length; k++) {
        const low = Number(edges[k - 1]),
          high = Number(edges[k]);
        const span = clip(
          clip(reach, 0, true, (p) => d.side(p) - low * d.half(p)),
          0,
          false,
          (p) => d.side(p) - high * d.half(p),
        );
        if (span.length < 3) continue;
        const first = positions.length / 3;
        const rut = d.heavy && k % 2 === 0;
        for (const p of span) {
          positions.push(p.x - min.x, p.y + 0.026, p.z - min.z);
          const weight = (1 - 0.9 * d.snow) * (rut ? 0.76 : 1);
          colors.push(
            0.32 * weight + 0.64 * d.snow,
            0.245 * weight + 0.72 * d.snow,
            0.147 * weight + 0.76 * d.snow,
            1,
          );
        }
        for (let i = 2; i < span.length; i++) indices.push(first, first + i - 1, first + i);
      }
    };
    for (
      let z = Math.max(min.z, PITCH * Math.floor(bounds.min.z / PITCH));
      z < Math.min(max.z, bounds.max.z);
      z += PITCH
    )
      for (
        let x = Math.max(min.x, PITCH * Math.floor(bounds.min.x / PITCH));
        x < Math.min(max.x, bounds.max.x);
        x += PITCH
      ) {
        const a = field.knot(x, z),
          b = field.knot(x, z + PITCH),
          c = field.knot(x + PITCH, z),
          e = field.knot(x + PITCH, z + PITCH);
        emit(a, b, c);
        emit(c, b, e);
      }
  }
  if (!indices.length) return;
  const paving: Instance = {
    id: JSON.stringify(["farm-drive", min.x, min.z]),
    classId: "public-paving",
    providerId: "generation:relief",
    at: { ...min, y: 0 },
    yaw: 0,
    meshes: [
      {
        part: "farm-drive",
        material: "paving",
        stock: "paving",
        color: [1, 1, 1],
        roughness: 0.94,
        positions: new Float32Array(positions),
        colors: new Float32Array(colors),
        indices: new Uint32Array(indices),
      },
    ],
  };
  return { paving, used };
}
