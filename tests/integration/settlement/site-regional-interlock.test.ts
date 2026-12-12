import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  type SiteSketch,
  type Cell,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  siteFrontierVersion,
  buildFrontierBlock,
  planSiteFrontier,
  regionalLimitM,
  frontierSide as side,
  type FrontageZone,
} from "@scenurgy/settlement-pack/frontier";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  siteDraft,
  siteGeneration,
  restoreSite,
  installSiteProviders,
  regionalSitePack,
  feederSitePack,
  riparianSitePack,
} from "@scenurgy/settlement-pack/specialists";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { Telemetry } from "@scenurgy/telemetry";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import {
  frontierReply,
  frontierSource,
  packetHash,
} from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { walkUp, noRoad, rebaseJoin } from "./feeder-walk";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";

import { acrossUpland, traverseSeed, upland } from "./joint-survey";

const signal = new AbortController().signal;
const kit = (derive = false) =>
  installSiteProviders([siteBuildings, regionalSitePack, ...(derive ? [feederSitePack] : [])]);

interface Trip {
  readonly seed: number;
  readonly pitch: number;
  readonly sign: 1 | -1;
  readonly split: boolean;
  readonly derive?: boolean;
}
/** The two remote outposts exposed different faults: a bare road shoulder
 * and a coplanar building/soil hit. At more modest distances turn the street,
 * keep the approaches straight with parallel ways, and put the apron and hub
 * in different signed blocks. Neither case asks for a placement or yaw. */
function survey({ sign, pitch, split }: Trip): SiteSketch {
  const edge = Math.floor(regionalLimitM / pitch);
  const zone: FrontageZone = {
    id: "orchard",
    type: "built:Housing",
    min: split ? (sign > 0 ? [7, 65] : [1, -129]) : [sign > 0 ? edge - 64 : -edge, -5],
    end: split ? (sign > 0 ? [16, 129] : [9, -65]) : [sign > 0 ? edge : 64 - edge, 24],
    count: [1, 1],
    floors: [1, 1],
  };
  const lanes = sign > 0 ? [5, 7] : [8, 10];
  return {
    size: 21,
    cellSize: pitch,
    style: { period: 0.72, richness: 0.63, hue: 29 },
    relief: 1.23,
    vegetation: 0.24,
    rivers: 0,
    lakes: 0,
    courses: split
      ? lanes.map((x) => ({
          id: "route" + String(x),
          layer: "road",
          vertices: [
            [x, 0],
            [x, 20],
          ],
        }))
      : [
          {
            id: "lane",
            layer: "road",
            vertices: [
              [0, 9],
              [20, 9],
            ],
          },
        ],
    samples: [],
    links: [],
    items: [{ id: "shop", form: "stall" }],
    frontages: [zone],
  };
}

/** Reopen the actual saved surface using a new installation. No display
 * camera, native contacts or earlier worker mesh are retained in this step. */
