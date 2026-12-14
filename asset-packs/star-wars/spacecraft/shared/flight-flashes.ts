import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { FlightEmission, FlightGroup, FlashBank } from "./flight-contract";

type Ring = Map<string, Vec3>;

interface Trim {
  readonly bank: FlashBank;
  readonly points: Ring;
  readonly corners?: readonly [Vec3, Vec3];
}
// Compare the writer's float32 positions exactly. An adjacent panel may
// share one coordinate, but not all eight corners of an indexed strip.
const packed = ([x, y, z]: Vec3): Vec3 => [Math.fround(x), Math.fround(y), Math.fround(z)];

/** @param points - Unique vertices from this authored trim only.
 * @param bank - The drawing identifies the exposed end and any paired strips.
 * @returns End-disc centres and local outward normals. Work happens once in
 * the worker; varying tessellation or reflected triangles cannot bias the mean.
 */
function ends(points: Ring, bank: FlashBank) {
  const axis = bank.outward === "up" ? 1 : bank.outward ? 0 : 2;
  const sign = bank.outward === "port" ? -1 : 1;
  const samples = [...points.values()];
  // A paired slide's round tips run parallel, on opposite sides of its
  // local Z midpoint. Never average the two into an empty patch of air.
  const depth = samples.map((p) => p[2]);
  const middle = (Math.min(...depth) + Math.max(...depth)) * 0.5;
  const clusters = bank.paired
    ? [samples.filter((p) => p[2] < middle), samples.filter((p) => p[2] >= middle)]
    : [samples];
  return clusters.flatMap((vertices) => {
    if (vertices.length < 4) return [];
    const extent = vertices.map((p) => sign * p[axis]);
    const min = Math.min(...extent),
      max = Math.max(...extent);
    // Straight multi-step spires have an exact terminal ring. The isolated
    // sloping sleeves each contain exactly two rings; retain the whole face,
    // not just its highest vertex, even with nonuniform authored stretching.
    // For a long articulated rail the end pair occupies a tiny part
    // of the run. Never pull interior joins into either end sample.
    const tolerance = bank.sloped
      ? (max - min) * (bank.sloped === "segmented" ? 0.01 : 0.24)
      : 1e-5;
    const front = vertices.filter((v) => max - sign * v[axis] <= tolerance);
    if (front.length < 3) return [];
    const anchor = mean(front);
    const back = vertices.filter((v) => sign * v[axis] - min <= tolerance);
    const start = mean(back);
    const dx = anchor[0] - start[0],
      dy = anchor[1] - start[1],
      dz = anchor[2] - start[2];
    const n = Math.hypot(dx, dy, dz);
    if (!(n > 0)) return [];
    const direction: Vec3 = [dx / n, dy / n, dz / n];
    return [{ anchor, direction }];
  });
}

/** @param points - A nonempty ring or cap. @returns Centre in drawing metres. */
function mean(points: Vec3[]): Vec3 {
  let x = 0,
    y = 0,
    z = 0;
  for (const p of points) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  return [x / points.length, y / points.length, z / points.length];
}

/** @param meshes - Exactly the rendered LOD and customization, before material partitioning.
 * @param banks - Model-owned optional trim slots. @param emission - Fictional colour and timing.
 * @returns Nonempty, selectable groups only; no fallback to a hull centre, cockpit or lamp.
 */
export function projectedFlashes(
  meshes: readonly GalleryMesh[],
  banks: readonly FlashBank[] | undefined,
  emission: FlightEmission,
): FlightGroup[] {
  if (!banks?.length) return [];
  const tips = new Map<string, Trim[]>();
  for (const bank of banks)
    for (const part of bank.parts) {
      const trims = tips.get(part) ?? [];
      if (bank.strips)
        for (const [lo, hi] of bank.strips)
          trims.push({ bank, points: new Map(), corners: [packed(lo), packed(hi)] });
      else trims.push({ bank, points: new Map() });
      tips.set(part, trims);
    }
  for (const mesh of meshes) {
    if (mesh.background) continue;
    const read = (part: string, offset: number, count: number) => {
      const vertices = tips.get(part);
      if (!vertices) return;
      for (let i = offset; i < offset + count; i++) {
        const index = mesh.indices[i];
        if (index === undefined) continue;
        const x = mesh.positions[3 * index],
          y = mesh.positions[3 * index + 1],
          z = mesh.positions[3 * index + 2];
        if (x === undefined || y === undefined || z === undefined) continue;
        for (const { points, corners } of vertices) {
          if (corners) {
            const [lo, hi] = corners;
            if (
              (z !== lo[2] && z !== hi[2]) ||
              (x !== lo[0] && x !== hi[0]) ||
              (y !== lo[1] && y !== hi[1])
            )
              continue;
          }
          const point: Vec3 = [x, y, z];
          points.set(point.join("/"), point);
        }
      }
    };
    if (mesh.surfaces?.length)
      for (const s of mesh.surfaces) read(s.sourcePart ?? s.part, s.firstIndex, s.indexCount);
    else read(mesh.part, 0, mesh.indices.length);
  }
  const groups = banks.flatMap((bank) => {
    const caps = bank.parts.flatMap((part) => {
      return (tips.get(part) ?? []).flatMap((trim) =>
        trim.bank === bank && (trim.corners ? trim.points.size === 8 : trim.points.size > 0)
          ? ends(trim.points, bank)
          : [],
      );
    });
    return caps.length
      ? [
          {
            id: bank.id,
            label: bank.label,
            emission,
            anchors: caps.map((c) => c.anchor),
            directions: caps.map((c) => c.direction),
          },
        ]
      : [];
  });
  if (groups.length > 1)
    groups.unshift({
      id: "all",
      label: "All emitters",
      emission,
      anchors: groups.flatMap((g) => g.anchors),
      directions: groups.flatMap((g) => g.directions),
    });
  return groups;
}
