import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import {
  buildSiteGeometry,
  observeRiverSpans,
  type SiteSample,
  type Cell,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  siteGeneration,
  restoreSite,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
  roadSurface,
} from "@scenurgy/settlement-pack/frontier";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";

const signal = new AbortController().signal;
const size = 27,
  lateral = 7;

/** Transform both corners and cell centres. A width of 27 puts the high
 * rim inside the last partial block, unlike the two negative outlets.
 * @param yaw - Number of quarter turns. @param seed - Recorded independent seed.
 * @param pitch - Ground spacing in metres; not necessarily dyadic. */
function survey(yaw: number, seed: number, pitch: number) {
  const rotate = ([x, z]: Cell, n = size - 1): Cell =>
    yaw === 0 ? [x, z] : yaw === 1 ? [n - z, x] : yaw === 2 ? [n - x, n - z] : [z, n - x];
  const outlet = rotate([lateral, 0]),
    next = rotate([lateral, -1]);
  const first: Cell = [Math.floor(next[0] / frontierSide), Math.floor(next[1] / frontierSide)];
  const step: Cell = [next[0] - outlet[0], next[1] - outlet[1]];
  const origin = (axis: 0 | 1) =>
    (outlet[axis] + next[axis] + 1) / 2 - (first[axis] + 0.5) * frontierSide;
  const ax = origin(0),
    az = origin(1);
  return { yaw, seed, pitch, rotate, outlet, first, step, ax, az };
}
type Survey = ReturnType<typeof survey>;
/** Keep exactly two openings in the river boundary. The regional solver must
 * choose a real interior crossing and a separate, dry end of the road. No
 * special display preset, mesh name or signed tile coordinate is sent to it.
 * @param frame - Transformed cold-request fixture. */
async function retained(frame: Survey) {
  const { seed, pitch, rotate, outlet, step } = frame;
  const installation = await installSiteProviders([siteBuildings, districtSitePack, siteVehicles]);
  const root = {
    world: parseDurableId("front:basin", ""),
    timeline: parseDurableId("front:bank", ""),
    seed: parseWorldSeed(seed),
    catalog: installation.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++)
      if ((x === 0 || x === size - 1 || z === 0 || z === size - 1) && x !== 13)
        samples.push({ at: rotate([x, z]), layer: "water", value: 0 });
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { installation });
  const draft = siteDraft(root, {
    size,
    cellSize: pitch,
    style: { period: 0.63, richness: 0.51, hue: 19 },
    relief: 3.25,
    vegetation: 0.32,
    rivers: 0,
    lakes: 0,
    samples,
    zones: [
      {
        id: "gate",
        vertices: (
          [
            [6, 5],
            [21, 5],
            [21, 21],
            [6, 21],
          ] as const
        ).map((v) => rotate(v, size)),
      },
    ],
    features: [{ id: "basin", kind: "river", zones: ["gate"], crossing: true }],
    courses: [
      { id: "artery", layer: "road", vertices: [outlet, rotate([lateral, 4]), rotate([4, 4])] },
    ],
    items: [
      { id: "dock", form: "built:Industry", uses: ["built:use.Warehouse"] },
      { id: "hauler", form: "move:Freight", uses: ["move:use.Road"] },
    ],
    links: [{ kind: "connect", from: "dock", to: "hauler", distance: 1 }],
  });
  const result = await host.handle(canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const frozen = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(frozen));
  const { plan, request } = await restoreSite(cold, undefined, installation);
  expect(observeRiverSpans(request, plan)?.has("basin")).toBe(true);
  expect(plan.placed.map((p) => p.form).sort()).toEqual(["built:Depot", "move:Lorry"]);
  const field = planSiteFrontier(request, plan, installation.stock);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(field.ports).toContainEqual(
    expect.objectContaining({ kind: "road", at: outlet, out: step }),
  );
  expect(field.ports).toContainEqual(
    expect.objectContaining({ kind: "river", feature: "basin", at: rotate([13, 0]), out: step }),
  );
  return {
    field,
    base: buildSiteGeometry(plan, "near", 0, size, undefined, installation.stock),
    cold,
    frozen,
  };
}

/** Change only the contact class of selected triangles. The original red
 * control removed one whole side of the first exterior half-arm. Also drop
 * one triangle at a time on both lanes and both sides of the display cut.
 * Positions, indices, hub and the opposite half remain byte-identical.
 * @param geometry - Exact signed first block. @param frame - Survey transform.
 * @param fault - All of one lateral half, or one of eight body triangles. */
function skin(geometry: SiteGeometry, frame: Survey, fault: number): SiteGeometry {
  const {
    step: [dx, dz],
    pitch,
    ax,
    az,
  } = frame;
  let removed = 0;
  const batches = geometry.batches.map((b) => {
    const parts = b.parts.flatMap((p) => {
      if (p.part !== "path") return [p];
      return Array.from({ length: p.faceCount }, (_, i) => {
        const firstFace = p.firstFace + i;
        const centre = (d: number) => {
          let sum = 0;
          for (let k = 0; k < 3; k++)
            sum += Number(b.positions[3 * Number(b.indices[3 * firstFace + k]) + d]);
          return sum / (3 * pitch);
        };
        const x = centre(0) - ax,
          z = centre(2) - az;
        const u = z * dx - x * dz,
          v = x * dx + z * dz;
        // A seam vertex on the cut has v=0. The two triangles of a lateral half
        // have their centroids roughly 0.08 and 0.16 pitch away from the axis.
        const code = 4 * Number(v > 0) + 2 * Number(u > 0) + Number(Math.abs(u) > 0.12);
        const hide =
          Math.max(Math.abs(u), Math.abs(v)) < 0.25 &&
          (fault === -1 ? u > 0 && v > 0 : code === fault);
        if (hide) removed++;
        return { ...p, firstFace, faceCount: 1, part: hide ? "wheel-track" : "path" };
      });
    });
    return { ...b, parts };
  });
  expect(removed).toBe(fault === -1 ? 2 : 1);
  return { ...geometry, batches };
}

