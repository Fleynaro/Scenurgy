import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect } from "vitest";
import type { SitePlan, SitePlacement, Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { installSiteGround, siteWalker } from "../../../apps/client/rendering/site/native-ground";
import type { GroundPose, TraversalResult } from "../../../apps/client/physics/traversal";

/** Cardinal directions indexed by the installed stock turn, beginning at positive Z. */
export const dirs = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
/** @param p - Unpinned chosen stock. @returns The first station beyond the
 * whole rotated reservation, not the nominal centre of the supplier. */
export function front(p: SitePlacement): Cell {
  const [dx, dz] = dirs[p.turn];
  return [p.at[0] + (dx * (p.depth + 1)) / 2, p.at[1] + (dz * (p.depth + 1)) / 2];
}
/** Reconstruct an actual walk from the cold tiles. Do not consume an
 * internal route witness, join a diagonal or step onto water without a deck.
 * @param plan - Checked survey. @param from - Current station. @param to - Destination.
 * @returns Successive stations after departure, including arrival. Movement
 * and deck evidence are verified separately against real surfaces. */
export function route(plan: SitePlan, from: Cell, to: Cell) {
  const size = plan.size;
  const index = ([x, z]: Cell) => x + z * size;
  if (!plan.tiles[index(from)]?.road) throw Error("Missing departure road");
  const queue = [from],
    prev = new Map<number, Cell>();
  prev.set(index(from), from);
  for (const here of queue) {
    if (index(here) === index(to)) {
      const back = [to];
      let step = here;
      while (index(step) !== index(from)) {
        const parent = prev.get(index(step));
        if (!parent) throw Error("Missing predecessor");
        back.push(parent);
        step = parent;
      }
      return back.reverse().slice(1);
    }
    for (const [dx, dz] of dirs) {
      const at: Cell = [here[0] + dx, here[1] + dz];
      const id = index(at),
        tile = plan.tiles[id];
      if (
        at.some((v) => v < 0 || v >= size) ||
        !tile?.road ||
        tile.water !== tile.bridge ||
        prev.has(id)
      )
        continue;
      prev.set(id, here);
      queue.push(at);
    }
  }
  throw Error("No continuous path " + JSON.stringify({ from, to }));
}

/** @param mesh - Actual indexed near geometry of the whole route.
 * @param id - The expected supplier, not a neighbouring owner at the same elevation.
 * @param part - Exact named entry patch in the installed provider.
 * @returns Interior point of its trapezoid between the door or bay rim and the
 * street. Follow actual geometry; the average of a parcel and a station can lie
 * inside the building, or outside the supporting slab on an asymmetric apron. */
export function pavedFront(mesh: SiteGeometry, id: string, part = "frontage.walk"): Cell {
  const xs: number[] = [],
    zs: number[] = [];
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner !== id || p.part !== part) continue;
      for (let k = 3 * p.firstFace; k < 3 * (p.firstFace + p.faceCount); k++) {
        const vi = 3 * Number(b.indices[k]);
        xs.push(Number(b.positions[vi]));
        zs.push(Number(b.positions[vi + 2]));
      }
    }
  expect(xs).toHaveLength(6);
  const mid = (v: number[]) => (Math.max(...v) + Math.min(...v)) / 2;
  return [mid(xs), mid(zs)];
}

interface Footsteps {
  /** @param p - Cell centre. @returns Its frame-local (x, z) in metres including trial drift. */
  readonly point: (p: Cell) => Cell;
  /** @param target - Metric pair. Walk exactly there without resetting or skipping a hold. */
  readonly move: (target: Cell) => void;
  /** @param axes - Controller stick. @returns Real step or hold; holds must preserve pose. */
  readonly tick: (axes: Cell) => TraversalResult;
  /** @returns The last successful native pose. */ readonly pose: () => GroundPose;
}

/** Run a closed excursion over the transferred scene, not the logical grid.
 * @param plan - Cold station survey matching the surfaces. @param surfaces - Actual
 * contacts and optical stock from that survey. @param signal - Native lease fence.
 * @param first - Only permitted spawn. @param skew - Intentional horizontal error
 * in metres per axis, applied to every route station, not to the ground itself.
 * @param walk - All movement must finish before this lease is released.
 * @returns Number of input ticks, including any deliberately tested holds. */
export async function excursion(
  plan: SitePlan,
  surfaces: SiteSurfaces,
  signal: AbortSignal,
  first: Cell,
  skew: number,
  walk: (legs: Footsteps) => void,
) {
  const binary = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
  let count = 0;
  try {
    const ground = await installSiteGround(scene, plan, surfaces, signal);
    if (!ground) throw Error("No ground");
    try {
      const position = (i: number) => (i + 0.5 - plan.size / 2) * plan.cellSize + skew;
      const point = (p: Cell): Cell => [position(p[0]), position(p[1])];
      const [startX, startZ] = point(first);
      const y = plan.tiles[first[0] + first[1] * plan.size]?.y;
      if (y === undefined) throw Error("No first contact");
      const placed = ground.controller.reset(ground.current(), [startX, y + 1.15, startZ]);
      if (placed.kind !== "Placed") throw Error(JSON.stringify(placed));
      let pose = placed.pose;
      const tick = (axes: Cell) => {
        ground.advance();
        const step = ground.controller.step(ground.current(), axes);
        if (step.kind === "Moved") pose = step.pose;
        else expect(ground.controller.snapshot()).toEqual(pose);
        count++;
        return step;
      };
      // Use equal legal analogue ticks per segment, avoiding a tiny final
      // residual tick that could lose Float32 motion near the far corner.
      const move = ([x, z]: Cell) => {
        const dx = x - pose.centre[0],
          dz = z - pose.centre[2];
        const n = Math.ceil(Math.hypot(dx, dz) / siteWalker.stepMetres);
        for (let i = 0; i < n; i++) {
          const step = tick([dx / (n * siteWalker.stepMetres), dz / (n * siteWalker.stepMetres)]);
          if (step.kind !== "Moved") throw Error(JSON.stringify({ count, x, z, i, n, pose, step }));
        }
        if (Math.hypot(pose.centre[0] - x, pose.centre[2] - z) > 0.00001) throw Error("Lost path");
      };

      walk({ point, move, tick, pose: () => pose });
      expect(pose.centre[0]).toBeCloseTo(startX, 5);
      expect(pose.centre[2]).toBeCloseTo(startZ, 5);
      expect(pose.centre[1]).toBeCloseTo(placed.pose.centre[1], 4);
      expect(ground.current().tick).toBe(count);
      return count;
    } finally {
      ground.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
}
