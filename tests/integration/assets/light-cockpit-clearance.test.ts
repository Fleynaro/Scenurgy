import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { panelOwner } from "../../../apps/client/games/space/instruments/panel-geometry";

type V = readonly [number, number, number];
type Tri = readonly [V, V, V];
type Shape = { owner: string; xyz: Tri; min: V; max: V };
const sum = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V, n: number): V => [a[0] * n, a[1] * n, a[2] * n];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const min = (a: V, b: V): V => a.map((n, i) => Math.min(n, b[i]!)) as unknown as V;
const max = (a: V, b: V): V => a.map((n, i) => Math.max(n, b[i]!)) as unknown as V;

function intersects(from: V, to: V, t: Shape, edge = 2e-6) {
  // Segment AABB filters most distant canopy, seat and airframe batches.
  if (
    t.min.some((n, i) => n > Math.max(from[i]!, to[i]!)) ||
    t.max.some((n, i) => n < Math.min(from[i]!, to[i]!))
  )
    return false;
  const [a, b, c] = t.xyz,
    dir = sub(to, from),
    u = sub(b, a),
    v = sub(c, a);
  const p = cross(dir, v),
    det = dot(p, u);
  if (Math.abs(det) < 1e-10) return false;
  const h = sub(from, a),
    tx = dot(p, h) / det;
  if (tx < -edge || tx > 1 + edge) return false;
  const r = cross(h, u),
    ty = dot(r, dir) / det;
  if (ty < -edge || tx + ty > 1 + edge) return false;
  const fraction = dot(r, v) / det;
  return fraction > edge && fraction < 1 - edge;
}

for (const id of ["a-wing", "naboo-n1-starfighter"]) {
  it(
    id + " has clear real instrument windows and swept grip clearance",
    async () => {
      const built = await buildFlight(id, { lod: "near", occupiedCockpit: true, geometry: "high" });
      const all: Shape[] = [];
      for (const m of built.model.meshes) {
        if (m.background || m.nonSolid) continue;
        const spans = m.surfaces?.length
          ? m.surfaces.map((s) => ({
              owner: s.sourcePart ?? s.part,
              start: s.firstIndex,
              count: s.indexCount,
            }))
          : [{ owner: m.part, start: 0, count: m.indices.length }];
        for (const { owner, start, count } of spans) {
          for (let i = start; i < start + count; i += 3) {
            const xyz = [i, i + 1, i + 2].map((j) => {
              const k = m.indices[j]! * 3;
              return [m.positions[k]!, m.positions[k + 1]!, m.positions[k + 2]!] as V;
            }) as unknown as Tri;
            all.push({ owner, xyz, min: xyz.reduce(min), max: xyz.reduce(max) });
          }
        }
      }
      const eye = built.pilot!.eye;
      const glazing = all.filter((t) => panelOwner(t.owner)?.startsWith("screen."));
      expect(glazing.length).toBe(id === "a-wing" ? 8 : 6);
      const fixed = all.filter(({ owner }) => !panelOwner(owner)?.startsWith("screen."));
      const failures: string[] = [];
      for (const screen of glazing) {
        const samples = [0.07, 0.23, 0.39, 0.55, 0.71, 0.87];
        for (const a of samples)
          for (const b of samples) {
            const c = 1 - a - b;
            if (c < 0.065) continue;
            const aim = sum(
              sum(scale(screen.xyz[0], a), scale(screen.xyz[1], b)),
              scale(screen.xyz[2], c),
            );
            // Limit the open ray just short of the emissive glass, skipping the
            // actual coincident seams of a physically clipped rectangular screen.
            const hit = fixed.find((t) => intersects(eye, aim, t, 2e-5));
            if (hit) failures.push(screen.owner + " blocked by " + hit.owner);
          }
      }
      expect([...new Set(failures)]).toEqual([]);

      for (const control of ["stick", "throttle"] as const) {
        const pieces = all.filter((t) => panelOwner(t.owner) === control);
        const points = Array.from(
          new Map(pieces.flatMap((t) => t.xyz).map((x) => [x.join(","), x])).values(),
        );
        expect(points.length).toBeGreaterThan(30);
        const lo = points.reduce(min),
          hi = points.reduce(max),
          pivot: V = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
        // Lower boot intentionally seats against the stationary collar. Test
        // stem/head above its designed mating band, against both side consoles,
        // outer canopy, dashboard, other lever and real panel blocks.
        const moving = points.filter((v) => v[1] > lo[1] + 0.052);
        const nearby = all.filter(
          (t) =>
            panelOwner(t.owner) !== control &&
            t.max[1] > lo[1] + 0.032 &&
            t.min.every((x, j) => x <= hi[j]! + 0.19) &&
            t.max.every((x, j) => x >= lo[j]! - 0.19),
        );
        expect(nearby.length).toBeGreaterThan(0);
        const changes: V[] =
          control === "throttle"
            ? [-0.12, 0.53].map((x) => [x, 0, 0])
            : [-1, 0, 1].flatMap((p) =>
                [-1, 0, 1].flatMap((y) =>
                  [-1, 0, 1].map((r) => [p * 0.3, r * 0.15, y * 0.28 + r * 0.18] as V),
                ),
              );
        const collisions = new Set<string>();
        for (const [pitch, yaw, roll] of changes)
          for (const v of moving) {
            const relative = Vector3.FromArray(sub(v, pivot));
            let from = v;
            for (let s = 1; s <= 6; s++) {
              const alpha = s / 6;
              const q = Quaternion.RotationYawPitchRoll(yaw * alpha, pitch * alpha, roll * alpha);
              const to = sum(pivot, relative.applyRotationQuaternion(q).asArray() as unknown as V);
              const hit = nearby.find((t) => intersects(from, to, t));
              if (hit) collisions.add(hit.owner);
              from = to;
            }
          }
        expect([...collisions], id + " " + control + " swept into").toEqual([]);
      }
    },
    45000,
  );
}
