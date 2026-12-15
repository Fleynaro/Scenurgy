import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { RigPlayer } from "../../apps/client/gallery/rendering/rig";
import { expect, test } from "vitest";
import { composePoses, type AssetRig, type LocalPose, type MotionFrame } from "@scenurgy/asset-sdk";
import { animalMotions, walkerLegs } from "@scenurgy/animations-pack/animals";
import {
  atAtDefaults,
  atAtGallery,
  buildAtAt,
  describeAtAt,
} from "@scenurgy/star-wars-pack/vehicles/at-at";
import { measure } from "../../apps/client/gallery/catalog";

function solver(rig: AssetRig) {
  const match = animalMotions.filter((m) => m.supportsRig(rig));
  expect(match.map((m) => m.id)).toEqual(["animations:mechanical-walker"]);
  const motion = match[0];
  if (!motion) throw Error("Missing solver");
  return motion;
}

test("the supplied shell has a single owner per triangle; section and range bindings survive distance changes", async () => {
  const { construction: c, shell: inventory } = await describeAtAt();
  const total = (level: number) =>
    inventory.filter((r) => r.last >= level).reduce((sum, r) => sum + r.triangles, 0);
  const bone = new Map(inventory.map((r) => [r.part, r.owner]));
  expect(total(0)).toBe(39602);
  expect(inventory.find((m) => m.part === "head.viewport")?.triangles).toBe(12);
  const counts: number[] = [];
  let previous: AssetRig | undefined;
  let dimensions: ReturnType<typeof measure>["size"] | undefined;
  for (const level of [0, 1, 2]) {
    const model = await buildAtAt(level);
    const stats = measure(model);
    if (dimensions) expect(stats.size).toEqual(dimensions);
    dimensions = stats.size;
    const rig = model.rig;
    if (!rig) throw Error("Missing skeleton");
    expect(rig.joints).toHaveLength(20);
    if (previous) expect(rig.joints).toEqual(previous.joints);
    previous = rig;
    const parts = new Set<string>();
    let shell = 0;
    for (const mesh of model.meshes) {
      const skin = mesh.skin;
      if (!skin) throw Error("Unskinned draw");
      const ranges = mesh.surfaces ?? [
        { firstIndex: 0, indexCount: mesh.indices.length, part: mesh.part },
      ];
      for (const { firstIndex, indexCount, part } of ranges) {
        parts.add(part);
        const owner = bone.get(part);
        if (owner) shell += indexCount / 3;
        const joint = rig.joints.findIndex((j) => j.id === (owner ?? part.split(".")[0]));
        if (joint < 0) throw Error("Missing owner for " + part);
        for (const index of mesh.indices.subarray(firstIndex, firstIndex + indexCount)) {
          if (skin.indices[4 * index] !== joint || skin.weights[4 * index] !== 1)
            throw Error("Split influence at " + part);
        }
      }
    }
    for (const leg of walkerLegs) expect(parts.has(leg + ".sole")).toBe(true);
    for (const leg of walkerLegs) expect(parts.has(leg + ".axle")).toBe(true);
    expect(parts.has("head.viewport")).toBe(true);
    expect(parts.has("head.pilot.cushion")).toBe(level !== 2);
    expect(shell).toBe(total(level));
    expect(stats.triangles).toBeGreaterThanOrEqual(shell);
    expect(c.supports.map((s) => s.part)).toEqual(walkerLegs.map((leg) => leg + "Foot"));
    expect(c.lods[level]?.exactParts.length).toBe(parts.size);
    expect(rig.clips.map((c) => c.id)).toEqual(["walk", "idle", "stop"]);
    counts.push(stats.triangles);
    console.info("AT-AT", level, stats, "shell", shell, "parts", parts.size);
  }
  expect(counts[0]).toBeGreaterThan(counts[1] ?? Infinity);
  expect(counts[1]).toBeGreaterThan(counts[2] ?? Infinity);
}, 30000);

test("the opened bridge and both accessible inspection decks replace covers, not the skeleton", async () => {
  const model = await buildAtAt(0, { inspection: 2, benches: 6 });
  const parts = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  for (const part of [
    "head.pilot.cushion",
    "head.copilotPanel.display",
    "head.observer.cushion",
    "head.pilotGauge.console",
    "head.bridgeWall.lining",
    "torso.landing.console",
    "torso.upperLeft5Fins.lining",
    "torso.upperLeft5.console",
    "torso.lowerRight5.cushion",
    "torso.ladder.lining",
  ])
    expect(parts).toContain(part);
  expect(parts).not.toContain("head.cheekLeft");
  expect(parts).toContain("head.shell");
  expect(parts).toContain("hull.shell");
  expect(model.rig?.joints.length).toBe(20);
  expect(measure(model).bytes).toBeGreaterThan(0);
});

