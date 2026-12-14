import assert from "node:assert/strict";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { buildSiteGeometry, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide as side,
  roadSurface,
} from "@scenurgy/settlement-pack/frontier";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { native } from "../physics/static-contact-scene";
import { cutShoulder } from "../settlement/dry-cuts";
import { avenueWorld, blockOf } from "./site-avenue-world";
import { transport } from "./site-transport";

const signal = new AbortController().signal;
/** @param at - Exact station. @returns The expected native owner, independent of delivery order. */
const owner = (at: Cell) => ["frontier", ...blockOf(at)].join(":");

/** Select the first consecutive perpendicular cuts before inspecting any
 * geometry or collision result. Their common centre and one extra station
 * at either end must fit inside one native window. Neither a particular
 * turn, lot nor a successful physical result influences selection.
 * @param route - Independently recovered authorized recipe.
 * @returns One ordered arc and the shared page between the two cuts. */
function twoAxes(route: readonly Cell[]) {
  let prior: { i: number; axis: number } | undefined;
  for (const [i, p] of route.entries()) {
    const a = route[i - 1];
    if (!a || owner(p) === owner(a)) continue;
    const axis = a[0] === p[0] ? 1 : 0;
    if (prior && prior.axis !== axis) {
      const path = route.slice(Math.max(0, prior.i - 2), i + 2);
      const centre = blockOf(a);
      const central = path.every((at) => {
        const [x, z] = blockOf(at);
        return Math.max(Math.abs(x - centre[0]), Math.abs(z - centre[1])) <= 1;
      });
      if (central) return { path, centre };
    }
    prior = { i, axis };
  }
  throw Error("No two-axis arc in the issued street");
}

