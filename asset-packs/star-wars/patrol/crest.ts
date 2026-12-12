import {
  rigidSkin,
  type GalleryMesh,
  type WearablePoint,
  wearableBounds,
  wearableColor,
  type WearableFinish,
  type WearableFitContext,
  type WearableMesh,
} from "@scenurgy/asset-sdk";
import { value, type Finishes } from "./finish";

/** A support point is stored relative to the optical centre of this helmet.
 * Only real indexed vertices contribute. A directional maximum over those
 * vertices also bounds every interior point of every source triangle.
 * @param draws - Current head, ears, hair and independent growth surfaces.
 * @param origin - Frame centre in bind metres. @param gap - Radial reserve.
 * @param steps - Longitude resolution of the supporting plane fan.
 * @returns Outward plane normals divided by plane distance: a normalized
 * inequality q·v <= 1 then represents the whole padded wearer. */
function headSupports(
  draws: readonly GalleryMesh[],
  origin: WearablePoint,
  gap: number,
  steps: number,
) {
  // With at most 182 directions the cap bounds the directional scan to
  // 8,736,000 dot products. A compact fitting cut is counted only once,
  // even when the body declares it under multiple overlapping regions.
  const points: number[] = [];
  for (const { positions, indices } of draws) {
    const seen = new Uint8Array(positions.length / 3);
    for (const i of indices) {
      if (seen[i]) continue;
      seen[i] = 1;
      if (points.length >= 3 * 48000) throw RangeError("Crest fitting vertex budget exceeded");
      points.push(
        (positions[3 * i] ?? NaN) - origin[0],
        (positions[3 * i + 1] ?? NaN) - origin[1],
        (positions[3 * i + 2] ?? NaN) - origin[2],
      );
    }
  }
  const planes: WearablePoint[] = [];
  // Equal latitude steps include all six axial supports. Caps need one
  // direction each, not a full duplicate ring of coincident polar rays.
  for (let j = 0; j <= steps / 2; j++) {
    const pitch = ((2 * j) / steps - 0.5) * Math.PI;
    for (let i = 0; i < (j === 0 || j === steps / 2 ? 1 : steps); i++) {
      const yaw = (2 * Math.PI * i) / steps;
      const x = Math.cos(pitch) * Math.sin(yaw),
        y = Math.sin(pitch),
        z = Math.cos(pitch) * Math.cos(yaw);
      let d = 0;
      for (let k = 0; k < points.length; k += 3)
        d = Math.max(
          d,
          x * (points[k] ?? NaN) + y * (points[k + 1] ?? NaN) + z * (points[k + 2] ?? NaN),
        );
      d += gap;
      planes.push([x / d, y / d, z / d]);
    }
  }
  return planes;
}

/** @param ctx - Live indexed wearer and eye sockets. @param writer - LOD
 * selector shared with the patrol pieces. @param p - Provider finishes.
 * @returns A welded head cage. The visor, brow and seal are actual disjoint
 * membrane panels, not a second object intersecting a hidden face.
 * Each face chooses a separating plane outside the measured morphology.
 * Adjacent faces raise shared radii monotonically; moving a corner out along
 * the same positive ray preserves every earlier separation and the closed
 * angular topology. No crown, ear, hair or face is removed. */