async function acquire(trip: Trip) {
  const installation = await kit(trip.derive);
  const root = {
    world: parseDurableId("range:outpost", ""),
    timeline: parseDurableId("range:district", ""),
    seed: parseWorldSeed(trip.seed),
    catalog: installation.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const draft = siteDraft(root, trip.derive ? noRoad(trip) : survey(trip));
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { installation });
  const result = await host.handle(canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const active = await kit(trip.derive);
  const { request, plan } = await restoreSite(cold, undefined, active);
  const field = planSiteFrontier(request, plan, active.stock, active);
  if (field.kind !== "Planned") throw Error(field.detail);
  const plot = plan.districts?.[0];
  if (!plot || plot.item.form !== "built:Dwelling") throw Error("No physical home");
  return { saved, cold, active, request, plan, field, plot };
}

/** Run the local worker's stock materializer for both sides of the physical
 * join. A single-block case uses that same returned mesh for both owners. */
async function transfer(a: Awaited<ReturnType<typeof acquire>>, cell: Cell) {
  const { request, plan, active, field } = a;
  const t = new Telemetry("test.region.walk", false),
    span = t.start("test.region.cell");
  const packet = new TextEncoder().encode(
    canonicalJson({
      catalog: active.metadata.lock,
      op: "frontier",
      request,
      plan,
      cell,
      version: siteFrontierVersion,
    }),
  ).buffer;
  let verified = false;
  try {
    const hash = await packetHash(packet);
    const { output, transfer } = await executeSiteWork(
      { kind: "site.work", version: 1, packet, trace: t.inject(span), hash },
      t,
      signal,
      active,
    );
    expect(output.hash).toBe(hash);
    const copy: unknown = structuredClone(output.value, { transfer });
    expect(copy).toMatchObject({
      source: await frontierSource(active.metadata.lock, request, plan),
    });
    const { geometry } = frontierReply(copy, field, cell);
    if (!geometry) throw Error("No delivered stock");
    verified = true;
    return geometry;
  } finally {
    t.finish(span, verified ? "ok" : "error");
  }
}
const cellOf = ([x, z]: Cell): Cell => [Math.floor(x / side), Math.floor(z / side)];
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** Extract the physical door limits and the street contact face, not a
 * notional distance from the house's centre. Distances increase inward. */
function outline(mesh: SiteGeometry, id: string, start: Cell, dir: Cell) {
  const leaf: number[] = [],
    deck: number[] = [];
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner !== id) continue;
      const values =
        p.part.includes(".f0.") && p.part.includes(".door.leaf.")
          ? leaf
          : p.part === "frontage.walk"
            ? deck
            : undefined;
      if (!values) continue;
      for (let j = p.firstFace * 3; j < (p.firstFace + p.faceCount) * 3; j++) {
        const k = 3 * Number(b.indices[j]);
        values.push(
          dir[0] * (Number(b.positions[k]) - start[0]) +
            dir[1] * (Number(b.positions[k + 2]) - start[1]),
        );
      }
    }
  expect(leaf.length).toBeGreaterThan(0);
  expect(deck.length).toBe(6);
  expect(Math.max(...deck)).toBeCloseTo(Math.max(...leaf), 4);
  return { outer: Math.min(...deck), door: Math.min(...leaf) };
}

/** Keep the entire distant house intact. On the separately owned street,
 * shorten one outer road corner by 0.125 mm. Centreline rays cannot prove
 * closure of the trapezoid where the two rendered blocks meet. */
function trim(mesh: SiteGeometry, start: Cell, dir: Cell, pitch: number) {
  const copy = structuredClone(mesh);
  for (const b of copy.batches)
    for (const p of b.parts) {
      if (p.owner !== null || p.part !== "path") continue;
      for (let j = p.firstFace * 3; j < (p.firstFace + p.faceCount) * 3; j++) {
        const k = 3 * Number(b.indices[j]);
        const x = Number(b.positions[k]) - start[0],
          z = Number(b.positions[k + 2]) - start[1];
        if (
          Math.abs(x * dir[0] + z * dir[1] - pitch / 2) > 1e-5 ||
          z * dir[0] - x * dir[1] < pitch * 0.2
        )
          continue;
        if (z * dir[0] - x * dir[1] > pitch * 0.3) continue;
        b.positions[k] = Number(b.positions[k]) - dir[0] * 0.000125;
        b.positions[k + 2] = Number(b.positions[k + 2]) - dir[1] * 0.000125;
        return copy;
      }
    }
  throw Error("No projected road corner");
}