it("starts an independent remote walker only on real cold support; crosses both page axes and walks back after either delivery order", async () => {
  const { root, field, request, kit, avenue, plan, original } = await avenueWorld(true);
  const { path, centre } = twoAxes(avenue.cells);
  const pitch = plan.cellSize,
    steps = Math.ceil(pitch / siteWalker.stepMetres),
    stick = pitch / (steps * siteWalker.stepMetres);
  // This traveller belongs here. No movement from the local survey, no
  // represented journey across the unoccupied million-station gap.
  expect(path.every((p) => p[0] > 1_000_000 && field.sample(...p).road)).toBe(true);
  const baseMesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const rows = Array.from(
    { length: 25 },
    (_, i): Cell => [centre[0] + (i % 5) - 2, centre[1] + Math.floor(i / 5) - 2],
  );
  const cuts = new Set<string>();
  for (const [i, p] of path.entries()) {
    const a = path[i - 1];
    if (!a || owner(p) === owner(a)) continue;
    cuts.add(blockOf(a).join(":"));
    cuts.add(blockOf(p).join(":"));
  }
  const observations: string[][] = [];
  for (const reversed of [false, true]) {
    const logs = new Telemetry("test.avenue.remote", false),
      span = logs.start("test.avenue.arrival"),
      stream = transport(logs, kit);
    let complete = false;
    try {
      const read = await openFrontierReader(
        stream.pool,
        request,
        field,
        logs,
        logs.inject(span),
        root.catalog,
      );
      await native(async (scene, physics) => {
        const base = await prepareFrontierSolids(scene, field, baseMesh, signal);
        let current = true;
        const contacts = frontierContacts(scene, field, base, () => current);
        const leases: FrontierSolids[] = [];
        const target = new Map<string, SiteGeometry>();
        try {
          for (const cell of reversed ? [...rows].reverse() : rows) {
            const page = await read(cell, signal);
            assert.deepStrictEqual(page, buildFrontierBlock(field, cell));
            if (!page.geometry) throw Error("Missing remote owner");
            if (cuts.has(cell.join(":"))) target.set(cell.join(":"), page.geometry);
            leases.push(await prepareFrontierSolids(scene, field, page.geometry, signal, cell));
          }
          expect(stream.detached()).toBe(true);
          expect(contacts.admit(centre, leases), contacts.rejection).toBe(true);
          const active = contacts.ready;
          if (!active) throw Error("No live signed street");
          const { ground, origin, shift } = active;
          const state = ground.current();
          const members = physics
            .getBodies()
            .map((b) => state.owners.get(b))
            .sort();
          expect(members).toEqual(
            leases.flatMap((lease) => lease.solids.map((s) => s.owner)).sort(),
          );
          expect(members).not.toContain("survey:land");
          expect(ground.controller.snapshot()).toBeUndefined();
          expect(base.solids.every((s) => s.shape.live)).toBe(true);
          expect(origin.every(Number.isSafeInteger)).toBe(true);
          const coord = (at: Cell, axis: 0 | 1) =>
            (at[axis] + 0.5 - (centre[axis] + 0.5) * side) * pitch + shift[axis];
          const start = path[0];
          if (!start) throw Error("No eligible starting point");
          const y =
            roadSurface(field.sample(...start).y, false) +
            siteWalker.height / 2 +
            siteWalker.skinMetres;
          const placed = ground.controller.reset(state, [
            coord(start, 0),
            y + 0.11,
            coord(start, 1),
          ]);
          if (placed.kind !== "Placed") throw Error(JSON.stringify(placed));
          expect(placed.pose.support).toBe(owner(start));
          let ticks = 0;
          const denied = new Set<number>(),
            order: string[] = [];
          const round = [...path, ...[...path].reverse().slice(1)];
          for (const [i, at] of round.entries()) {
            const next = round[i + 1],
              pose = ground.controller.snapshot();
            if (!pose) throw Error("Lost signed traveller");
            expect(pose.tick).toBe(ticks);
            expect(pose.support).toBe(owner(at));
            order.push(pose.support);
            for (const axis of [0, 1] as const) {
              const actual = pose.centre[axis === 0 ? 0 : 2];
              expect(actual).toBeCloseTo(coord(at, axis), 8);
              expect(actual + origin[axis]).toBeCloseTo(
                (at[axis] + 0.5 - plan.size / 2) * pitch,
                7,
              );
            }
            if (!next) break;
            const [dx, dz] = [next[0] - at[0], next[1] - at[1]];
            expect(Math.abs(dx) + Math.abs(dz)).toBe(1);
            if (owner(at) !== owner(next)) {
              const cell = blockOf(at),
                mesh = target.get(cell.join(":"));
              if (!mesh) throw Error("Missing cut receipt");
              const local: Cell = [at[0] - side * cell[0], at[1] - side * cell[1]];
              const cut = cutShoulder(mesh, local, [dx, dz], 0.000125);
              await expect(prepareFrontierSolids(scene, field, cut, signal, cell)).rejects.toThrow(
                "Missing indexed avenue support",
              );
              expect(contacts.ready).toBe(active);
              expect(ground.controller.snapshot()).toBe(pose);
              denied.add(dx ? dx : 2 * dz);
            }
            for (let j = 1; j <= steps; j++) {
              ground.advance();
              const step = ground.controller.step(ground.current(), [dx * stick, dz * stick]);
              if (step.kind !== "Moved") throw Error(JSON.stringify({ at, next, j, step }));
              const t = j / steps,
                [x, h, z] = step.pose.centre;
              if (
                Math.abs(x - coord(at, 0) - dx * t * pitch) > 1e-7 ||
                Math.abs(z - coord(at, 1) - dz * t * pitch) > 1e-7 ||
                Math.abs(h - y) > 0.004 ||
                step.pose.support !== owner(t < 0.5 ? at : next)
              )
                throw Error(JSON.stringify({ at, next, j, pose: step.pose }));
              ticks++;
            }
          }
          expect(denied).toEqual(new Set([-2, -1, 1, 2]));
          expect(ticks).toBe(2 * (path.length - 1) * steps);
          expect(ticks).toBe(518);
          observations.push(order);
          // Expiring this signed authority cannot grant a fallback to the
          // retained survey or keep the old controller walking on stale data.
          const standing = ground.controller.snapshot();
          current = false;
          expect(contacts.ready).toBeUndefined();
          expect(ground.current().covered).toBeUndefined();
          ground.advance();
          expect(ground.controller.step(ground.current(), [1, 0]).kind).toBe("Incomplete");
          expect(ground.controller.snapshot()).toBe(standing);
          contacts.dispose();
          expect(physics.getBodies()).toHaveLength(0);
          expect(ground.current().covered).toBeUndefined();
        } finally {
          contacts.dispose();
          for (const lease of leases) lease.dispose();
          base.dispose();
        }
      });
      complete = true;
    } finally {
      stream.pool.dispose();
      logs.finish(span, complete ? "ok" : "error");
    }
  }
  expect(observations[0]).toEqual(observations[1]);
  expect(plan).toEqual(original.plan);
  expect(request).toEqual(original.request);
}, 30000);
