import { expect } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import {
  sitePose,
  siteRangeBehavior,
  type SiteGeometry,
  type SitePlan,
  type SitePlacement,
} from "@scenurgy/settlement-pack";
/** No plan metadata contains the well or hand of this assembly.
 * Recover both from the physical edge planes and visit private rooms
 * on opposite sides after ascending from the World-facing street. */
export function apartmentWalk(
  plan: SitePlan,
  mesh: SiteGeometry,
  host: SitePlacement,
  count: number,
  inspectOnly = false,
) {
  const pose = sitePose(host, plan.cellSize),
    angle = (pose.turn * Math.PI) / 2;
  const c = Math.round(Math.cos(angle)),
    s = Math.round(Math.sin(angle));
  const centre = (plan.cellSize * plan.size) / 2,
    ox = pose.x - centre,
    oz = pose.z - centre;
  function measure(part: string, occupant?: string) {
    let x = Infinity,
      X = -Infinity,
      z = Infinity,
      Z = -Infinity,
      y = Infinity;
    for (const batch of mesh.batches)
      for (const run of batch.parts) {
        if (occupant ? run.owner !== occupant : run.owner !== host.id || run.part !== part)
          continue;
        if (!occupant)
          expect(siteRangeBehavior(batch, run)).toMatchObject({ solid: true, opaque: true });
        for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i++) {
          const index = batch.indices[i];
          if (index === undefined) throw Error("Missing vertex");
          const a = batch.positions[index * 3],
            b = batch.positions[index * 3 + 1],
            d = batch.positions[index * 3 + 2];
          if (a === undefined || b === undefined || d === undefined) throw Error("Invalid XYZ");
          const u = (a - ox) * c - (d - oz) * s,
            v = (a - ox) * s + (d - oz) * c;
          x = Math.min(u, x);
          X = Math.max(u, X);
          z = Math.min(v, z);
          Z = Math.max(v, Z);
          y = Math.min(b, y);
        }
      }
    if (!Number.isFinite(x + X + z + Z + y)) throw Error("Missing " + part);
    return { x: (x + X) / 2, z: (z + Z) / 2, left: x, right: X, rear: z, Z, y };
  }
  const a = measure("common.f0.flank0.wall"),
    b = measure("common.f0.flank1.wall");
  const axis = (a.x + b.x) / 2,
    sign = Math.sign(axis),
    end = a.Z + 1.12;
  const route: { key: string; point: Vec3 }[] = [];
  for (let i = 0; i < host.floors; i++) {
    const root = "common.f" + String(i) + ".",
      y = measure(root + "flank0.wall").y;
    const key = "w0.f" + String(i) + ".slab." + (i ? "floor" : "stone");
    measure(key);
    const toward = (x: number, z: number) =>
      route.push({ key, point: [ox + c * x + s * z, y, oz - s * x + c * z] });
    const rooms = [0, 1].map((bank) =>
      Array.from({ length: count / 2 }, (_, j) =>
        measure(root + "socket.b" + String(bank) + "u" + String(j) + ".transom.wall"),
      ),
    );
    const visit = (bank: number) => {
      const name = String(i + 1) + (bank ? ".right.1" : ".left.1");
      const child = plan.placed.find((p) => p.socket?.owner === host.id && p.socket.name === name);
      const gate = rooms[bank]?.[0];
      if (!child || !gate) return;
      const piece = measure("", child.id);
      expect(piece.y).toBeCloseTo(y, 5);
      // The actual four sides of the delivered furniture, not guessed
      // radius or plan metadata. Start and end at the threshold, circle
      // the owner and return without a reset or change of storey.
      const r = 0.56;
      const enter = bank ? piece.left - r : piece.right + r,
        back = bank ? piece.right + r : piece.left - r;
      if (inspectOnly) {
        // Follow the measured clear line to look at the actual body.
        // Usable support does not require an orbit around every item.
        toward(piece.x, gate.z);
        toward(enter, gate.z);
        return true;
      }
      const farZ = piece.z < gate.z ? piece.rear - r : piece.Z + r;
      expect(Math.max(piece.rear - gate.z, gate.z - piece.Z)).toBeGreaterThan(r);
      toward(enter, gate.z);
      toward(back, gate.z);
      toward(back, farZ);
      toward(enter, farZ);
      toward(enter, gate.z);
      return true;
    };
    if (i) {
      toward(axis, -end);
      const far = rooms[sign < 0 ? 0 : 1]?.[0],
        near = rooms[sign > 0 ? 0 : 1]?.at(-1);
      if (!far || !near) throw Error("Missing private doorway");
      const outside = (far.x + (sign > 0 ? b.x : a.x)) / 2;
      toward(outside, -end);
      toward(outside, far.z);
      if (!visit(sign < 0 ? 0 : 1)) toward(far.x + sign * 1.3, far.z);
      toward(outside, far.z);
      toward(outside, -end);
      toward(0, -end);
      const opposite = sign < 0 ? 1 : 0;
      const first = rooms[opposite]?.[0];
      const hasFirst = plan.placed.some(
        (p) =>
          p.socket?.owner === host.id &&
          p.socket.name === String(i + 1) + (opposite ? ".right.1" : ".left.1"),
      );
      const target = hasFirst && first ? first : near;
      toward(0, target.z);
      if (!visit(opposite)) toward(target.x - sign * 1.3, target.z);
      if (i === host.floors - 1) break;
      toward(0, target.z);
    }
    toward(0, end);
    toward(axis, end);
  }
  return route;
}