export function crestHelmet(
  ctx: WearableFitContext,
  writer: WearableMesh,
  p: Finishes,
): GalleryMesh[] {
  const draws = [
    ...new Set(
      ["head", "crown", "ears", "hair", "beard"].flatMap((name) =>
        ctx.body.regions[name]?.length ? ctx.meshes(name) : [],
      ),
    ),
  ];
  const skull = wearableBounds(ctx.meshes("head")),
    hull = wearableBounds(draws);
  const eye = (ctx.anchor("leftEye").at[1] + ctx.anchor("rightEye").at[1]) / 2;
  // A hanging veil or a long trailing appendage would create a rigid
  // helmet over the neck. Limit this mould family to compact growths:
  // up to half a skull width extension per side, 55% extra total height
  // or depth, and at most 18% extra chin length. Keep space above and
  // below the eye line for the largest supported visor and its brow.
  if (
    hull.width > 2.05 * skull.width ||
    hull.height > 1.55 * skull.height ||
    hull.depth > 1.55 * skull.depth ||
    hull.bottom < skull.bottom - 0.18 * skull.height ||
    Math.min(hull.top - eye, eye - hull.bottom) < 0.21 * skull.height
  )
    throw RangeError("Head growth exceeds the closed crest carrier; use the open patrol outfit.");
  const v = ctx.values,
    gap = ctx.offset("head") + value(v, "relief") / 1000;
  const centre: WearablePoint = [hull.x, eye, hull.z];
  const n = writer.level === 0 ? 32 : writer.level === 1 ? 24 : 16;
  const planes = headSupports(draws, centre, gap, writer.level === 0 ? 20 : 16);
  const w = hull.width / 2 + gap,
    d = hull.depth / 2 + gap;
  const low = eye - hull.bottom + gap,
    high = hull.top - eye + gap;
  // At 100%, the nominal aperture is 22% of the skull height. Invert
  // the two half-ellipses independently to keep the eye row centred.
  const half = skull.height * 0.0011 * value(v, "visorRise");
  const halfArc = value(v, "visorArc") / 2;
  const lower = -Math.asin(half / low),
    upper = Math.asin(half / high),
    brow = Math.asin((half + 0.034 * skull.height) / high);
  // A common eye and brow loop at all LOD; spend additional rings on the
  // curved upper shell rather than subdividing the thin painted accents.
  const steps = writer.level === 0 ? 5 : writer.level === 1 ? 4 : 3;
  const angles = Array.from(
    { length: steps + 1 },
    (_, i) => -Math.PI / 2 + ((Math.PI / 2 + lower) * i) / steps,
  );
  angles.push(0, upper, brow);
  for (let i = 1; i <= steps + 1; i++) angles.push(brow + ((Math.PI / 2 - brow) * i) / (steps + 1));
  const rays: WearablePoint[] = [],
    normals: number[] = [],
    rows: number[][] = [];
  for (const [j, pitch] of angles.entries()) {
    const row: number[] = [];
    const pole = j === 0 || j === angles.length - 1;
    for (let i = 0; i < (pole ? 1 : n); i++) {
      const yaw = (2 * Math.PI * i) / n,
        h = pitch < 0 ? low : high;
      const x = Math.cos(pitch) * Math.sin(yaw),
        y = Math.sin(pitch),
        z = Math.cos(pitch) * Math.cos(yaw);
      row.push(rays.length);
      rays.push([x * w, y * h, z * d]);
      // A radial field is continuous at the shared grid seams. On an
      // outward star cage every incident face has positive projection on
      // this direction even where a sloped horn creates a steep chamfer.
      const length = Math.hypot(x * w, y * h, z * d);
      normals.push((x * w) / length, (y * h) / length, (z * d) / length);
    }
    rows.push(row);
  }
  const scales = new Float64Array(rays.length);
  // Normalize the cost against each ray's individual tightest support.
  // Otherwise a single tall crest pushes even the cheeks to its radius.
  const bounds = rays.map(([x, y, z]) => {
    let best = 0;
    for (const q of planes) best = Math.max(best, q[0] * x + q[1] * y + q[2] * z);
    return 1 / best;
  });
  const panels = {
    dome: [] as number[],
    screen: [] as number[],
    brow: [] as number[],
    seal: [] as number[],
    keel: [] as number[],
    vent: [] as number[],
  };
  /** @param a - First corner. @param b - Second. @param c - Third.
   * @param panel - Actual semantic index range. @returns Nothing. For each
   * support q, the intersection radius is 1/(q·a). Minimize the maximum
   * relative overhang among the three rays with a common positive plane. */
  function face(a: number, b: number, c: number, panel: number[]) {
    const u = rays[a],
      v = rays[b],
      w = rays[c];
    if (!u || !v || !w) throw RangeError("Missing crest station");
    let best = 0,
      sa = 0,
      sb = 0,
      sc = 0;
    for (const [x, y, z] of planes) {
      const A = x * u[0] + y * u[1] + z * u[2],
        B = x * v[0] + y * v[1] + z * v[2],
        C = x * w[0] + y * w[1] + z * w[2];
      const near = Math.min(A * (bounds[a] ?? 0), B * (bounds[b] ?? 0), C * (bounds[c] ?? 0));
      if (near > best) {
        best = near;
        sa = 1 / A;
        sb = 1 / B;
        sc = 1 / C;
      }
    }
    if (!(best > 0)) throw RangeError("Unbounded crest support");
    scales[a] = Math.max(scales[a] ?? 0, sa);
    scales[b] = Math.max(scales[b] ?? 0, sb);
    scales[c] = Math.max(scales[c] ?? 0, sc);
    panel.push(a, b, c);
  }
  for (let j = 0; j < rows.length - 1; j++) {
    const a = rows[j],
      b = rows[j + 1];
    if (!a || !b) throw RangeError("Missing crest loop");
    for (let i = 0; i < n; i++) {
      const yaw = (Math.min(i + 0.5, n - i - 0.5) * 360) / n;
      const front = yaw < halfArc;
      // Keep the crown stripe and paired cheek apertures in the angular
      // chart: no plates floating off the surface when the snout changes.
      const keel = j >= steps + 4 && (yaw < 12 || yaw > 168);
      const vent = (j === steps - 2 && yaw < 24) || (j === steps && yaw > 85 && yaw < 111);
      const group =
        j === 0
          ? panels.seal
          : front && j === steps + 2
            ? panels.brow
            : front && (j === steps || j === steps + 1)
              ? panels.screen
              : keel
                ? panels.keel
                : vent
                  ? panels.vent
                  : panels.dome;
      const p0 = a[i % a.length] ?? -1,
        p1 = a[(i + 1) % a.length] ?? -1;
      const p2 = b[i % b.length] ?? -1,
        p3 = b[(i + 1) % b.length] ?? -1;
      if (a.length > 1) face(p0, p1, p2, group);
      if (b.length > 1) face(p1, p3, p2, group);
    }
  }
  // Fill only local radial depressions in two synchronous passes.
  // Never move a point closer to the wearer after clearance is established.
  for (let pass = 0; pass < 2; pass++) {
    const prior = scales.slice();
    for (const row of rows)
      for (const [j, k] of row.entries()) {
        const l = row[(j + row.length - 1) % row.length] ?? k,
          r = row[(j + 1) % row.length] ?? k;
        scales[k] = Math.max(prior[k] ?? 0, ((prior[l] ?? 0) + (prior[r] ?? 0)) * 0.5);
      }
  }
  const positions = new Float32Array(3 * rays.length);
  for (const [i, ray] of rays.entries()) {
    const scale = scales[i] ?? NaN;
    for (let k = 0; k < 3; k++) positions[3 * i + k] = (centre[k] ?? NaN) + (ray[k] ?? NaN) * scale;
  }
  const streams = {
    positions,
    normals: new Float32Array(normals),
    skin: rigidSkin(rays.length, ctx.joint(ctx.anchor("head").joint)),
  };
  const screen: WearableFinish = {
    material: "patrol.optic",
    color: wearableColor(value(v, "visor")),
    roughness: 0.13,
    metallic: 0.26,
    clearFinish: 0.95,
  };
  const materials = {
    dome: p.shell,
    screen,
    brow: p.stripe,
    seal: p.lining,
    keel: p.stripe,
    vent: p.lining,
  };
  return (Object.keys(panels) as (keyof typeof panels)[]).map((part) => ({
    ...streams,
    ...materials[part],
    part,
    indices: new Uint16Array(panels[part]),
  }));
}
