import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { buildSiteGeometry, type Cell } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  roadSection,
  roadSurface,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { native } from "../physics/static-contact-scene";
import { cutShoulder } from "../settlement/dry-cuts";
import { avenueWorld, blockOf } from "./site-avenue-world";

const signal = new AbortController().signal;
/** @param p - Integral station or block. @returns An exact two-axis lookup key. */
const key = (p: Cell) => p.join(":");

/** Follow independently sampled, original dry circulation only. The new
 * shortcut must not satisfy either of the two return legs by itself.
 * @param field - Confirmed field, including the separate signed route.
 * @param from - Actual local landing. @param to - Issued junction.
 * @returns The shortest cardinal chain from the local walker, both ends included. */
function oldStreet(field: SiteFrontier, from: Cell, to: Cell) {
  const seen = new Set([key(from)]),
    rows: Cell[][] = [[from]];
  for (const line of rows) {
    const tip = line.at(-1);
    if (!tip || seen.size > 1024) throw Error("No bounded junction");
    if (key(tip) === key(to)) return line;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next: Cell = [tip[0] + dx, tip[1] + dz];
      if (seen.has(key(next))) continue;
      seen.add(key(next));
      const t = field.sample(...next);
      if (t.road && !t.bridge && !t.water && (!t.port || t.port === field.plan.avenue?.port))
        rows.push([...line, next]);
    }
  }
  throw Error("Parent street lost a junction");
}

