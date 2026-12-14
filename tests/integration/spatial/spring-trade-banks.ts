import { expect } from "vitest";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import { frontierSide as side, supportsTributary } from "@scenurgy/settlement-pack/frontier";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import {
  prepareFrontierSolids,
  type FrontierReady,
} from "../../../apps/client/rendering/site/frontier-contact";
import type { TradeSurvey } from "./spring-trade-world";
import { type northLease, contactBudget } from "./north-lease";
import { blockOf } from "../assets/site-avenue-world";
import { bankFaces } from "../settlement/tributary-earth";

/** @param survey - Exact worker proposal read under a cold signed issue.
 * @param scene - The traveller's own current native bindings.
 * @param window - The active actor window at the end of the signed street.
 * @param signal - Same active lease fence.
 * @param lease - This window's stock and transferred streams, not another
 * lens recentered on the wet course. @returns Measurements at every spring
 * midpoint and both dry sides. Never relocate the player for a probe. */
export async function checkLiveBanks(
  { field, run, plan }: TradeSurvey,
  scene: Scene,
  window: FrontierReady,
  lease: Awaited<ReturnType<typeof northLease>>,
  signal: AbortSignal,
) {
  const { cellSize: pitch } = plan;
  const active = () => window.ground.current();
  const query = createSolidRayQuery(scene, active, 1, siteWalker.endpointError);
  const local = (s: number, i: 0 | 1) =>
    (s + 0.5 - (window.centre[i] + 0.5) * side) * pitch + window.shift[i];
  function ray(p: Cell, y: number) {
    const x = local(p[0], 0),
      z = local(p[1], 1);
    return query({ ...active(), from: [x, y + 0.04, z], to: [x, y - 0.04, z] });
  }
  const pages = new Map<string, SiteGeometry>();
  function inspect(p: Cell) {
    // A vertex may sit on up to four page boundaries. The signs of the
    // offsets matter for negative coordinates; always floor, never truncate.
    for (const dx of [-1, 0])
      for (const dz of [-1, 0]) {
        const cell: Cell = [Math.floor((p[0] + dx) / side), Math.floor((p[1] + dz) / side)];
        const id = cell.join(":");
        if (pages.has(id)) continue;
        const geometry = lease.mesh([cell[0] * side, cell[1] * side]);
        expect(supportsTributary(field, cell, geometry)).toBe(true);
        pages.set(id, geometry);
      }
  }
  const dry = new Set<string>();
  let wet = 0,
    peak = 0;
  let corner: Cell | undefined;
  for (const [i, p] of run.cells.entries()) {
    inspect(p);
    const prev = run.cells[i - 1];
    if (!prev) continue;
    const level = (field.sample(...prev).y + field.sample(...p).y) / 2;
    const mid: Cell = [(prev[0] + p[0]) / 2, (prev[1] + p[1]) / 2];
    expect(ray(mid, level).kind).toBe("Miss");
    wet++;
    for (const sign of [-1, 1]) {
      const q: Cell = [p[0] + sign * (p[1] - prev[1]), p[1] - sign * (p[0] - prev[0])];
      const t = field.sample(...q);
      if (t.water) continue;
      inspect(q);
      const hit = ray(q, t.y);
      if (hit.kind !== "Hit") throw Error(JSON.stringify({ q, t, hit }));
      const faces = bankFaces(q, pitch, pages);
      expect(faces.map((h) => h.owner)).toContain(hit.owner);
      for (const h of faces) expect(Math.abs(h.y - t.y)).toBeLessThan(0.00001);
      peak = Math.max(peak, Math.abs(hit.position[1] - t.y));
      expect(peak, JSON.stringify({ q, t, hit })).toBeLessThan(0.004);
      expect(hit.position[1]).toBeGreaterThan(level);
      dry.add(q.join(":"));
      corner ??= q;
    }
  }
  expect(wet).toBe(run.cells.length - 1);
  expect(dry.size).toBeGreaterThan(4);
  if (!corner) throw Error("No dry measured side");
  // Move a genuine *dry* corner only. Wet profiles, graph and all owner
  // names still match: neither a water-only test nor an owner census can
  // disprove this altered support. Reject before replacing the real cook.
  const cell = blockOf(corner);
  const damaged = structuredClone(lease.mesh(corner));
  const metric = (axis: 0 | 1) =>
    Math.fround((corner[axis] + 0.5 - (cell[axis] + 0.5) * side) * pitch);
  let edits = 0;
  for (const b of damaged.batches) {
    if (b.material !== "earth") continue;
    for (let i = 0; i < b.positions.length; i += 3)
      if (b.positions[i] === metric(0) && b.positions[i + 2] === metric(1)) {
        b.positions[i + 1] = Number(b.positions[i + 1]) + 0.027;
        edits++;
      }
  }
  expect(edits).toBeGreaterThan(0);
  expect(supportsTributary(field, cell, damaged)).toBe(true);
  const before = window.ground.controller.snapshot();
  await expect(
    prepareFrontierSolids(scene, field, damaged, signal, cell, undefined, contactBudget(damaged)),
  ).rejects.toThrow("Displaced bank corner");
  expect(lease.contacts.ready).toBe(window);
  expect(window.ground.controller.snapshot()).toEqual(before);
  const t = field.sample(...corner);
  const after = ray(corner, t.y);
  if (after.kind !== "Hit") throw Error("Lost original dry bank");
  expect(Math.abs(after.position[1] - t.y)).toBeLessThan(0.004);
  return { wet, dry: dry.size, peak, pages: pages.size };
}
