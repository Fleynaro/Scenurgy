import { assert, expect } from "vitest";
import { sitePathLiftM, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  frontierSide as side,
  type SiteFrontier,
  buildFrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { verifyStreetWindow } from "./street-seams";
import { corners } from "./street-lanes";
import { projection } from "./slope-evidence";
import { fingerprint } from "./wet-rim";
import type { measureHillside } from "./oblique-escrow";
type Audit = ReturnType<typeof measureHillside>;
type Page = { mesh: SiteGeometry; offset: Cell; address: Cell };
function mid(a: Cell | undefined, b: Cell | undefined): Cell {
  assert(a && b);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Reconstruct the real axis from opposite indexed lane edges at each
 * longitudinal cut. Use the shared edges of the two half-lanes on the
 * rounded bend. The terrace lip belongs to the building owner. It is not a
 * substitute sample from a cardinal road or a centreline extrapolation. */
function waypoints(a: Audit, pages: Page[], pitch: number) {
  const { lot, axis, cross, hub, port, chart, centre } = a;
  const entry: Cell[] = [],
    cuts = new Map<number, number[]>();
  const lane = new Map<string, Cell>(),
    other = new Set<string>();
  const [u, v] = [hub[axis], hub[cross]],
    origin = (d: number) => (d + 0.5) * side - 0.5;
  const orientation = Math.sign(port.at[cross] - v);
  const offset = (p: Cell): Cell => [
    (p[0] - origin(centre[0])) * pitch,
    (p[1] - origin(centre[1])) * pitch,
  ];
  const prefix = ["street", "bend", "lane", ...hub].join(".") + ".";
  for (const {
    mesh,
    offset: [ox, oz],
  } of pages)
    for (const b of mesh.batches)
      for (const run of b.parts) {
        const door = run.owner === lot.item.id && run.part === "frontage.walk";
        const front = run.part.startsWith("street.promenade.") && run.part.includes(".lane.");
        const bend = run.part.startsWith(prefix);
        if (!door && !front && !bend) continue;
        for (const [x, y, z] of corners(b, run)) {
          assert(Math.abs(y - lot.item.y - sitePathLiftM) < 0.0001);
          const p: Cell = [x + ox, z + oz];
          if (door) entry.push(p);
          if (bend) {
            if (run.part.endsWith(".2")) lane.set(p.join(), p);
            else other.add(p.join());
          }
          if (front) {
            const cut = p[axis] / pitch + origin(centre[axis]) + 0.5;
            const k = Math.round(cut);
            if (Math.abs(cut - k) > 1e-5) continue;
            const at = cuts.get(k) ?? [];
            at.push(p[cross]);
            cuts.set(k, at);
          }
        }
      }
  expect(entry).toHaveLength(12);
  const door = mid(entry[0], entry[5]),
    throat = mid(entry[1], entry[2]),
    lip = mid(entry[7], entry[8]);
  const length = (p: Cell, q: Cell) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const corner = [...lane.values()]
    .filter((p) => other.has(p.join()))
    .sort((p, q) => p[axis] - q[axis] + orientation * (p[cross] - q[cross]));
  expect(corner).toHaveLength(6);
  const centreline = (k: number): Cell => {
    const vs = cuts.get(k);
    assert(vs && vs.length >= 4);
    return chart((k - 0.5 - origin(centre[axis])) * pitch, (Math.max(...vs) + Math.min(...vs)) / 2);
  };
  const head = lot.front[axis];
  const route = [lip, mid(centreline(head), centreline(head + 1))];
  for (let k = head + 1; k < u; k++) route.push(centreline(k));
  const first = corner[0];
  assert(first);
  expect(length(centreline(u), first)).toBeLessThan(0.0001);
  route.push(...corner, offset(chart(u, v + orientation * 3)));
  if (length(door, throat) > 0.8) route.unshift(throat);
  const target = route[0];
  assert(target);
  const t = 0.7 / length(door, target);
  assert(t < 1);
  const start: Cell = [door[0] + t * (target[0] - door[0]), door[1] + t * (target[1] - door[1])];
  return { start, route, offset };
}

/** @param field - Recovered signed district.
 * @param raw - Uncommissioned terrain field. @param audit - Its escrow.
 * @returns One real, closed journey on the existing native 25-block lease.
 * There is no teleport, custom floor, collision proxy or visual-only apron. */
export async function checkStreetWalk(field: SiteFrontier, raw: SiteFrontier, audit: Audit) {
  const { centre, lot, wetPoints } = audit,
    pitch = field.plan.cellSize;
  const pages: Page[] = [];
  let ticks = 0,
    distance = 0,
    wetPages = 0,
    probes = 0,
    naturalRise = 0;
  const peak = await verifyStreetWindow(
    field,
    centre,
    undefined,
    undefined,
    (ready, scene) => {
      const { ground, shift } = ready;
      expect(ready.water).toBeGreaterThan(0);
      const { start, route, offset } = waypoints(audit, pages, pitch);
      const far = pages.map((p) => {
        const mesh = buildFrontierBlock(field, p.address, "far").geometry;
        assert(mesh);
        return { ...p, mesh };
      });
      const check = waypoints(audit, far, pitch);
      expect(check.start).toEqual(start);
      expect(check.route).toEqual(route);
      const top = projection(pages, pitch),
        lows = projection(far, pitch);
      const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
      const shoot = ([x, z]: Cell, y: number) =>
        ray({
          ...ground.current(),
          from: [x + shift[0], y + 0.025, z + shift[1]],
          to: [x + shift[0], y - 0.02, z + shift[1]],
        });
      const bearing = (m: Cell, y: number) => {
        const hit = shoot(m, y);
        assert(
          hit.kind === "Hit" && Math.abs(hit.position[1] - y) < 0.004 && hit.normal[1] > 0.75,
          JSON.stringify({ hit, m, y }),
        );
      };
      const wetStamp = (mesh: SiteGeometry) =>
        fingerprint({ ...mesh, batches: mesh.batches.filter((b) => b.material === "water") });
      // Fingerprint the water streams of every page, including empty pages.
      // Probe uncommissioned soil between stations, not just the grade pins.
      for (const [k, { mesh, address, offset: shiftM }] of pages.entries()) {
        const coarse = far[k];
        assert(coarse);
        const virgin = buildFrontierBlock(raw, address).geometry;
        assert(virgin);
        expect(wetStamp(mesh)).toBe(wetStamp(virgin));
        expect(wetStamp(coarse.mesh)).toBe(wetStamp(virgin));
        if (!virgin.batches.some((b) => b.material === "water")) continue;
        wetPages++;
        const unbuilt = projection([{ mesh: virgin, offset: shiftM }], pitch);
        for (let i = 1; i < side - 2; i++)
          for (let j = 1; j < side - 2; j++) {
            const x = address[0] * side + i,
              z = address[1] * side + j;
            const ring: Cell[] = [
              [x, z],
              [x + 1, z],
              [x, z + 1],
              [x + 1, z + 1],
            ];
            if (
              ring.some((p) => {
                const u = field.sample(...p);
                return u.road || u.water || u.excluded || u.y !== raw.sample(...p).y;
              })
            )
              continue;
            const p = offset([x, z]),
              q = offset([x + 0.64, z + 0.37]);
            const first = unbuilt(...p),
              prior = unbuilt(...q);
            assert(first && prior);
            if (first.part !== "ground" || prior.part !== "ground") continue;
            expect(top(...q)).toEqual(prior);
            expect(lows(...q)).toEqual(prior);
            const rise = Math.abs(first.y - prior.y);
            if (rise < 0.12) continue;
            naturalRise = Math.max(rise, naturalRise);
            probes++;
            bearing(q, prior.y);
          }
      }
      expect(wetPages).toBeGreaterThanOrEqual(4);
      expect(probes).toBeGreaterThan(2);
      for (const p of audit.foundation) {
        const m = offset(p);
        const t = top(...m);
        assert(t && Math.abs(t.y - lot.item.y) < 0.001);
        expect(lows(...m)).toEqual(t);
        bearing(m, t.y);
      }
      for (const p of wetPoints) {
        const m = offset(p),
          water = top(...m);
        assert(water && ["water", "shallows"].includes(water.part));
        expect(lows(...m)).toEqual(water);
        expect(shoot(m, water.y).kind).toBe("Miss");
      }
      const level = lot.item.y + sitePathLiftM;
      const active = ground.controller.reset(ground.current(), [
        start[0] + shift[0],
        level + 1.1,
        start[1] + shift[1],
      ]);
      assert(active.kind === "Placed");
      expect(active.pose.support).toBe("district:" + lot.item.id);
      const move = (p: Cell) => {
        const pose = ground.controller.snapshot();
        assert(pose);
        const x = p[0] + shift[0],
          z = p[1] + shift[1];
        const dx = x - pose.centre[0],
          dz = z - pose.centre[2];
        const run = Math.hypot(dx, dz),
          n = Math.ceil(run / siteWalker.stepMetres);
        for (let i = 0; i < n; i++) {
          ground.advance();
          ticks++;
          const step = ground.controller.step(ground.current(), [
            dx / (n * siteWalker.stepMetres),
            dz / (n * siteWalker.stepMetres),
          ]);
          if (step.kind !== "Moved") throw Error(JSON.stringify({ ticks, step, pose, p }));
          if (Math.abs(step.pose.centre[1] - active.pose.centre[1]) > 0.008)
            throw Error("Lost raised pavement " + JSON.stringify({ ticks, step, p }));
        }
        distance += run;
        const done = ground.controller.snapshot();
        assert(done && Math.hypot(x - done.centre[0], z - done.centre[2]) < 0.0001);
      };
      for (const p of route) move(p);
      expect(ground.controller.snapshot()?.support).toMatch(/^frontier:/u);
      for (const p of route.slice(0, -1).reverse()) move(p);
      move(start);
      expect(ground.controller.snapshot()?.support).toBe(active.pose.support);
      expect(ground.current().tick).toBe(ticks);
      expect(distance).toBeGreaterThan(70);
    },
    (address, mesh) => {
      pages.push({
        address,
        mesh,
        offset: [(address[0] - centre[0]) * side * pitch, (address[1] - centre[1]) * side * pitch],
      });
    },
  );
  return { ticks, distance, peak, wetPages, probes, naturalRise };
}