/** Shave one corner of just one half-arm by 0.125 mm. No class, index,
 * opposite corner, station height or lateral probe location changes.
 * @param mesh - Authoritative unaltered signed block.
 * @param frame - Local clipped seam, not the origin of the whole map. */
function shave(mesh: SiteGeometry, frame: Survey): SiteGeometry {
  const {
    pitch,
    ax,
    az,
    step: [dx, dz],
  } = frame;
  const copy = structuredClone(mesh);
  for (const b of copy.batches)
    for (const p of b.parts) {
      if (p.part !== "path") continue;
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const k = 3 * Number(b.indices[i]);
        const x = Number(b.positions[k]) / pitch - ax,
          z = Number(b.positions[k + 2]) / pitch - az;
        if (Math.abs(z * dx - x * dz - 0.247) > 1e-5 || Math.abs(x * dx + z * dz) > 1e-5) continue;
        b.positions[k] = Number(b.positions[k]) + dz * 0.000125;
        b.positions[k + 2] = Number(b.positions[k + 2]) - dx * 0.000125;
        expect(
          Math.abs(Number(b.positions[k + 2]) / pitch - az) * Math.abs(dx) +
            Math.abs(Number(b.positions[k]) / pitch - ax) * Math.abs(dz),
        ).toBeLessThan(0.247 - 1e-5);
        return copy;
      }
    }
  throw Error("Missing exposed rim");
}

it.each([
  [0, 2025104881, 3.8],
  [1, 1484644221, 4.875],
  [2, 1379555304, 5.25],
  [3, 1011586827, 4],
] as const)(
  "refuses one missing native shoulder triangle at a signed outlet, yaw %i",
  async (yaw, seed, pitch) => {
    const frame = survey(yaw, seed, pitch);
    const { field, base, cold, frozen } = await retained(frame);
    const {
      first,
      ax,
      az,
      step: [dx, dz],
    } = frame;
    const wasm = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    const native = await HavokPhysics({ wasmBinary: new Uint8Array(wasm).buffer });
    const engine = new NullEngine(),
      scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native))).toBe(true);
    const retainedContact = await prepareFrontierSolids(scene, field, base, signal);
    const backend = frontierContacts(scene, field, retainedContact, () => true);
    const blocks: FrontierSolids[] = [];
    try {
      for (let z = first[1] - 2; z <= first[1] + 2; z++)
        for (let x = first[0] - 2; x <= first[0] + 2; x++) {
          const at: Cell = [x, z];
          const { geometry } = buildFrontierBlock(field, at);
          blocks.push(await prepareFrontierSolids(scene, field, geometry, signal, at));
        }
      expect(backend.admit(first, blocks), backend.rejection).toBe(true);
      const original = backend.ready;
      const { geometry } = buildFrontierBlock(field, first);
      if (!original || !geometry) throw Error("Missing frontier contacts");
      const y = roadSurface(field.sample(...frame.outlet).y, false);
      function measure(across: number, distance: number) {
        const ground = backend.ready?.ground;
        if (!ground) throw Error("No verified ground");
        const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
        const x = ax * pitch + dx * distance - dz * across,
          z = az * pitch + dz * distance + dx * across;
        return ray({ ...ground.current(), from: [x, y + 0.02, z], to: [x, y - 0.02, z] });
      }
      const edge = siteWalker.radius + siteWalker.skinMetres;
      const who = ["frontier", ...first].join(":");
      const check = () => {
        for (const x of [-edge, 0, edge])
          for (const d of [-0.6, -0.1, 0.1, 0.6])
            expect(measure(x, d)).toMatchObject({ kind: "Hit", owner: who });
      };
      check();
      // Every rejection must restore a fresh, usable epoch of the old window.
      // A body-count equality on its own cannot demonstrate successful rollback.
      const deny = (candidate: FrontierSolids) => {
        const previous = backend.ready;
        if (!previous) throw Error("Uncovered previous window");
        const admitted = backend.admit(
          first,
          blocks.map((b) => (b.cell?.[0] === first[0] && b.cell[1] === first[1] ? candidate : b)),
        );
        expect(admitted).toBe(false);
        expect(backend.rejection).toBe("Missing native path support");
        expect(previous.ground.current().covered).toBeUndefined();
        expect(backend.ready).toMatchObject({ bodies: original.bodies });
        check();
      };
      const clipped = await prepareFrontierSolids(
        scene,
        field,
        shave(geometry, frame),
        signal,
        first,
      );
      try {
        deny(clipped);
      } finally {
        clipped.dispose();
      }
      for (const fault of [-1, 0, 1, 2, 3, 4, 5, 6, 7]) {
        const candidate = await prepareFrontierSolids(
          scene,
          field,
          skin(geometry, frame, fault),
          signal,
          first,
        );
        try {
          deny(candidate);
        } finally {
          candidate.dispose();
        }
      }
      // Even a complete, correctly shaped road may not borrow a foreign owner.
      const real = blocks.find((b) => b.cell?.[0] === first[0] && b.cell[1] === first[1]);
      if (!real) throw Error("Missing seam owner");
      deny({
        ...real,
        solids: real.solids.map((s) => ({ ...s, owner: parseDurableId("frontier:99:99", "") })),
      });
      expect(cold.captureRootCheckpoint()).toEqual(frozen);
    } finally {
      backend.dispose();
      for (const b of blocks) b.dispose();
      retainedContact.dispose();
      scene.dispose();
      engine.dispose();
    }
  },
  60000,
);