const cases: Trip[] = [
  { seed: 127, sign: 1, pitch: 3.8, split: false, derive: true },
  { seed: 127, sign: -1, pitch: 3.8, split: false, derive: true },
  { seed: 127, sign: 1, pitch: 4.3, split: false, derive: true },
  { seed: 127, sign: -1, pitch: 4.3, split: false, derive: true },
  { seed: 1212073700, sign: 1, pitch: 4.3, split: false },
  { seed: 1212073700, sign: -1, pitch: 4.3, split: false },
  { seed: 751685588, sign: 1, pitch: 4.9, split: true },
  { seed: 1475307050, sign: -1, pitch: 3.6, split: true },
];
// Reuse the exact native approach assertions for a signed block from the
// larger survey: its near gallery and the outlying dwelling share one save.
it.each([
  ...cases.map((trip) => ({
    ...trip,
    profile: trip.derive ? "derived" : "plain",
    open: () => acquire(trip),
  })),
  {
    seed: traverseSeed,
    sign: -1,
    pitch: upland.cellSize,
    split: false,
    profile: "woodland",
    open: () => acrossUpland(),
  },
  {
    seed: traverseSeed,
    sign: -1,
    pitch: upland.cellSize,
    split: false,
    profile: "riparian",
    open: () => acrossUpland(riparianSitePack),
  },
])(
  "walks from a signed street to a closed door and back ($seed, sign $sign, $pitch m, $profile)",
  async (trip) => {
    const a = await trip.open();
    const { plan, active, field, plot } = a;
    const { pitch } = trip;
    const cell = cellOf(plot.front),
      lot = cellOf(plot.item.at);
    expect(!same(cell, lot)).toBe(trip.split);
    const street = await transfer(a, cell);
    const house = same(cell, lot) ? street : await transfer(a, lot);
    const surfaces = await readSiteSurfaces(
      house,
      { size: side, cellSize: pitch, placed: [plot.item] },
      signal,
    );
    if (!surfaces) throw Error("No parcel contacts");
    // Integer cancellation comes before the non-dyadic pitch. Absolute
    // Float32 positions at the far edge cannot represent these footsteps.
    const sx = (plot.front[0] + 0.5 - (cell[0] + 0.5) * side) * pitch,
      sz = (plot.front[1] + 0.5 - (cell[1] + 0.5) * side) * pitch,
      y = plot.item.y;
    const dx = Math.sign(plot.item.at[0] - plot.front[0]),
      dz = Math.sign(plot.item.at[1] - plot.front[1]);
    const ox = (cell[0] - lot[0]) * side * pitch,
      oz = (cell[1] - lot[1]) * side * pitch;
    const { outer, door } = outline(house, plot.item.id, [sx + ox, sz + oz], [dx, dz]);
    expect(outer).toBeCloseTo(pitch / 2, 4);
    const base = buildSiteGeometry(plan, "near", 0, plan.size, undefined, active.stock);
    const binary = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    const binaryModule = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer });
    const engine = new NullEngine(),
      scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, binaryModule));
    const retained = await prepareFrontierSolids(scene, field, base, signal);
    const backend = frontierContacts(scene, field, retained, () => true);
    const blocks: FrontierSolids[] = [];
    try {
      for (let z = cell[1] - 2; z <= cell[1] + 2; z++)
        for (let x = cell[0] - 2; x <= cell[0] + 2; x++) {
          const at: Cell = [x, z];
          const geometry = same(at, cell)
            ? street
            : same(at, lot)
              ? house
              : buildFrontierBlock(field, at).geometry;
          blocks.push(await prepareFrontierSolids(scene, field, geometry, signal, at));
        }
      expect(backend.admit(cell, blocks), backend.rejection).toBe(true);
      const currentWindow = () => backend.ready?.ground;
      const ground = currentWindow();
      if (!ground) throw Error("No ready region");
      const owner = "district:" + plot.item.id,
        terrain = ["frontier", ...cell].join(":");
      const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
      const shift = backend.ready?.shift;
      if (!shift) throw Error("Missing window");
      const startX = sx + shift[0],
        startZ = sz + shift[1];
      // A 3 cm half-ray around the 45 mm lift cannot borrow bare soil.
      for (const fraction of [0, 0.35, 0.49, 0.53]) {
        const x = startX + dx * pitch * fraction,
          z = startZ + dz * pitch * fraction;
        const hit = ray({ ...ground.current(), from: [x, y + 0.075, z], to: [x, y + 0.015, z] });
        expect(hit).toMatchObject({ kind: "Hit", owner: fraction > 0.5 ? owner : terrain });
      }
      const approach = walkUp(a, cell, ground, shift, scene);
      expect(!!approach).toBe(trip.profile === "derived");
      if (!approach) {
        const placed = ground.controller.reset(ground.current(), [startX, y + 1.15, startZ]);
        if (placed.kind !== "Placed") throw Error(JSON.stringify(placed));
      }
      const start = ground.controller.snapshot();
      if (!start) throw Error("No hub contact");
      expect(start.support).toEqual(terrain);
      const distance = door - siteWalker.radius - siteWalker.skinMetres - 0.12;
      expect(distance).toBeGreaterThan(outer);
      const ticks = Math.ceil(distance / siteWalker.stepMetres),
        axis = distance / (ticks * siteWalker.stepMetres);
      function advance(stick: number) {
        if (!ground) throw Error("Lost active ground");
        ground.advance();
        return ground.controller.step(ground.current(), [dx * stick, dz * stick]);
      }
      for (let i = 0; i < ticks; i++) {
        const step = advance(axis);
        if (step.kind !== "Moved")
          throw Error(JSON.stringify({ i, step, pose: ground.controller.snapshot() }));
      }
      const pose = ground.controller.snapshot();
      if (!pose) throw Error("Lost approach");
      expect(pose.support).toBe(owner);
      const [x, y0, z] = pose.centre;
      const here = [x + ox - shift[0], y0, z + oz - shift[1]] as const;
      expect(surfaces.inspect(here, [0, -1, 0], 1.2)).toMatchObject({
        owner: plot.item.id,
        part: "frontage.walk",
      });
      const face = surfaces.inspect(here, [dx, 0, dz], 0.9);
      expect(face?.owner).toBe(plot.item.id);
      expect(face?.part).toContain(".door.leaf.");
      expect(
        ray({ ...ground.current(), from: pose.centre, to: [x + dx * 0.9, y0, z + dz * 0.9] }),
      ).toMatchObject({ kind: "Hit", owner });
      // The closed leaf should actually stop this body. No second reset or
      // camera jump may stand in for reversing all the way to the street.
      let extra = 0;
      while (extra < 10) {
        const prior = ground.controller.snapshot();
        const attempt = advance(1);
        if (attempt.kind === "Moved") {
          extra++;
          continue;
        }
        expect(attempt).toMatchObject({ kind: "Blocked", reason: "obstacle", owner });
        expect(ground.controller.snapshot()).toEqual(prior);
        break;
      }
      expect(extra).toBeLessThan(10);
      for (let i = 0; i < extra + ticks; i++)
        expect(advance(i < extra ? -1 : -axis).kind).toBe("Moved");
      expect(ground.current().tick).toBe((approach?.ticks ?? 0) + 2 * (ticks + extra) + 1);
      const end = ground.controller.snapshot();
      if (!end) throw Error("Lost return");
      expect(end.support).toBe(terrain);
      expect(end.centre[0]).toBeCloseTo(startX, 5);
      expect(end.centre[2]).toBeCloseTo(startZ, 5);
      expect(end.centre[1]).toBeCloseTo(start.centre[1], 3);
      approach?.reverse();
      expect(ground.current().tick).toBe(2 * ((approach?.ticks ?? 0) + ticks + extra) + 1);
      if (approach) {
        await rebaseJoin(a, scene, backend, blocks, signal, (at) => transfer(a, at), trim);
        expect(ground.current().covered).toBeUndefined();
      }
      if (trip.split) {
        const shortened = trim(street, [sx, sz], [dx, dz], pitch);
        const replacement = await prepareFrontierSolids(scene, field, shortened, signal, cell);
        try {
          expect(
            backend.admit(
              cell,
              blocks.map((b) => (b.cell && same(cell, b.cell) ? replacement : b)),
            ),
          ).toBe(false);
          expect(backend.rejection).toBe("Missing native path support");
          expect(ground.current().covered).toBeUndefined();
          const old = currentWindow();
          if (!old) throw Error("Lost prior walkable district");
          const cast = createSolidRayQuery(scene, () => old.current(), 1, siteWalker.endpointError);
          const x = sx + dx * pitch * 0.49,
            z = sz + dz * pitch * 0.49;
          expect(
            cast({ ...old.current(), from: [x, y + 0.075, z], to: [x, y + 0.015, z] }),
          ).toMatchObject({ kind: "Hit", owner: terrain });
        } finally {
          replacement.dispose();
        }
      }
      expect(a.cold.captureRootCheckpoint()).toEqual(a.saved);
    } finally {
      backend.dispose();
      for (const b of blocks) b.dispose();
      retained.dispose();
      scene.dispose();
      engine.dispose();
    }
  },
  30000,
);