test("paint quality is independent of distance and moving skin, with no cache-owned transferable buffers", async () => {
  if (!atAtGallery.buildInspection) throw Error("No inspection map provider");
  const values = { ...atAtDefaults, lod: "near" };
  const low = await atAtGallery.buildInspection(values, "eco"),
    high = await atAtGallery.buildInspection(values, "hd");
  const fresh = await buildAtAt(0, {}, "eco");
  const chart = (model: typeof high) => model.meshes.find((m) => m.surfaceMap)?.surfaceMap;
  expect(chart(low)?.width).toBe(128);
  expect(chart(high)?.width).toBe(512);
  expect(chart(low)?.rgba).not.toBe(chart(fresh)?.rgba);
  expect(chart(low)?.rgba.every((v, i) => chart(fresh)?.rgba[i] === v)).toBe(true);
  expect(measure(low).vertices).toBe(measure(high).vertices);
  expect(measure(low).triangles).toBe(measure(high).triangles);
  const limited = await atAtGallery.buildInspection(values, "eco", { geometryQuality: "eco" });
  expect(measure(limited).triangles).toBeLessThan(measure(low).triangles);
  await expect(buildAtAt(3)).rejects.toThrow();
  await expect(buildAtAt(0, { legs: 0.5 })).rejects.toThrow();
}, 30000);

/** @param rig - Parent-first rotations. @param frame - Solved sample.
 * @returns Ground points from an independent FK pass, not solver support flags. */
function soles(rig: AssetRig, frame: MotionFrame) {
  const world: LocalPose[] = [];
  const verdict = new Map<string, LocalPose>();
  for (const [i, j] of rig.joints.entries()) {
    const move = frame.translations[i],
      rotation = frame.rotations[i],
      parent = rig.joints[j.parent]?.at;
    if (!move || !rotation) throw Error("Missing pose");
    const local: LocalPose = {
      position: [
        j.at[0] - (parent?.[0] ?? 0) + move[0],
        j.at[1] - (parent?.[1] ?? 0) + move[1],
        j.at[2] - (parent?.[2] ?? 0) + move[2],
      ],
      rotation,
    };
    const base = world[j.parent];
    const pose = base ? composePoses(base, local) : local;
    world.push(pose);
    if (j.id.endsWith("Foot"))
      verdict.set(j.id, composePoses(pose, { position: [0, -j.at[1], 0], rotation: [0, 0, 0, 1] }));
  }
  return verdict;
}

test.each([
  {},
  { legs: 0.9, width: 0.83, length: 1.18, height: 10 },
  { legs: 1.14, width: 1.22, length: 0.86, height: 32 },
])(
  "gait IK holds supports across rest, steady travel and full stop %j",
  async (patch) => {
    const rig = (await buildAtAt(2, patch, "eco")).rig;
    if (!rig) throw Error("Missing rig");
    const source = solver(rig);
    for (const preset of source.presets) {
      const program = source.compile(rig, preset.request);
      const airborne = new Set<string>(),
        prior = new Map<string, number>();
      let error = 0,
        depth = 0;
      for (let i = 0; i <= 256; i++) {
        const time = (preset.request.duration * i) / 256;
        const frame = program.sample(time);
        expect(frame.diagnostics).toEqual([]);
        const feet = soles(rig, frame);
        let floor = 0;
        for (const [
          id,
          {
            position: [, y, z],
            rotation,
          },
        ] of feet) {
          depth = Math.min(y, depth);
          if (y > 1e-6) {
            airborne.add(id);
            prior.delete(id);
            continue;
          }
          floor++;
          const anchor = z + ((rig.stature ?? 0) * atAtDefaults.stride * i) / 256;
          if (preset.id === "walk" && prior.has(id))
            error = Math.max(error, Math.abs(anchor - (prior.get(id) ?? 0)));
          prior.set(id, anchor);
          expect(Math.abs(rotation[3])).toBeCloseTo(1, 5);
        }
        expect(floor).toBeGreaterThanOrEqual(3);
        if (preset.id !== "walk" && (i === 0 || i === 256)) expect(floor).toBe(4);
      }
      expect(error).toBeLessThan(0.0001);
      expect(depth).toBeGreaterThan(-0.00001);
      expect(airborne.size).toBe(preset.id === "idle" ? 0 : 4);
    }
  },
  30000,
);

test("native Babylon playback lifts each entire sole without burying its planted neighbours", async () => {
  const model = await buildAtAt(2, {}, "eco");
  if (!model.rig) throw Error("Missing rig");
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const draws = model.meshes.map((source) => {
      const mesh = new Mesh(source.part, scene),
        geometry = new VertexData();
      geometry.positions = source.positions;
      geometry.indices = source.indices;
      geometry.normals = source.normals ?? null;
      geometry.applyToMesh(mesh, true);
      return { mesh, source };
    });
    const player = new RigPlayer(scene, model.rig, draws, () => undefined);
    try {
      const raised = new Set<string>();
      for (let sample = 0; sample <= 32; sample++) {
        player.set({ clip: "walk", phase: sample / 32, playing: false });
        let planted = 0;
        for (const { mesh, source } of draws) {
          const soles = source.surfaces?.filter((s) => s.part.endsWith(".sole"));
          if (!soles?.length) continue;
          mesh.skeleton?.prepare(true);
          const v = mesh.getPositionData(true);
          if (!v) throw Error("No native skin result");
          for (const { firstIndex, indexCount, part } of soles) {
            let y = Infinity;
            for (const k of source.indices.subarray(firstIndex, firstIndex + indexCount))
              y = Math.min(y, v[3 * k + 1] ?? Infinity);
            expect(y).toBeGreaterThan(-0.001);
            if (y < 0.001) planted++;
            if (y > 0.55) raised.add(part);
          }
        }
        expect(planted).toBeGreaterThanOrEqual(3);
      }
      expect(raised.size).toBe(4);
    } finally {
      player.dispose();
    }
  } finally {
    engine.dispose();
  }
}, 30000);
