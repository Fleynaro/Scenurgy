import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import HavokPhysics from "@babylonjs/havok";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  installedSite,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { courseGeometryDigest } from "@scenurgy/settlement-pack/specialists/course";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { buildSiteGeometry, solveSite } from "@scenurgy/settlement-pack";
import type {
  Cell,
  SiteBatch,
  SiteGeometry,
  SiteRequest,
  SiteSample,
} from "@scenurgy/settlement-pack";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";

const style = { hue: 32, period: 0.23, richness: 0.55 };
const req: SiteRequest = {
  size: 11,
  cellSize: 3,
  seed: 92,
  style,
  rivers: 0,
  lakes: 0,
  relief: 0,
  vegetation: 0,
  samples: [],
  links: [],
  items: [
    {
      id: "lodge",
      form: "house",
      style,
      width: 3,
      depth: 3,
      pin: [5, 5],
      floors: 1,
      support: "land",
      entrance: true,
    },
  ],
};
function actual() {
  const r = solveSite(req);
  if (r.kind !== "Witness") throw Error("No spatial witness for test");
  return { plan: r.plan, geometry: buildSiteGeometry(r.plan) };
}
/** Highest intersection with the named constructed surface, in the rendered metre frame. */
function surfaceHeight(geometry: SiteGeometry, ray: Ray, owner: string | null, part: string) {
  let y = -Infinity;
  for (const batch of geometry.batches) {
    const vertex = (i: number) => Vector3.FromArray(batch.positions, 3 * Number(batch.indices[i]));
    for (const range of batch.parts) {
      if (range.owner !== owner || range.part !== part) continue;
      for (let f = range.firstFace; f < range.firstFace + range.faceCount; f++) {
        const i = 3 * f;
        const hit = ray.intersectsTriangle(vertex(i), vertex(i + 1), vertex(i + 2));
        if (hit && hit.distance >= 0) y = Math.max(y, ray.origin.y - hit.distance);
      }
    }
  }
  return y;
}
/** @returns Isolated right-handed native test scene, using the checked-in Havok ABI. */
async function nativeScene() {
  const binary = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const backend = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer }),
    engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, backend))).toBe(true);
  return { engine, scene };
}
describe("physical and optical realization of the complete committed site", () => {
  it.each([
    { condition: "pinned on level ground", cliff: false, pinned: true, target: [4, 4] },
    { condition: "free beside a locked ledge", cliff: true, pinned: false, target: [1, 4] },
    { condition: "pinned against the ledge", cliff: true, pinned: true, target: null },
  ])("checks the sleeping surface of a bed $condition", async ({ cliff, pinned, target }) => {
    const size = 9,
      cellSize = 4;
    const root = {
      world: parseDurableId("director:sleep", ""),
      timeline: parseDurableId("director:root", ""),
      seed: parseWorldSeed(49203),
      catalog: (await installedSite()).metadata.lock,
      writerEpoch: 1,
      nextSequence: 1,
      revision: 0,
    };
    const samples: SiteSample[] = [];
    for (let z = 0; z < size; z++)
      for (let x = 0; x < size; x++) {
        const raised = (z === 4 && (x === 3 || x === 5)) || (x === 4 && z === 3);
        samples.push({ at: [x, z], layer: "height", value: cliff && raised ? 1 : 0 });
      }
    // Only the two end cells of this strip may hold the bed. The original centre and
    // its southern approach have equal heights in every case, including the buried bed.
    for (const x of [2, 3]) samples.push({ at: [x, 4], layer: "exclude", value: 1 });
    const draft = siteDraft(root, {
      ...req,
      size,
      cellSize,
      relief: 8,
      samples,
      items: [{ id: "bunk", form: "sleep", region: [1, 4, 4, 4], ...(pinned && { pin: [4, 4] }) }],
    });
    const journal = new WorldJournal(root),
      before = journal.read();
    const host = await siteGeneration(journal);
    const result = await host.handle(canonicalJson(draft), new AbortController().signal);
    if (!target) {
      expect(result.kind).toBe("Unresolved");
      expect(journal.read()).toBe(before);
      expect(journal.head().revision).toBe(0);
      expect(journal.batches(undefined, 1)).toEqual([]);
      expect(journal.commandReceipts(undefined, 1)).toEqual([]);
      return;
    }
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
    const { plan } = await restoreSite(cold);
    expect(plan.placed).toMatchObject([{ id: "bunk", form: "bed", at: target }]);
    const foot = cold.read().asset(parseDurableId("site:bunk", ""))?.pose.position;
    if (!foot) throw Error("Missing sleeping place");
    const geometry = buildSiteGeometry(plan),
      half = (size * cellSize) / 2;
    for (const dx of [-0.55, 0.55])
      for (const dz of [-0.4, 0.4]) {
        const ray = new Ray(
          new Vector3(foot[0] - half + dx, 20, foot[2] - half + dz),
          Vector3.Down(),
        );
        const ground = surfaceHeight(geometry, ray, null, "ground");
        const mattress = surfaceHeight(geometry, ray, "bunk", "mattress");
        expect(ground).toBeCloseTo(foot[1], 5);
        expect(mattress - ground).toBeGreaterThan(0.5);
      }
  });
  it("walks through a real cottage threshold, stops at its opposite solid wall and releases every native body", async () => {
    const { plan, geometry } = actual(),
      life = new AbortController(),
      surfaces = await readSiteSurfaces(geometry, plan, life.signal);
    if (!surfaces) throw Error("No complete construction surfaces");
    const { scene, engine } = await nativeScene();
    const ground = await installSiteGround(scene, plan, surfaces, life.signal);
    try {
      if (!ground) throw Error("No native lease");
      const spawn = enterSiteGround(plan, ground);
      expect(spawn).toBeDefined();
      const t = plan.placed[0]?.turn ?? 0,
        dx = [0, 1, 0, -1][t] ?? 0,
        dz = [1, 0, -1, 0][t] ?? 0;
      const projection = () => {
        const p = ground.controller.snapshot()?.centre ?? [0, 0, 0];
        return Number(p[0]) * dx + Number(p[2]) * dz;
      };
      expect(projection()).toBeCloseTo(6, 3);
      const start = ground.controller.snapshot()?.centre;
      if (!start) throw Error("Missing ground pose");
      const hit = surfaces.inspect([start[0], 1.5, start[2]], [-dx, 0, -dz], 20);
      expect(hit?.owner).toBe("lodge");
      // The opening transmits the sight beam into the rear of the shell. A collision proxy
      // across the frontage would also prevent these steps from crossing the foundation plane.
      for (let i = 0; i < 110; i++) {
        ground.advance();
        if (ground.controller.step(ground.current(), [-dx, -dz]).kind !== "Moved") break;
      }
      expect(projection()).toBeLessThan(-2);
      expect(projection()).toBeGreaterThan(-4.3);
      expect(ground.controller.step(ground.current(), [-dx, -dz])).toMatchObject({
        kind: "Blocked",
      });
      life.abort();
      expect(ground.current().covered).toBeUndefined();
    } finally {
      ground?.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
  const tread = { namespace: "tread", version: "1.0.0", symbols: [], recipes: [] } as const;
  const revised = { ...tread, roadProfile: "clear-rim/v1" } as const;
  it("locks the road section separately from the supplier name and refuses two owners", async () => {
    const historical = await installedSite();
    expect(historical.metadata.lock).toBe(
      "ec8e4e5ecc1826b42cb877d268f0cb365a2378331ca9448b97ef4054ca4957af",
    );
    expect(historical.stock.roadProfile).toBeUndefined();
    const base = await installSiteProviders([tread]);
    const kit = await installSiteProviders([revised]);
    expect(kit.metadata.lock).not.toBe(base.metadata.lock);
    expect(kit.stock.roadProfile).toBe(revised.roadProfile);
    await expect(
      installSiteProviders([revised, { ...revised, namespace: "rival" }]),
    ).rejects.toThrow("competing road section");
    const invalid = structuredClone(revised);
    Reflect.set(invalid, "roadProfile", "unknown/v7");
    await expect(installSiteProviders([invalid])).rejects.toThrow("Unknown or competing");
  });
  it.each([
    { direction: "east", cellSize: 1, relief: 0, section: revised },
    { direction: "south", cellSize: 1, relief: 0, section: revised },
    { direction: "east", cellSize: 3, relief: 0, section: revised },
    { direction: "east", cellSize: 3, relief: 0 },
    { direction: "east", cellSize: 1, relief: 0 },
    { direction: "south", cellSize: 1, relief: 0 },
    { direction: "south", cellSize: 1, relief: 4 },
    { direction: "east", cellSize: 1.27, relief: 4 },
    { direction: "east", cellSize: 2.5, relief: 4 },
    ...[0, 0.075, 0.15, 0.24, 0.32, 0.4, 0.48, 0.5].map((bank, i) => ({
      direction: i % 2 ? "south" : "east",
      cellSize: 1,
      relief: 1,
      bank,
      feasible: bank <= 0.15,
    })),
    { direction: "south", cellSize: 3, relief: 1, bank: 0.4, feasible: true },
    { direction: "east", cellSize: 1, relief: 4, bank: 0, sideRidge: true, feasible: true },
  ])(
    "checks the $direction connection at $cellSize m per cell, relief $relief, bank $bank, profile $section.roadProfile",
    async (variation) => {
      const { direction, cellSize, relief } = variation;
      const bank = "bank" in variation ? variation.bank : undefined;
      const orient = (along: number, across: number): Cell =>
        direction === "east" ? [along, across] : [across, along];
      const samples: SiteSample[] = [];
      for (let along = 0; along < req.size; along++)
        for (let across = 0; across < req.size; across++) {
          const at = orient(along, across);
          if (along >= 4 && along <= 6) samples.push({ at, layer: "water", value: 1 });
          if (across !== 5 || along < 2 || along > 8) samples.push({ at, layer: "road", value: 0 });
          if (bank !== undefined && (along < 4 || along > 6))
            samples.push({
              at,
              layer: "height",
              value:
                "sideRidge" in variation && (along === 3 || along === 7) && across === 6 ? 1 : bank,
            });
        }
      const profile = "section" in variation ? variation.section : undefined;
      const installation = profile ? await installSiteProviders([profile]) : await installedSite();
      const root = {
        world: parseDurableId("director:crossing", ""),
        timeline: parseDurableId("director:root", ""),
        seed: parseWorldSeed(req.seed),
        catalog: installation.metadata.lock,
        writerEpoch: 1,
        nextSequence: 1,
        revision: 0,
      };
      const journal = new WorldJournal(root),
        host = await siteGeneration(journal, undefined, { installation }),
        life = new AbortController();
      const draft = siteDraft(root, {
        size: req.size,
        cellSize,
        style,
        rivers: 0,
        lakes: 0,
        relief,
        vegetation: 0,
        samples,
        items: [
          { id: "start", form: "lamp", pin: orient(1, 5) },
          { id: "end", form: "lamp", pin: orient(9, 5) },
        ],
        links: [{ from: "start", to: "end", kind: "connect", distance: 1 }],
      });
      const outcome = await host.handle(canonicalJson(draft), life.signal);
      if ("feasible" in variation && !variation.feasible) {
        expect(outcome.kind).toBe("Unresolved");
        expect(journal.head().revision).toBe(0);
        expect(journal.batches(undefined, 1)).toEqual([]);
        return;
      }
      expect(outcome).toMatchObject({
        kind: "Committed",
        outcome: { revision: 1 },
      });
      const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
      if (profile) await expect(restoreSite(cold)).rejects.toThrow("Unsupported site edition");
      const kit = profile ? await installSiteProviders([profile]) : installation;
      const { plan } = await restoreSite(cold, undefined, kit);
      const geometry = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
      if (profile && cellSize === 3) {
        // Already wide enough: even the normals, colours and attribution must be unchanged.
        const job = kit.metadata.lock;
        expect(await courseGeometryDigest(job, geometry)).toBe(
          await courseGeometryDigest(job, buildSiteGeometry(plan)),
        );
      }
      const surfaces = await readSiteSurfaces(geometry, plan, life.signal);
      if (!surfaces) throw Error("Missing constructed deck");
      if (relief === 0 && (cellSize === 1 || cellSize === 3)) {
        // Freeze the existing edition, not an ideal cross-section computed by the builder.
        // The 1 m pitch hub ends at 361.735 mm. Just inside, its bevel leaves less than
        // 300 mm per side (radius + skin = 302 mm). Bracket that cut on hub and arm.
        // The later native centreline walk is a separate fact, not a full-width proof.
        const solid = surfaces.contacts.find((s) => s.owner === null);
        if (!solid) throw Error("Missing indexed land contact");
        const a = new Vector3(),
          b = new Vector3(),
          c = new Vector3();
        const point = (i: number, v: Vector3) =>
          Vector3.FromArrayToRef(solid.positions, 3 * Number(solid.indices[i]), v);
        const stations = profile ? [0.32, 0.352, 0.3617, 0.372] : [0.32, 0.352, 0.372];
        const offsets = profile ? [-0.337, -0.3, 0, 0.3, 0.337] : [-0.3, 0, 0.3];
        for (const sign of [-1, 1])
          for (const along of stations)
            for (const across of offsets) {
              const [x, z] = orient(sign * along, across);
              // Clip both probes to the deck layer; a hit on water or bed below is not support.
              const from = [x, 0.16, z] as const;
              const optical = surfaces.inspect(from, [0, -1, 0], 0.06);
              const ray = new Ray(new Vector3(...from), Vector3.Down(), 0.06);
              let top = -Infinity;
              for (let i = 0; i < solid.indices.length; i += 3) {
                const hit = ray.intersectsTriangle(point(i, a), point(i + 1, b), point(i + 2, c));
                if (hit && hit.distance >= 0) top = Math.max(top, from[1] - hit.distance);
              }
              const notch = !profile && cellSize === 1 && along === 0.352 && across !== 0;
              if (notch) {
                expect(optical).toBeNull();
                expect(top).toBe(-Infinity);
              } else {
                expect(optical).toMatchObject({ owner: null, part: "bridge-deck" });
                expect(top).toBeCloseTo(0.12, 5);
              }
            }
      }
      const { scene, engine } = await nativeScene();
      const ground = await installSiteGround(scene, plan, surfaces, life.signal);
      try {
        if (!ground) throw Error("No active span contacts");
        const [sx, sz] = orient(-3 * cellSize, bank === undefined ? 0 : 0.019),
          forward = orient(1, 0);
        const start = plan.placed.find((p) => p.id === "start");
        if (!start) throw Error("Missing bound origin");
        expect(ground.controller.reset(ground.current(), [sx, start.y + 1.15, sz]).kind).toBe(
          "Placed",
        );
        const ticks = Math.round((6 * cellSize) / siteWalker.stepMetres);
        for (let i = 0; i < ticks; i++) {
          ground.advance();
          expect(ground.controller.step(ground.current(), forward)).toMatchObject({
            kind: "Moved",
          });
        }
        const centre = ground.controller.snapshot()?.centre;
        if (!centre) throw Error("Missing arrival pose");
        expect(Math.abs(centre[direction === "east" ? 0 : 2] - 3 * cellSize)).toBeLessThan(
          siteWalker.stepMetres,
        );
        // Reverse from the actual arrival pose, including each slope/level seam.
        for (let i = 0; i < ticks; i++) {
          ground.advance();
          expect(
            ground.controller.step(ground.current(), [-forward[0], -forward[1]]),
          ).toMatchObject({ kind: "Moved" });
        }
        const [wx, wz] = orient(0, -2 * cellSize);
        expect(ground.controller.reset(ground.current(), [wx, 1.1, wz])).toMatchObject({
          kind: "Blocked",
          reason: "unsupported",
        });
      } finally {
        ground?.dispose();
        scene.dispose();
        engine.dispose();
      }
    },
  );
  it("keeps a 12-storey tower, a 40 m mountain face and a standing eye in one real 10 m/cell frame", async () => {
    const samples: SiteSample[] = [];
    for (let z = 0; z < 11; z++)
      for (let x = 0; x < 11; x++)
        samples.push(
          { at: [x, z], layer: "height", value: x < 2 ? 0 : 1 },
          { at: [x, z], layer: "clear", value: 1 },
        );
    const r: SiteRequest = {
      ...req,
      cellSize: 10,
      relief: 40,
      samples,
      items: [
        {
          id: "tall",
          form: "tower",
          style,
          width: 3,
          depth: 3,
          floors: 12,
          support: "land",
          entrance: true,
          pin: [6, 5],
        },
      ],
    };
    const result = solveSite(r);
    if (result.kind !== "Witness") throw Error("Missing high-relief tower");
    const { plan } = result,
      signal = new AbortController().signal,
      geometry = buildSiteGeometry(plan),
      surfaces = await readSiteSurfaces(geometry, plan, signal);
    if (!surfaces) throw Error("Missing native tower surfaces");
    const { scene, engine } = await nativeScene(),
      ground = await installSiteGround(scene, plan, surfaces, signal);
    try {
      if (!ground) throw Error("No tower lease");
      const spawn = enterSiteGround(plan, ground);
      expect(spawn?.pose.centre[1]).toBeGreaterThan(40);
      expect(spawn?.pose.centre[1]).toBeLessThan(41.4);
      const ray = createSolidRayQuery(scene, () => ground.current(), 170, 1e-5),
        roof = ray({ ...ground.current(), from: [10, 130, 0], to: [10, 42, 0] });
      expect(roof).toMatchObject({ kind: "Hit", owner: "site:tall" });
      if (roof.kind === "Hit") expect(roof.position[1]).toBeGreaterThan(80);
      const obs = surfaces.inspect([10, 131, 0], [0, -1, 0], 100);
      expect(obs?.owner).toBe("tall");
      // The same terrain triangles rise 40 m over 10 m between x=-40 and x=-30.
      // At their midpoint no upright surface within the policy grade may certify a spawn.
      expect(ground.controller.reset(ground.current(), [-35, 21.15, 0])).toMatchObject({
        kind: "Blocked",
        reason: "grade",
      });
      expect(ground.controller.snapshot()?.centre).toEqual(spawn?.pose.centre);
    } finally {
      ground?.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
  it("stops an eye ray at the nearest opaque surface, passes optically through glazing, and refuses partial survey coverage", async () => {
    const { plan, geometry } = actual(),
      signal = new AbortController().signal;
    const pane = (material: SiteBatch["material"], part: string, z: number): SiteBatch => ({
      material,
      positions: Float32Array.from([-1, 0, z, 1, 0, z, 1, 2, z, -1, 2, z]),
      normals: new Float32Array(12),
      colors: new Float32Array(16),
      indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
      parts: [{ owner: null, part, firstFace: 0, faceCount: 2 }],
    });
    const data: SiteGeometry = {
      ...geometry,
      owners: [],
      batches: [
        pane("stone", "rear wall", 6),
        pane("glass", "glazing", 2),
        pane("wood", "shutter", 4),
      ],
    };
    const empty = { ...plan, placed: [] };
    const read = await readSiteSurfaces(data, empty, signal);
    expect(read?.inspect([0, 1, 0], [0, 0, 9], 20)?.part).toBe("shutter");
    expect(read?.inspect([0, 1, 0], [0, 0, 1], 3.9)).toBeNull();
    expect(read?.inspect([0, 1, 7], [0, 0, -1], 20)?.part).toBe("rear wall");
    expect(read?.contacts[0]?.indices.length).toBe(18);
    expect(await readSiteSurfaces({ ...data, detail: "far" }, empty, signal)).toBeUndefined();
    expect(
      await readSiteSurfaces(
        { ...data, coverage: { ...data.coverage, firstRow: 1 } },
        empty,
        signal,
      ),
    ).toBeUndefined();
    expect(await readSiteSurfaces(data, plan, signal)).toBeUndefined();
  });
});
