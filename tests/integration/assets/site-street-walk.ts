import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect } from "vitest";
import type { Scene } from "@babylonjs/core/scene";
import type { SiteGeometry, Cell } from "@scenurgy/settlement-pack";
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
  type FrontierReady,
} from "../../../apps/client/rendering/site/frontier-contact";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { native } from "../physics/static-contact-scene";
import { cutShoulder } from "../settlement/dry-cuts";
import { blockOf } from "./site-avenue-world";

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

interface StreetTrip {
  readonly loop: readonly Cell[];
  readonly counts: {
    readonly ticks: number;
    readonly rebases: number;
    readonly rebuilt: number;
    readonly evicted: number;
    readonly issued: number;
  };
}

/** Exercise both sides of both junctions, without changing the original
 * survey identity. This path constructs each signed page directly; work
 * queue and ownership-transfer tests live separately.
 * @param field - Exact post-recovery projection.
 * @param original - Retained near packet passed to both native scenes.
 * @param onEntry - Mandatory first-window ray assertions, before any tick.
 * @returns Counts and the ordered circuit walked in both directions. */
export async function walkStreet(
  field: SiteFrontier,
  original: SiteGeometry,
  onEntry: (scene: Scene, active: FrontierReady) => void,
): Promise<StreetTrip> {
  const { plan } = field;
  const { avenue, districts } = plan;
  if (!avenue || !districts) throw Error("Missing commissioned street");
  const n = plan.size,
    pitch = plan.cellSize;
  const result: { trip?: StreetTrip } = {};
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
            if (i === 0) onEntry(scene, active);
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
            // On the interior, two measured flat hubs may be separated by
            // a ramp. The upright capsule touches that plane off-centre.
            const rise =
              surveyed(at) && surveyed(next)
                ? field.sample(...next).y - field.sample(...at).y
                : undefined;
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
              if (rise !== undefined) {
                const run = pitch - 2 * pathHalf,
                  fraction = Math.min(1, Math.max(0, (distance - pathHalf) / run)),
                  lift =
                    fraction > 0 && fraction < 1
                      ? siteWalker.radius * (Math.hypot(1, rise / run) - 1)
                      : 0;
                const profile = expectedY + rise * fraction + lift;
                if (Math.abs(y - profile) > 0.004)
                  throw Error(JSON.stringify({ at, next, j, ticks, profile, pose: r.pose }));
              }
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
          expect(contacts.ready).toBeUndefined();
          expect(physics.getBodies()).toHaveLength(0);
          const recovered = local.controller.snapshot();
          expect(recovered?.support).toBe(start.pose.support);
          expect(recovered?.centre[1]).toBeCloseTo(start.pose.centre[1], 3);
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
      result.trip = {
        loop,
        counts: { ticks, rebases, rebuilt, evicted, issued: avenue.cells.length },
      };
    } finally {
      local.dispose();
    }
  });
  if (!result.trip) throw Error("Incomplete street trial");
  return result.trip;
}
