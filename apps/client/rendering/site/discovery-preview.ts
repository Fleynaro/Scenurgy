import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { Scene } from "@babylonjs/core/scene";
import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3, WorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { RegionalCrossingTrial } from "@scenurgy/settlement-pack/regional-discovery";
import { enableNativePhysics } from "../../physics/native-scene";
import type { SolidRayDomain } from "../../physics/physical-ray";
import { createGroundedTraversal } from "../../physics/traversal";
import { fingerprint } from "./display-hash";
import { bakeSiteShape, siteWalker } from "./native-ground";
import { readSiteSurfaces } from "./physical-surfaces";
import { openSiteView } from ".";
import type { SiteView } from ".";

type Candidate = Extract<RegionalCrossingTrial, { readonly kind: "Candidate" }>;
const frame = parseDurableId("site:crossing-preview", "");
const pause = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));
const pageOwner = (cell: Cell) => parseDurableId(["preview", ...cell].join(":"), "");
const stationOwner = ([x, z]: Cell) =>
  pageOwner([Math.floor(x / frontierSide), Math.floor(z / frontierSide)]);

/** @param candidate - Genuine detached stock from the reviewed planner.
 * @returns One shared local coordinate projection for both render and Havok;
 * global signed positions are never rounded into metres before subtracting the origin. */
function project(candidate: Candidate) {
  const [first] = candidate.receipts;
  if (!first || candidate.receipts.length > 3 || candidate.stations.length < 3)
    throw Error("Incomplete detached route");
  const pitch = first.geometry.coverage.cellSize;
  const low: [number, number, number] = [Infinity, Infinity, Infinity],
    high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const pages = candidate.receipts.map(({ cell, geometry }) => {
    const shift: Vec3 = [
      (cell[0] - first.cell[0]) * frontierSide * pitch,
      0,
      (cell[1] - first.cell[1]) * frontierSide * pitch,
    ];
    if (
      geometry.detail !== "near" ||
      pitch !== geometry.coverage.cellSize ||
      geometry.owners.length !== 0
    )
      throw Error("Unverified local stock");
    const translated = ([x, y, z]: Vec3): Vec3 => [x + shift[0], y, z + shift[2]];
    const min = translated(geometry.bounds.min),
      max = translated(geometry.bounds.max);
    for (const axis of [0, 1, 2] as const) {
      low[axis] = Math.min(low[axis], min[axis]);
      high[axis] = Math.max(high[axis], max[axis]);
    }
    return {
      cell,
      geometry: {
        ...geometry,
        bounds: { min, max },
        batches: geometry.batches.map((b) => {
          const positions = b.positions.slice();
          for (let i = 0; i < positions.length; i += 3) {
            positions[i] = Number(positions[i]) + shift[0];
            positions[i + 2] = Number(positions[i + 2]) + shift[2];
          }
          return { ...b, positions };
        }),
      },
    };
  });
  const draw: SiteGeometry = {
    detail: "near",
    coverage: first.geometry.coverage,
    owners: [],
    bounds: { min: low, max: high },
    // The orbit view only consumes measured batches and bounds, never uses
    // this combined draw as a Site plan or a continued signed page.
    batches: pages.flatMap((p) => p.geometry.batches),
  };
  const point = ([x, z]: Cell): Cell => [
    (x + 0.5 - (first.cell[0] + 0.5) * frontierSide) * pitch,
    (z + 0.5 - (first.cell[1] + 0.5) * frontierSide) * pitch,
  ];
  return { pages, draw, point, pitch };
}

export interface CrossingPreviewView {
  readonly display: SiteView;
  readonly pages: number;
  readonly nativeTicks: number;
  readonly metres: number;
  readonly mesh: string;
}

/** @param canvas - An ordinary Site renderer slot dedicated to this review.
 * @param candidate - Exact reviewed candidate. @param seed - Retained world's
 * sky seed. @param current - Host and display lifetime. @param signal - Closed
 * with the dialog. @returns A checked, disposable optical preview, not an
 * actor, a resident handoff or a writable layout. */
