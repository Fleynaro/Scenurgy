import { assert, expect } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import {
  sitePose,
  type SitePlan,
  type SitePlacement,
  type SiteGeometry,
  type SiteBatch,
} from "@scenurgy/settlement-pack";
import {
  stepBodies,
  type SiteSurfaces,
} from "../../../apps/client/rendering/site/physical-surfaces";
import {
  enterSiteGround,
  siteWalker,
  type SiteGround,
} from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";
import { front, route } from "./site-footpath";

function point(b: SiteBatch, i: number): Vec3 {
  const k = 3 * Number(b.indices[i]);
  return [Number(b.positions[k]), Number(b.positions[k + 1]), Number(b.positions[k + 2])];
}
function middle(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

interface Handoff {
  readonly owner: string;
  readonly part: string;
  readonly passage: string;
  /** Quads name a walk target by their diagonal midpoint; native room fans already start at their centre. */
  readonly tileCentre?: boolean;
  /** Optional diagnostic only. No contacts or target positions are inferred from it. */
  readonly trace?: Vec3[];
}

/** @param plan - A real decoded foreground survey. @param mesh - Joined
 * packet. @param host - Signed room graph and measured exterior pose.
 * @param allEnds - Also probe each simple terminal for a sealed far wall.
 * @param risers - Independently expected per-step rises, in order from the street.
 * @param handoff - Optional independently owned plateau beyond one selected upper flight.
 * @returns The departure and a reusable excursion from a live foot pose.
 * Read targets from delivered fans and ring chords, then submit ordinary
 * finite movement commands to the near controller only.
 * A closed end is exercised from inside, with no reset before retreat. */
export function roomCircuit(
  plan: SitePlan,
  mesh: SiteGeometry,
  host: SitePlacement,
  allEnds = false,
  risers?: readonly [number, number],
  handoff?: Handoff,
) {
  const topology = host.topology;
  if (!topology) throw Error("Missing graph");
  const { nodes, edges } = topology.graph;
  const root = nodes.find((n) => edges.every((e) => e.to !== n));
  if (!root) throw Error("Missing source");
  let destination: Vec3 | undefined;
  const landings = new Map<string, Vec3>();
  const bays = new Map<string, { from: Vec3; to: Vec3 }[]>();
  const inventory = new Set<string>();
  for (const b of mesh.batches)
    for (const run of b.parts) {
      if (handoff && run.owner === handoff.owner && run.part === handoff.part)
        destination = handoff.tileCentre
          ? middle(point(b, 3 * run.firstFace), point(b, 3 * run.firstFace + 2))
          : point(b, 3 * run.firstFace);
      if (run.owner !== host.id) continue;
      if (/\.(?:tread|floor)\.deck$/u.test(run.part)) inventory.add(run.part);
      const name = /^cell\.n_([^.]+)\.floor\.deck$/u.exec(run.part)?.[1];
      const i = 3 * run.firstFace;
      if (name) landings.set(name, point(b, i));
      const bay = /^link\.e_([^.]+)\.bay\.(\d+)\.floor\.deck$/u.exec(run.part);
      if (!bay?.[1]) continue;
      const branch = bays.get(bay[1]) ?? [];
      branch[Number(bay[2])] = {
        from: middle(point(b, i), point(b, i + 1)),
        to: middle(point(b, i + 2), point(b, i + 5)),
      };
      bays.set(bay[1], branch);
    }
  function floor(n: string) {
    const p = landings.get(n);
    if (!p) throw Error("Missing measured node " + n);
    return p;
  }
  const p = sitePose(host, plan.cellSize),
    half = (plan.size * plan.cellSize) / 2,
    d = ((host.depth + 1) * plan.cellSize) / 2;
  const yaw = (p.turn * Math.PI) / 2;
  const start: Vec3 = [
    p.x - half + Math.round(Math.sin(yaw)) * d,
    host.y + 1.15,
    p.z - half + Math.round(Math.cos(yaw)) * d,
  ];
  const street =
    Math.floor((start[2] + half) / plan.cellSize) * plan.size +
    Math.floor((start[0] + half) / plan.cellSize);
  expect(plan.tiles[street]?.road).toBe(true);
  const run = (ground: SiteGround, surfaces: SiteSurfaces) => {
    const c = ground.controller;
    // Havok partitions measured upper landings and the actual risers
    // into lease-local flight IDs. Only include the groups whose receipt
    // belongs to this host, not every stair elsewhere in the same packet.
    const supports = new Set(["site:" + host.id]);
    if (allEnds)
      (stepBodies(surfaces, plan) ?? [])
        .filter((row) => !row.lower)
        .forEach(({ proof }, i) => {
          if (proof.owner === host.id) supports.add("flight:f" + String(i));
        });
    const live = c.snapshot();
    if (
      !live ||
      live.support !== "survey:land" ||
      Math.hypot(live.centre[0] - start[0], live.centre[2] - start[2]) > 0.0001
    )
      throw Error("Missing room approach");
    let ticks = 0,
      moves = 0,
      idle = 0,
      blocked = 0,
      rise = 0,
      down = 0;
    const onward = new Set<string>();
    const retreat = new Set<string>();
    const hit = (path: Vec3) => surfaces.inspect(path, [0, -1, 0], 1);
    expect(hit(c.snapshot()?.centre ?? start)).toMatchObject({ owner: null, part: "path" });
    function move(target: Vec3, slot: string, group: Set<string>, wall = false, level?: number) {
      for (;;) {
        const before = c.snapshot();
        if (!before || ++ticks > 6000) throw Error("No complete route");
        const dx = target[0] - before.centre[0],
          dz = target[2] - before.centre[2];
        const n = Math.hypot(dx, dz);
        if (n < 0.0001) {
          if (wall) throw Error("Crossed closed wall");
          return;
        }
        const scale = Math.max(siteWalker.stepMetres, n);
        ground.advance();
        const m = c.step(ground.current(), [dx / scale, dz / scale]);
        if (m.kind === "Idle") {
          // Input is still charged to the measured swing. An Idle must
          // not smuggle a changed support or an airborne intermediate pose.
          expect(m.pose).toEqual(before);
          idle++;
          continue;
        }
        if (m.kind !== "Moved") {
          if (wall && m.kind === "Blocked") {
            blocked++;
            expect(c.snapshot()).toEqual(before);
            expect(m).toMatchObject({ reason: "obstacle", owner: "site:" + host.id });
            return;
          }
          throw Error(
            "Blocked " +
              JSON.stringify({ slot, ticks, before, m, target, hit: hit(before.centre) }),
          );
        }
        const s = hit(m.pose.centre);
        if (!s) throw Error("No physical support");
        if (handoff?.trace && !checked.size && group === onward)
          handoff.trace.push([...m.pose.centre]);
        if (allEnds && slot !== "street" && (s.owner !== host.id || !supports.has(m.pose.support)))
          throw Error(
            "Interior borrowed another owner's support " +
              JSON.stringify({ s, pose: m.pose, slot, ticks }),
          );
        if (level !== undefined && handoff) {
          if (
            (s.owner !== host.id && s.owner !== handoff.owner) ||
            Math.abs(m.pose.centre[1] - level) > 0.0001
          )
            throw Error("External crossing left the supported plateau");
          if (s.owner === handoff.owner && s.part === handoff.passage)
            group.add(handoff.owner + ":" + handoff.passage);
        }
        if (s.owner === host.id) {
          group.add(s.part);
        }
        const dy = m.pose.centre[1] - before.centre[1];
        if (Math.abs(dy) > (risers ? Math.min(...risers) * 0.9 : 0.1)) {
          const index = dy > 0 ? Math.floor(rise / 31) : 1 - Math.floor(down / 31);
          expect(Math.abs(dy)).toBeCloseTo(risers?.[index] ?? 53 / 512, 5);
          expect(s.owner).toBe(host.id);
          if (dy > 0) rise++;
          else down++;
        }
        moves++;
      }
    }
    const visited = new Set<string>();
    const checked = new Set<string>();
    // Edges, not just nodes: the same room can close a loop from two
    // directions. Exercise each supplied connection in both directions.
    function visit(id: string) {
      for (const edge of edges) {
        if (edge.from !== id || visited.has(edge.id)) continue;
        visited.add(edge.id);
        const branch = bays.get(edge.id);
        const path = [floor(id)];
        if (!handoff && branch && topology?.selection?.edges.includes(edge.id)) {
          for (const ring of branch) path.push(ring.from);
          const last = branch.at(-1);
          if (!last) throw Error("Empty passage");
          path.push(last.to);
        }
        const end = floor(edge.to);
        path.push(end);
        for (const target of path.slice(1)) move(target, edge.id, onward);
        const bent = topology?.selection?.edges.includes(edge.id);
        if (bent && handoff) {
          if (!destination || destination[1] !== end[1])
            throw Error("Absent or sloped external deck");
          const origin = c.snapshot();
          if (!origin) throw Error("Missing departure");
          move(destination, edge.id, onward, false, origin.centre[1]);
          const reached = c.snapshot();
          if (!reached) throw Error("No receiver");
          expect(reached.centre[1]).toBeCloseTo(origin.centre[1], 5);
          expect(reached.support).toBe("site:" + handoff.owner);
          expect(hit(reached.centre)).toMatchObject({ owner: handoff.owner, part: handoff.part });
          move(end, edge.id, retreat, false, origin.centre[1]);
          for (const group of [onward, retreat])
            expect(group.has(handoff.owner + ":" + handoff.passage)).toBe(true);
          expect(hit(c.snapshot()?.centre ?? start)?.owner).toBe(host.id);
          checked.add(edge.id);
        } else if (
          bent ||
          (allEnds && !edges.some((e) => e !== edge && (e.from === edge.to || e.to === edge.to)))
        ) {
          const prior = path.at(-2);
          if (!prior) throw Error("No approach");
          const beyond: Vec3 = [
            end[0] + 4 * (end[0] - prior[0]),
            end[1],
            end[2] + 4 * (end[2] - prior[2]),
          ];
          move(beyond, edge.id, onward, true);
          move(end, edge.id, onward);
          if (bent) checked.add(edge.id);
        }
        visit(edge.to);
        for (const target of path.slice(0, -1).reverse()) move(target, edge.id, retreat);
      }
    }
    move(floor(root), "street", onward);
    visit(root);
    move(start, "street", retreat);
    // Ascending, the capture band may start on the lower fan just
    // before tread zero. Descending, every actual tread must be hit.
    expect(
      [...inventory].filter((id) => !onward.has(id) && !id.endsWith(".bay.0.tread.deck")),
    ).toEqual([]);
    expect([...inventory].filter((id) => !retreat.has(id))).toEqual([]);
    for (const group of [onward, retreat]) expect(group.has("link.entry.approach")).toBe(true);
    const expected = 31 * (host.floors - 1);
    expect({ rise, down }).toEqual({ rise: expected, down: expected });
    const last = c.snapshot();
    if (!last) throw Error("No return");
    expect(last.centre[0]).toBeCloseTo(start[0], 5);
    expect(last.centre[2]).toBeCloseTo(start[2], 5);
    expect(hit(last.centre)).toMatchObject({ owner: null, part: "path" });
    expect(visited.size).toBe(edges.length);
    expect(c.snapshot()?.support).toBe("survey:land");
    expect([...checked].sort()).toEqual(topology.selection?.edges ?? []);
    return { moves, idle, blocked };
  };
  return { run, start, floor };
}

/** @param plan - Checked survey. @param mesh - Its transferred stock.
 * @param host - Named modular Level. @param risers - Expected dyadic service steps.
 * @param handoff - Named far end of an optional exterior transfer.
 * @returns Its standalone walk length. */
export function walkRooms(
  plan: SitePlan,
  mesh: SiteGeometry,
  host: SitePlacement,
  risers?: readonly [number, number],
  handoff?: Handoff,
) {
  const { run, start } = roomCircuit(plan, mesh, host, false, risers, handoff);
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const spawn = ground.controller.reset(ground.current(), start);
    expect(spawn, JSON.stringify(spawn)).toMatchObject({
      kind: "Placed",
      pose: { support: "survey:land" },
    });
    return run(ground, surfaces).moves;
  });
}

