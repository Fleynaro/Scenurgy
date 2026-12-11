import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { buildSiteGeometry, solveSite } from "@scenurgy/settlement-pack";
import type { SiteBatch, SiteGeometry, SiteRequest, SiteSample } from "@scenurgy/settlement-pack";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  enterSiteGround,
  installSiteGround,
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
  it("uses the actual deck across a water barrier and refuses to stand on open water", async () => {
    const samples: SiteSample[] = [];
    for (let z = 0; z < 11; z++)
      for (let x = 4; x <= 6; x++) samples.push({ at: [x, z], layer: "water", value: 1 });
    for (let x = 2; x <= 8; x++) samples.push({ at: [x, 5], layer: "road", value: 1 });
    const result = solveSite({ ...req, items: [], samples });
    if (result.kind !== "Witness") throw Error("No surveyed span");
    const { plan } = result,
      life = new AbortController(),
      surfaces = await readSiteSurfaces(buildSiteGeometry(plan), plan, life.signal);
    if (!surfaces) throw Error("Missing constructed deck");
    const { scene, engine } = await nativeScene();
    const ground = await installSiteGround(scene, plan, surfaces, life.signal);
    try {
      if (!ground) throw Error("No active span contacts");
      expect(ground.controller.reset(ground.current(), [-9, 1.15, 0]).kind).toBe("Placed");
      for (let i = 0; i < 168; i++) {
        ground.advance();
        expect(ground.controller.step(ground.current(), [1, 0]).kind).toBe("Moved");
      }
      expect(ground.controller.snapshot()?.centre[0]).toBeGreaterThan(8);
      expect(ground.controller.reset(ground.current(), [0, 1.1, -6])).toMatchObject({
        kind: "Blocked",
        reason: "unsupported",
      });
    } finally {
      ground?.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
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
