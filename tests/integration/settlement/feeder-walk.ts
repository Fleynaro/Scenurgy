import { expect } from "vitest";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { frontierBasis, inFrontierBasis } from "../../../apps/client/rendering/site/frontier-basis";
import type { Scene } from "@babylonjs/core/scene";
import type {
  Cell,
  SiteSketch,
  SitePlan,
  SiteRequest,
  SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide as side,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import { siteWalker, type SiteGround } from "../../../apps/client/rendering/site/native-ground";
import {
  type frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";

interface Survey {
  readonly plan: SitePlan;
  readonly request: SiteRequest;
  readonly field: SiteFrontier;
  readonly plot: StreetPlot;
}
const cellOf = ([x, z]: Cell): Cell => [Math.floor(x / side), Math.floor(z / side)];
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** A signed grant without station hints. The local transport network exists
 * only because two occupied doors must be connected by it. */
export function noRoad({ pitch, sign }: { pitch: number; sign: 1 | -1 }): SiteSketch {
  return {
    size: 19,
    cellSize: pitch,
    style: { period: 0.69, richness: 0.43, hue: 172 },
    relief: 0.85,
    vegetation: 0.24,
    rivers: 0,
    lakes: 0,
    courses: [],
    samples: [],
    items: [
      { id: "inn", form: "house", pin: [5, 7] },
      { id: "hall", form: "house", pin: [12, 12] },
    ],
    links: [{ from: "inn", to: "hall", kind: "connect", distance: 1 }],
    frontages: [
      {
        id: "junction",
        type: "built:Housing",
        min: sign > 0 ? [19, 0] : [0, -14],
        end: sign > 0 ? [33, 19] : [19, 0],
        count: [1, 1],
        floors: [1, 1],
      },
    ],
  };
}

/** Reconstruct the exterior from the actual sampled road graph. Following
 * lane labels or teleporting from the known rim to the lot would conceal
 * missing turn stations. Every call below is one ordinary legal walker tick. */
export function walkUp(a: Survey, centre: Cell, ground: SiteGround, shift: Cell, scene: Scene) {
  const { plan, field, plot, request } = a;
  if (!plan.feeders) return;
  expect(request.samples).toEqual([]);
  expect(request.links.some((l) => l.kind === "connect")).toBe(true);
  const route = plan.feeders.find((f) => f.port === plot.port);
  if (!route) throw Error("missing road source");
  const { size, cellSize: pitch } = plan;
  const local = route.cells.map((i): Cell => [i % size, Math.floor(i / size)]);
  const first = local[0],
    mouth = local.at(-1);
  if (!first || !mouth) throw Error("empty route");
  const queue: Cell[][] = [[mouth]],
    seen = new Set([mouth.join(":")]);
  let walk: Cell[] | undefined;
  while (queue.length && seen.size < 90) {
    const chain = queue.shift(),
      at = chain?.at(-1);
    if (!at || !chain) throw Error("lost approach");
    if (same(at, plot.front)) {
      walk = [...local, ...chain.slice(1)];
      break;
    }
    for (const [dx, dz] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const) {
      const next: Cell = [at[0] + dx, at[1] + dz];
      const t = field.sample(...next),
        key = next.join(":");
      if (!seen.has(key) && t.port === plot.port && t.road && !t.water) {
        seen.add(key);
        queue.push([...chain, next]);
      }
    }
  }
  if (!walk) throw Error("signed street is disconnected from dwelling");
  const coord = (q: number, axis: 0 | 1) =>
    (q + 0.5 - (centre[axis] + 0.5) * side) * pitch + shift[axis];
  const cx = 0,
    cz = 1;
  const origin = ground.controller.reset(ground.current(), [
    coord(first[0], cx),
    field.sample(...first).y + 1.15,
    coord(first[1], cz),
  ]);
  if (origin.kind !== "Placed") throw Error(JSON.stringify(origin));
  expect(origin.pose.support).toBe("survey:land");
  const ticks = Math.ceil(pitch / siteWalker.stepMetres);
  const stick = pitch / (ticks * siteWalker.stepMetres);
  function follow(points: Cell[]) {
    for (let i = 1; i < points.length; i++) {
      const prior = points[i - 1],
        next = points[i];
      if (!prior || !next) throw Error("truncated approach");
      const dx = next[0] - prior[0],
        dz = next[1] - prior[1];
      expect(Math.abs(dx) + Math.abs(dz)).toBe(1);
      if (
        !same(cellOf(prior), cellOf(next)) &&
        field.sample(...prior).port &&
        field.sample(...next).port
      ) {
        probe(scene, ground, prior, next, centre, shift, field);
      }
      for (let j = 0; j < ticks; j++) {
        ground.advance();
        const step = ground.controller.step(ground.current(), [dx * stick, dz * stick]);
        if (step.kind !== "Moved")
          throw Error(JSON.stringify({ prior, next, j, step, pose: ground.controller.snapshot() }));
      }
      const pose = ground.controller.snapshot();
      if (!pose) throw Error("lost approach");
      expect(pose.centre[0]).toBeCloseTo(coord(next[0], cx), 5);
      expect(pose.centre[2]).toBeCloseTo(coord(next[1], cz), 5);
      const retained = next.every((q) => q >= 0 && q < size);
      expect(pose.support).toBe(retained ? "survey:land" : ["frontier", ...cellOf(next)].join(":"));
    }
  }
  follow(walk);
  const back = [...walk].reverse();
  return {
    ticks: (walk.length - 1) * ticks,
    reverse() {
      follow(back);
      expect(ground.controller.snapshot()?.centre[1]).toBeCloseTo(origin.pose.centre[1], 3);
    },
  };
}
/** A gap at the common cut used to expose 45 mm lower earth, though both
 * centre stations and every input vertex were legal. At 3.8 m pitch the
 * failure covered the actual midpoint and both +/-0.5 mm shoulder sections.
 * Short rays cannot reach soil. Both physical owners must still be distinct. */
function probe(
  scene: Scene,
  ground: SiteGround,
  from: Cell,
  to: Cell,
  centre: Cell,
  shift: Cell,
  field: SiteFrontier,
) {
  const query = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
  const [a, b] = [from, to].map((v) => ["frontier", ...cellOf(v)].join(":"));
  expect(a).not.toEqual(b);
  const dx = to[0] - from[0],
    dz = to[1] - from[1],
    pitch = field.plan.cellSize;
  const x = (from[0] + 0.5 + 0.5 * dx - (centre[0] + 0.5) * side) * pitch + shift[0];
  const z = (from[1] + 0.5 + 0.5 * dz - (centre[1] + 0.5) * side) * pitch + shift[1];
  const y = field.sample(...from).y;
  expect(field.sample(...to).y).toBe(y);
  for (const across of [-0.2, 0, 0.2])
    for (const along of [-0.005, -0.0005, -0.0001, 0, 0.0001, 0.0005, 0.005]) {
      const u = x + dx * along + dz * across,
        v = z + dz * along - dx * across;
      const hit = query({ ...ground.current(), from: [u, y + 0.075, v], to: [u, y + 0.015, v] });
      if (hit.kind !== "Hit") throw Error(JSON.stringify({ from, to, along, across, hit }));
      expect([a, b]).toContain(hit.owner);
      if (Math.abs(along) > 0.004) expect(hit.owner).toBe(along < 0 ? a : b);
      expect(Math.abs(hit.position[1] - y - 0.045)).toBeLessThan(0.004);
    }
}

/** Keep the same two independently delivered street shapes live on both
 * sides of a floating origin change. Targets are selected by demanded port
 * and signed cross-section, not by a preselected lateral lane or plot. */
export async function rebaseJoin(
  a: Survey,
  scene: Scene,
  backend: ReturnType<typeof frontierContacts>,
  leases: FrontierSolids[],
  signal: AbortSignal,
  transfer: (cell: Cell) => Promise<SiteGeometry>,
  cut: (mesh: SiteGeometry, start: Cell, dir: Cell, pitch: number) => SiteGeometry,
) {
  const { plan, field, plot } = a,
    pitch = plan.cellSize;
  const port = field.ports.find((p) => p.id === plot.port);
  if (!port) throw Error("Unknown public street");
  const [dx, dz] = port.out;
  // Near the address limit, cancelling accumulated absolute metres first
  // would lose the fractional residual. Two neighbouring bases preserve
  // exactly one pitch stride even here. The source indices never change.
  const edge = 2 ** 31 - 4;
  const x = frontierBasis(plan, [edge, -edge]),
    z = frontierBasis(plan, [edge + 1, -edge - 1]);
  for (const axis of [0, 1] as const)
    expect(z.origin[axis] - x.origin[axis] + z.shift[axis] - x.shift[axis]).toBeCloseTo(
      (axis ? -1 : 1) * side * pitch,
      13,
    );
  const mesh = {
    owner: null,
    positions: Float32Array.of(0, 1, 2, 2, 3, 4, 4, 5, 6),
    indices: Uint16Array.of(0, 1, 2),
  };
  const before = structuredClone(mesh);
  const adjusted = inFrontierBasis(mesh, x);
  expect(adjusted.indices).toBe(mesh.indices);
  expect(adjusted.positions[1]).toBe(1);
  expect(mesh).toEqual(before);
  const seam = 1_100_000;
  let pair: readonly [Cell, Cell] | undefined;
  for (let cross = 0; cross < plan.size; cross++) {
    const edge = (d: number) => (d > 0 ? seam - 1 : d < 0 ? -seam : cross);
    const at: Cell = [edge(dx), edge(dz)],
      next: Cell = [at[0] + dx, at[1] + dz];
    if ([at, next].every((p) => field.sample(...p).port === port.id)) {
      pair = [at, next];
      break;
    }
  }
  if (!pair) throw Error("No road at remote seam");
  const [from, to] = pair;
  const first = cellOf(from),
    second = cellOf(to);
  const coord = (x: number, i: number) => (x + 0.5 - (i + 0.5) * side) * pitch;
  const oldPage = await transfer(first);
  const base: Cell = [coord(from[0], first[0]), coord(from[1], first[1])];
  const missing = cut(oldPage, base, port.out, pitch);
  await expect(prepareFrontierSolids(scene, field, missing, signal, first)).rejects.toThrow(
    "Missing indexed feeder support",
  );

  const live = new Map<string, FrontierSolids>();
  const physics = scene.getPhysicsEngine();
  if (!(physics instanceof PhysicsEngine)) throw Error("Missing signed physics");
  type Held = FrontierSolids["solids"][number]["shape"];
  let expectedBodies: Held[] | undefined;
  for (const centre of [first, second, first]) {
    const window: FrontierSolids[] = [];
    for (let z = centre[1] - 2; z <= centre[1] + 2; z++)
      for (let x = centre[0] - 2; x <= centre[0] + 2; x++) {
        const at: Cell = [x, z],
          key = at.join(":");
        let held = live.get(key);
        if (!held) {
          const mesh = same(at, first)
            ? oldPage
            : same(at, second)
              ? await transfer(second)
              : buildFrontierBlock(field, at).geometry;
          held = await prepareFrontierSolids(scene, field, mesh, signal, at);
          leases.push(held);
          live.set(key, held);
        }
        window.push(held);
      }
    const old = backend.ready?.ground;
    expect(backend.admit(centre, window), backend.rejection).toBe(true);
    expect(old?.current().covered).toBeUndefined();
    const current = backend.ready;
    if (!current) throw Error("Unpublished survey");
    const { ground, shift, origin } = current;
    const solidIds = [first, second].map((cell, i) => {
      const shape = live.get(cell.join(":"))?.solids[0]?.shape;
      if (!shape) throw Error("Unverified signed surface");
      const actual = physics.getBodies().find((b) => b.shape === shape);
      if (!actual) throw Error("Missing active native shape");
      expect(ground.current().owners.get(actual)).toBe(["frontier", ...cell].join(":"));
      if (expectedBodies) expect(shape).toBe(expectedBodies[i]);
      return shape;
    });
    expectedBodies ??= solidIds;
    for (const axis of [0, 1] as const) {
      expect(Number.isSafeInteger(origin[axis])).toBe(true);
      expect(origin[axis] + shift[axis]).toBeCloseTo(
        ((centre[axis] + 0.5) * side - plan.size / 2) * pitch,
        7,
      );
    }
    probe(scene, ground, from, to, centre, shift, field);
    const x = coord(from[0], centre[0]) + shift[0],
      z = coord(from[1], centre[1]) + shift[1];
    const start = ground.controller.reset(ground.current(), [x, field.sample(...from).y + 1.15, z]);
    if (start.kind !== "Placed") throw Error(JSON.stringify(start));
    const ticks = Math.ceil(pitch / siteWalker.stepMetres),
      axis = pitch / (ticks * siteWalker.stepMetres);
    for (const sign of [1, -1]) {
      for (let k = 0; k < ticks; k++) {
        ground.advance();
        const move = ground.controller.step(ground.current(), [sign * dx * axis, sign * dz * axis]);
        if (move.kind !== "Moved") throw Error(JSON.stringify({ centre, move, sign, k }));
      }
      const pose = ground.controller.snapshot();
      if (!pose) throw Error("No remote support");
      expect(pose.support).toBe(["frontier", ...(sign > 0 ? second : first)].join(":"));
      expect(pose.centre[0]).toBeCloseTo(x + (sign > 0 ? dx * pitch : 0), 5);
      expect(pose.centre[2]).toBeCloseTo(z + (sign > 0 ? dz * pitch : 0), 5);
    }
  }
  expect(live.size).toBe(30); // 25 first pages, one new edge, then exact reuse.
}