export async function openCrossingPreview(
  canvas: HTMLCanvasElement,
  candidate: Candidate,
  seed: WorldSeed,
  current: () => boolean,
  signal: AbortSignal,
): Promise<CrossingPreviewView> {
  const check = () => {
    signal.throwIfAborted();
    if (!current()) throw Error("Retired crossing review");
  };
  check();
  const trial = project(candidate);
  const [first] = candidate.stations;
  const last = candidate.stations.at(-1);
  if (!first || !last || first.wet || last.wet) throw Error("No dry terminals");
  const start = trial.point(first.at);
  const goal = trial.point(last.at);
  const entranceOwner = stationOwner(first.at),
    exitOwner = stationOwner(last.at);
  if (entranceOwner === exitOwner) throw Error("No shared page crossing");
  const metres = Math.hypot(goal[0] - start[0], goal[1] - start[1]);
  const ticks = Math.ceil(metres / siteWalker.stepMetres);
  if (ticks < 1 || ticks > 1600) throw Error("Native preview work limit");
  // The private contact scene can never install or release bodies in the
  // ordinary active view. Reuse its native backend without allocating a GPU.
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const owners = new Map<PhysicsBody, ReturnType<typeof parseDurableId>>();
  const free: (() => void)[] = [];
  let tick = 0;
  const boxes = {
    min: [Math.min(start[0], goal[0]) - 0.8, -64, Math.min(start[1], goal[1]) - 0.8] as Vec3,
    max: [Math.max(start[0], goal[0]) + 0.8, 256, Math.max(start[1], goal[1]) + 0.8] as Vec3,
  };
  const domain = (): SolidRayDomain => ({
    frame,
    epoch: 1,
    tick,
    owners,
    covered: current() && !signal.aborted ? boxes : undefined,
  });
  try {
    if (!(await enableNativePhysics(scene, current))) throw Error("Native contacts unavailable");
    check();
    const controller = createGroundedTraversal(scene, domain, siteWalker);
    free.push(() => {
      controller.dispose();
    });
    for (const { cell, geometry } of trial.pages) {
      const read = await readSiteSurfaces(
        geometry,
        { size: frontierSide, cellSize: trial.pitch, placed: [] },
        signal,
        pause,
      );
      check();
      const stock = read?.contacts[0];
      if (!stock || stock.owner !== null || read.contacts.length !== 1)
        throw Error("Detached physical input is incomplete");
      const shape = bakeSiteShape(scene, stock);
      free.push(() => {
        shape.dispose();
      });
      const node = new TransformNode("Detached crossing contact", scene);
      free.push(() => {
        node.dispose();
      });
      const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
      free.push(() => {
        body.dispose();
      });
      body.shape = shape;
      owners.set(body, pageOwner(cell));
    }
    function station(to: Cell, surface: number, owner: ReturnType<typeof pageOwner>) {
      const observed = controller.snapshot();
      if (
        !observed ||
        observed.support !== owner ||
        Math.hypot(observed.centre[0] - to[0], observed.centre[2] - to[1]) > 0.001 ||
        Math.abs(observed.centre[1] - (surface + siteWalker.height / 2 + siteWalker.skinMetres)) >
          0.007
      )
        throw Error("Exact crossing terminal was not reached");
      return observed;
    }
    const placed = controller.reset(domain(), [start[0], first.surface + 1, start[1]]);
    if (placed.kind !== "Placed") throw Error("Unverified dry entrance");
    station(start, first.surface, entranceOwner);
    async function leg(to: Cell, terminalHeight: number, owner: ReturnType<typeof pageOwner>) {
      const origin = controller.snapshot();
      if (!origin) throw Error("Lost crossing support");
      const axes: Cell = [
        (to[0] - origin.centre[0]) / (ticks * siteWalker.stepMetres),
        (to[1] - origin.centre[2]) / (ticks * siteWalker.stepMetres),
      ];
      for (let i = 0; i < ticks; i++) {
        check();
        tick++;
        const step = controller.step(domain(), axes);
        if (step.kind !== "Moved")
          throw Error("A route step did not verify: " + step.kind + " at tick " + String(tick));
        if (tick % 48 === 0) await pause();
      }
      station(to, terminalHeight, owner);
    }
    await leg(goal, last.surface, exitOwner);
    await leg(start, first.surface, entranceOwner);
  } finally {
    for (const dispose of free.reverse()) dispose();
    scene.dispose();
    engine.dispose();
  }

  check();
  const mesh = await fingerprint(trial.draw);
  check();
  // Show a correctly sized canvas only after the geometry passed real contacts.
  canvas.hidden = false;
  const display = await openSiteView(canvas, trial.draw, {
    seed,
    signal,
    retainedCurrent: current,
  });
  if (!current() || signal.aborted) {
    display.dispose();
    check();
  }
  return { display, pages: trial.pages.length, nativeTicks: tick, metres, mesh };
}