/** @param plan - Independently decoded cold survey. @param mesh - Transferred
 * near geometry with actual signed flight membership. @param hub - Origin.
 * @param annex - Other connected venue. @param spawn - Optionally require the actual
 * Player admission, not a chosen origin. @returns One live round trip.
 * One reset outside the first door is the entire course's only spawn. */
export async function tourRooms(
  plan: SitePlan,
  mesh: SiteGeometry,
  hub: SitePlacement,
  annex: SitePlacement,
  spawn?: "player",
) {
  const a = roomCircuit(plan, mesh, hub, true),
    b = roomCircuit(plan, mesh, annex, true);
  const left = front(hub),
    right = front(annex);
  const path = [left, ...route(plan, left, right)];
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const actor = ground.controller;
    if (spawn === "player") expect(enterSiteGround(plan, ground)?.pose.support).toBe("survey:land");
    else
      expect(actor.reset(ground.current(), a.start)).toMatchObject({
        kind: "Placed",
        pose: { support: "survey:land" },
      });
    let ticks = 0;
    const join = (dir: 1 | -1) => {
      for (let i = dir > 0 ? 1 : path.length - 2; i >= 0 && i < path.length; i += dir) {
        const cell = path[i],
          pose = actor.snapshot();
        assert(cell && pose);
        const [dx, dz] = cell.map(
          (v, j) => (v + 0.5 - plan.size / 2) * plan.cellSize - Number(pose.centre[2 * j]),
        );
        assert(dx !== undefined && dz !== undefined);
        const n = Math.ceil(Math.hypot(dx, dz) / siteWalker.stepMetres);
        assert(n > 0 && n < 100);
        for (let t = 0; t < n; t++) {
          ground.advance();
          const action = actor.step(ground.current(), [
            dx / (n * siteWalker.stepMetres),
            dz / (n * siteWalker.stepMetres),
          ]);
          if (action.kind !== "Moved") throw Error("street " + JSON.stringify({ i, t, action }));
          expect(action.pose.support).toBe("survey:land");
          ticks++;
        }
        const after = actor.snapshot();
        assert(after);
        expect(surfaces.inspect(after.centre, [0, -1, 0], 1.25)?.part).toBe("path");
      }
    };
    const first = a.run(ground, surfaces);
    join(1);
    const second = b.run(ground, surfaces);
    join(-1);
    const end = actor.snapshot();
    assert(end);
    expect(Math.hypot(end.centre[0] - a.start[0], end.centre[2] - a.start[2])).toBeLessThan(0.0001);
    return { first, second, ticks, stations: path.length };
  });
}