it("walks a complete issued street between its two junctions with the original survey actor, recooking evicted pages on return", async () => {
  const { field, kit, plan, avenue, districts } = await avenueWorld(false);
  const n = plan.size,
    pitch = plan.cellSize;
  const original = buildSiteGeometry(plan, "near", 0, n, undefined, kit.stock);
  const surfaces = await readSiteSurfaces(original, plan, signal);
  if (!surfaces) throw Error("No retained ground");
  await native(async (home) => {
    const local = await installSiteGround(home, plan, surfaces, signal);
    if (!local) throw Error("No local controller");
    try {
      const start = enterSiteGround(plan, local);
      if (!start) throw Error("No natural spawn");
      const station = (x: number) => Math.round(x / pitch + n / 2 - 0.5);
      const spawn: Cell = [station(start.pose.centre[0]), station(start.pose.centre[2])];
      const a = avenue.cells[0],
        b = avenue.cells.at(-1);
      if (!a || !b) throw Error("No junction pair");
      const loop = [
        ...oldStreet(field, spawn, a),
        ...avenue.cells.slice(1),
        ...oldStreet(field, spawn, b).reverse().slice(1),
      ];
      // Approach the two junctions in opposite orders, using the same live
      // controller. Returning to the survey is not permission to reset it.
      const journey = [...loop, ...[...loop].reverse().slice(1)];
      const surveyed = (at: Cell) => at.every((v) => v >= 0 && v < n);
      const owner = (at: Cell) => (surveyed(at) ? "survey:land" : "frontier:" + key(blockOf(at)));
      const stroke = Math.ceil(pitch / siteWalker.stepMetres),
        stick = pitch / (stroke * siteWalker.stepMetres);
      const { pathHalf } = roadSection(pitch);
      const visited = new Set<string>();
      let ticks = 0,
        evicted = 0,
        rebuilt = 0,
        rebases = 0,
        guarded = 0;
      await native(async (scene, physics) => {
        const base = await prepareFrontierSolids(scene, field, original, signal);
        const contacts = frontierContacts(scene, field, base, () => true, local);
        const pages = new Map<string, FrontierSolids>(),
          cooked = new Set<string>();
        /** Stage without disturbing the old bodies. Commit the complete
         * 25-page lease then promptly retire nonoverlapping resources.
         * @param centre - Block containing the actual actor.
         * @returns The remeasured active controller; never a synthetic spawn. */
        async function lease(centre: Cell) {
          const prev = contacts.ready;
          if (prev && key(prev.centre) === key(centre)) return prev;
          const prior = prev?.ground.controller.snapshot();
          const window = new Set<string>();
          const blocks: FrontierSolids[] = [];
          for (let j = -2; j <= 2; j++)
            for (let i = -2; i <= 2; i++) {
              const cell: Cell = [centre[0] + i, centre[1] + j],
                id = key(cell);
              window.add(id);
              let handle = pages.get(id);
              if (!handle) {
                const receipt = buildFrontierBlock(field, cell);
                handle = await prepareFrontierSolids(scene, field, receipt.geometry, signal, cell);
                pages.set(id, handle);
                if (cooked.has(id)) rebuilt++;
                cooked.add(id);
              }
              blocks.push(handle);
            }
          expect(pages.size).toBeLessThanOrEqual(30);
          if (!contacts.admit(centre, blocks))
            throw Error(JSON.stringify({ centre, ticks, rejection: contacts.rejection }));
          const next = contacts.ready;
          if (!next) throw Error("No active window");
          if (prev) {
            expect(prev.ground.current().covered).toBeUndefined();
            const after = next.ground.controller.snapshot();
            if (!prior || !after) throw Error("Handoff lost its active pose");
            expect(after.support).toBe(prior.support);
            expect(after.tick).toBe(prior.tick);
            expect(after.centre[0] + next.origin[0]).toBeCloseTo(
              prior.centre[0] + prev.origin[0],
              9,
            );
            expect(after.centre[2] + next.origin[1]).toBeCloseTo(
              prior.centre[2] + prev.origin[1],
              9,
            );
            expect(Math.abs(after.centre[1] - prior.centre[1])).toBeLessThanOrEqual(
              siteWalker.endpointError * 2 + 1e-6,
            );
            rebases++;
          }
          for (const [id, page] of pages)
            if (!window.has(id)) {
              page.dispose();
              pages.delete(id);
              evicted++;
            }
          expect(pages.size).toBe(25);
          return next;
        }
        try {
          for (const [i, at] of journey.entries()) {
            const active = await lease(blockOf(at)),
              ground = active.ground,
              pose = ground.controller.snapshot();
            if (!pose) throw Error("Actor dropped during rebase");
            expect(ground.current().tick).toBe(ticks);
            expect(pose.support).toBe(owner(at));
            if (i === 0) {
              // The original failing ray was (-58.352, -51.600) in the
              // former centre-relative frame. Keep the identical WORLD
              // point and the original short range on the measured street.
              const ray = createSolidRayQuery(
                scene,
                () => ground.current(),
                1,
                siteWalker.endpointError,
              );
              const x = -73.402 - active.origin[0],
                z = -66.65 - active.origin[1];
              const y = roadSurface(field.sample(-10, -9).y, false);
              expect(field.sample(-10, -9).road).toBe(true);
              expect(field.sample(-10, -8).road).toBe(true);
              expect(y).toBeCloseTo(0.07270217985234463, 9);
              for (const d of [-0.005, -0.000125, 0, 0.000125, 0.005]) {
                const hit = ray({
                  ...ground.current(),
                  from: [x, y + 0.03, z + d],
                  to: [x, y - 0.03, z + d],
                });
                if (hit.kind !== "Hit") throw Error(JSON.stringify({ x, z, d, hit }));
                const left = "frontier:-2:-2",
                  right = "frontier:-2:-1";
                expect(Math.abs(hit.position[1] - y)).toBeLessThan(0.004);
                expect(hit.normal[1]).toBeGreaterThanOrEqual(0.85);
                expect([left, right]).toContain(hit.owner);
                if (Math.abs(d) === 0.005) expect(hit.owner).toBe(d < 0 ? left : right);
              }
            }
            const expectedY =
              roadSurface(field.sample(...at).y, false) +
              siteWalker.height / 2 +
              siteWalker.skinMetres;
            expect(Math.abs(pose.centre[1] - expectedY)).toBeLessThan(0.004);
            expect(pose.centre[0] + active.origin[0]).toBeCloseTo((at[0] + 0.5 - n / 2) * pitch, 7);
            expect(pose.centre[2] + active.origin[1]).toBeCloseTo((at[1] + 0.5 - n / 2) * pitch, 7);
            visited.add(key(at));
            const next = journey[i + 1];
            if (!next) break;
            const dx = next[0] - at[0],
              dz = next[1] - at[1];
            expect(Math.abs(dx) + Math.abs(dz)).toBe(1);
            // At each issued junction an arriving short shoulder must
            // fail at staging, before it can consume a tick or remove a body.
            if (
              (key(at) === key(a) || key(at) === key(b)) &&
              field.sample(...next).port !== avenue.port
            ) {
              const cell = blockOf(at),
                receipt = buildFrontierBlock(field, cell).geometry;
              if (!receipt) throw Error("Uncovered junction");
              const localAt: Cell = [
                at[0] - cell[0] * frontierSide,
                at[1] - cell[1] * frontierSide,
              ];
              const cut = cutShoulder(receipt, localAt, [dx, dz], 0.000125);
              await expect(prepareFrontierSolids(scene, field, cut, signal, cell)).rejects.toThrow(
                "Missing indexed avenue support",
              );
              expect(contacts.ready).toBe(active);
              expect(ground.controller.snapshot()).toBe(pose);
              expect(ground.current().tick).toBe(ticks);
              guarded++;
            }
            // Only the original retained hub belongs to the old survey;
            // the first outside owner supplies BOTH new halves at the rim.
            const cut =
              surveyed(at) && !surveyed(next)
                ? pathHalf
                : !surveyed(at) && surveyed(next)
                  ? pitch - pathHalf
                  : pitch / 2;
            for (let j = 0; j < stroke; j++) {
              ground.advance();
              const r = ground.controller.step(ground.current(), [dx * stick, dz * stick]);
              if (r.kind !== "Moved")
                throw Error(
                  JSON.stringify({
                    at,
                    next,
                    j,
                    ticks,
                    r,
                    origin: active.origin,
                    pose: ground.controller.snapshot(),
                  }),
                );
              ticks++;
              const t = (j + 1) / stroke,
                distance = pitch * t;
              const permitted =
                distance === cut ? [owner(at), owner(next)] : [owner(distance < cut ? at : next)];
              const [x, y, z] = r.pose.centre;
              if (
                !permitted.includes(r.pose.support) ||
                Math.abs((at[0] + dx * t + 0.5 - n / 2) * pitch - x - active.origin[0]) > 1e-7 ||
                Math.abs((at[1] + dz * t + 0.5 - n / 2) * pitch - z - active.origin[1]) > 1e-7 ||
                ((!surveyed(at) || !surveyed(next)) && Math.abs(y - expectedY) > 0.004)
              )
                throw Error(
                  JSON.stringify({ at, next, j, ticks, permitted, expectedY, pose: r.pose }),
                );
            }
          }
          expect(contacts.returnToSurvey()).toBe(true);
          expect(physics.getBodies()).toHaveLength(0);
          const recovered = local.controller.snapshot();
          expect(recovered?.support).toBe(start.pose.support);
          for (const axis of [0, 2] as const)
            expect(recovered?.centre[axis]).toBeCloseTo(start.pose.centre[axis], 7);
        } finally {
          contacts.dispose();
          for (const page of pages.values()) page.dispose();
          base.dispose();
        }
      });
      expect(avenue.cells.every((p) => visited.has(key(p)))).toBe(true);
      expect(districts.some((p) => p.port !== avenue.port && visited.has(key(p.front)))).toBe(true);
      expect(guarded).toBe(2);
      expect(rebases).toBeGreaterThan(1);
      expect(rebuilt).toBeGreaterThan(0);
      expect(evicted).toBeGreaterThan(0);
      expect(ticks).toBe(stroke * (journey.length - 1));
      // Keep this known route from degenerating into a shorter smoke
      // test if an old street, chapter of the route or return disappears.
      expect({ ticks, rebases, rebuilt, evicted, issued: avenue.cells.length }).toEqual({
        ticks: 13120,
        rebases: 44,
        rebuilt: 157,
        evicted: 220,
        issued: 126,
      });
    } finally {
      local.dispose();
    }
  });
}, 60000);
