import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import {
  sitePose,
  sitePedestrian,
  siteRangeBehavior,
  type SitePlacement,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import { expect } from "vitest";

/** @param mesh - Whole, possibly multi-page, received survey.
 * @param role - Resolved owner, orientation and grade. No planner route, local
 * recipe or stable random key is used to place the probes.
 * @returns Geometric observations at a common station just inside all terminal
 * caps. Read both the far visual and the near authoritative contact stream. */
export function surveyFork(mesh: SiteGeometry, role: SitePlacement) {
  const { size, cellSize } = mesh.coverage;
  const pose = sitePose(role, cellSize);
  const origin = new Vector3(
    pose.x - (size * cellSize) / 2,
    role.y,
    pose.z - (size * cellSize) / 2,
  );
  const angle = (pose.turn * Math.PI) / 2;
  const forward = new Vector3(-Math.round(Math.sin(angle)), 0, -Math.round(Math.cos(angle)));
  const east = new Vector3(-forward.z, 0, forward.x);
  const faces: { slot: string; a: Vector3; b: Vector3; c: Vector3 }[] = [];
  const ends = new Map<string, { low: number; high: number; axial: number; base: number }>();
  for (const b of mesh.batches) {
    const vertex = (k: number) => Vector3.FromArray(b.positions, 3 * Number(b.indices[k]));
    for (const p of b.parts) {
      if (p.owner !== role.id) continue;
      const behavior = siteRangeBehavior(b, p);
      if (!behavior.solid || !behavior.opaque) throw Error("Nonphysical rock");
      const end = p.part.endsWith(":endwall") ? p.part.slice(0, -"endwall".length) : undefined;
      for (let k = p.firstFace * 3; k < (p.firstFace + p.faceCount) * 3; k += 3) {
        const f = { slot: p.part, a: vertex(k), b: vertex(k + 1), c: vertex(k + 2) };
        faces.push(f);
        if (!end) continue;
        for (const v of [f.a, f.b, f.c]) {
          const point = v.subtract(origin);
          const x = Vector3.Dot(point, east),
            s = Vector3.Dot(point, forward);
          const data = ends.get(end) ?? {
            low: Infinity,
            high: -Infinity,
            axial: s,
            base: Infinity,
          };
          if (Math.abs(data.axial - s) > 0.0001) throw Error("Uncertain terminal plane");
          data.low = Math.min(data.low, x);
          data.high = Math.max(data.high, x);
          data.base = Math.min(data.base, point.y);
          ends.set(end, data);
        }
      }
    }
  }
  expect(ends.size).toBeGreaterThanOrEqual(2);
  // Use the shallowest real closure, not a fixed lane count or a split row
  // copied from the generator. At the end of each axis, the nearest opaque
  // interface in either horizontal direction must belong to that same exit.
  const run = Math.min(...Array.from(ends.values(), (d) => d.axial)) - 0.68;
  const up = Vector3.Up();

  function read(eye: Vector3, dir: Vector3) {
    const ray = new Ray(eye, dir, 64, 1e-7);
    let part = "";
    for (const { slot, a, b, c } of faces) {
      const hit = ray.intersectsTriangle(a, b, c);
      if (!hit || hit.distance <= 0 || hit.distance >= ray.length) continue;
      ray.length = hit.distance;
      part = slot;
    }
    if (!part) throw Error("Open branch at " + eye.toString() + " to " + dir.toString());
    return { distance: ray.length, part };
  }
  const floors = Array.from(ends, ([prefix, d]) => {
    const x = (d.low + d.high) / 2;
    const from = origin
      .add(east.scale(x))
      .add(forward.scale(run))
      .add(up.scale(d.base + 1.2));
    const floor = read(from, up.negate()),
      roof = read(from, up),
      cap = read(from, forward);
    expect([floor.part, roof.part, cap.part]).toEqual(
      ["floor", "vault", "endwall"].map((k) => prefix + k),
    );
    expect(roof.distance + floor.distance).toBeGreaterThan(
      sitePedestrian.height + sitePedestrian.skinMetres,
    );
    expect(cap.distance).toBeCloseTo(d.axial - run, 4);
    const left = read(from, east.negate()),
      right = read(from, east);
    expect([left.part, right.part]).toEqual([prefix + "west", prefix + "east"]);
    const cover = read(from.add(up.scale(10)), up.negate());
    expect(cover.part).toBe("mantle");
    expect(10 - cover.distance - roof.distance).toBeGreaterThan(0.3);
    expect(Math.min(left.distance, right.distance)).toBeGreaterThan(
      sitePedestrian.radius + sitePedestrian.skinMetres,
    );
    return {
      prefix,
      x,
      low: x - left.distance,
      high: x + right.distance,
      fall: origin.y - from.y + floor.distance,
    };
  }).sort((a, b) => a.x - b.x);
  // A shared hall with several labelled back walls is *not* a fork. Require
  // measured material thickness between the closest inner walls of each pair.
  for (const [j, room] of floors.entries()) {
    const next = floors[j + 1];
    if (next) expect(next.low - room.high).toBeGreaterThan(0.01);
    expect(room.fall).toBeGreaterThan(3.6);
  }
  return { floors, faces: faces.length };
}
