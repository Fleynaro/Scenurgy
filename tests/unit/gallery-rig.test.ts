import { rigBuffers } from "@scenurgy/asset-sdk";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { subtree, influenced } from "../../apps/client/gallery/rendering/isolation";
import { project, unproject } from "../../apps/client/gallery/motion/handles";
import { createProps } from "../../apps/client/gallery/rendering/props";
import {
  motionBounds,
  ensembleAngle,
  trackingPoint,
} from "../../apps/client/gallery/rendering/motion-bounds";
import type { AssetRig, GalleryMesh, MotionFrame } from "@scenurgy/asset-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RigPlayer } from "../../apps/client/gallery/rendering/rig";
import type { PreviewPose } from "../../apps/client/gallery/rendering/rig";

/** A translated hinge, deliberately unrelated to human anatomy or the clip catalog. */
const rig: AssetRig = {
  joints: [
    { id: "base", parent: -1, at: [2, 2, 0] },
    { id: "hinge", parent: 0, at: [2, 3, 0] },
  ],
  clips: [
    {
      id: "fold",
      label: "Fold",
      duration: 2,
      tracks: [
        {
          joint: 1,
          rotations: Float32Array.of(0, 0, 0, 1, 0, 0, Math.SQRT1_2, Math.SQRT1_2, 0, 0, 0, 1),
        },
      ],
    },
    {
      id: "lift",
      label: "Lift",
      duration: 1,
      tracks: [
        {
          joint: 0,
          rotations: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1),
          translations: Float32Array.of(0, 0, 0, 0, 0, 1, 0, 0, 0),
        },
      ],
    },
  ],
  channels: ["bend", "brace"],
  expressions: [{ label: "Warp", values: { bend: 0.8 } }],
  focus: { at: [2, 3, 0], radius: 1 },
};
const engines: NullEngine[] = [];
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
});

/** @param previous - Optional snapshot to resume on a fresh scene and reordered draws.
 * @param data - Independent capability set.
 * @returns A fully weighted plate and a second material split with blended weights. */
function preview(previous?: PreviewPose, data: AssetRig = rig) {
  const engine = new NullEngine();
  engines.push(engine);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const draw = (fraction: number) => {
    const mesh = new Mesh("plate", scene);
    const source: GalleryMesh = {
      part: mesh.name,
      material: "paint",
      color: [1, 1, 1],
      positions: Float32Array.of(3, 3, 0, 2, 4, 0, 2, 3, 0),
      normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1),
      indices: Uint16Array.of(0, 1, 2),
      skin: {
        indices: Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0),
        weights: Float32Array.from(
          { length: 12 },
          (_, i) => [fraction, 1 - fraction, 0, 0][i % 4] ?? 0,
        ),
        morphs: [
          { channel: "bend", vertices: Uint32Array.of(0), deltas: Float32Array.of(1, 0, 1) },
          {
            channel: "bend",
            modulator: "brace",
            vertices: Uint32Array.of(0),
            deltas: Float32Array.of(-1, 0, 0),
          },
        ],
      },
    };
    const geometry = new VertexData();
    geometry.positions = source.positions;
    geometry.indices = source.indices;
    geometry.normals = source.normals ?? null;
    geometry.applyToMesh(mesh, true);
    return { source, mesh };
  };
  const plate = draw(1),
    seam = draw(0.5);
  const wake = vi.fn();
  const player = new RigPlayer(
    scene,
    data,
    previous ? [seam, plate] : [plate, seam],
    wake,
    previous,
  );
  return { scene, player, plate, seam, wake };
}

/** @param mesh - Native mesh.
 * @returns Actual deformed vertex zero after Babylon applies the inverse bind and skin weights. */
function point(mesh: Mesh) {
  mesh.skeleton?.prepare(true);
  return Array.from(mesh.getPositionData(true) ?? []).slice(0, 3);
}

describe("isolated gallery rig", () => {
  it("uses native shared skinning, exact local pivots, shortest-arc interpolation and weighted blends", () => {
    const { player, plate, seam, scene } = preview();
    expect(scene.skeletons).toHaveLength(1);
    expect(plate.mesh.skeleton).toBe(seam.mesh.skeleton);
    expect(point(plate.mesh)).toEqual([3, 3, 0]);
    player.set({ clip: "fold", playing: true });
    expect(scene.animationGroups).toHaveLength(1);
    for (let i = 0; i <= 100; i++) {
      const phase = i / 100;
      player.set({ phase });
      const theta = Math.PI * Math.min(phase, 1 - phase);
      expect(point(plate.mesh)).toEqual([
        expect.closeTo(2 + Math.cos(theta), 5),
        expect.closeTo(3 + Math.sin(theta), 5),
        0,
      ]);
    }
    player.set({ phase: 0.5 });
    expect(point(seam.mesh)).toEqual([expect.closeTo(2.5), expect.closeTo(3.5), 0]);
    player.set({ clip: "lift", phase: 0.25 });
    expect(point(plate.mesh)).toEqual([3, 3, 0.5]);
    player.set({ clip: null });
    expect(point(plate.mesh)).toEqual([3, 3, 0]);
    expect(player.playing).toBe(false);
    expect(scene.animationGroups).toHaveLength(0);
  });

  it("adds sparse offsets and pair correctives from rest before skinning, including across splits", () => {
    const { player, plate, seam } = preview();
    player.set({ weights: { bend: 0.5 } });
    expect(point(plate.mesh)).toEqual([3.5, 3, 0.5]);
    expect(point(seam.mesh)).toEqual([3.5, 3, 0.5]);
    expect(plate.mesh.getNormalsData()?.[0]).toBeLessThan(0);
    player.set({ weights: { bend: 0.5, brace: 0.5 } });
    expect(point(plate.mesh)).toEqual([3.25, 3, 0.5]);
    player.set({ clip: "fold", phase: 0.5 });
    expect(point(plate.mesh)).toEqual([expect.closeTo(2), expect.closeTo(4.25), 0.5]);
    player.set({ weights: {} });
    expect(point(plate.mesh)).toEqual([expect.closeTo(2), expect.closeTo(4), 0]);
    expect(plate.mesh.getNormalsData()).toEqual(plate.source.normals);
    expect(plate.source.positions.slice(0, 3)).toEqual(Float32Array.of(3, 3, 0));
  });

  it("seeks, wraps, pauses and rebinds controls by identity on replacement without leaking tracks", () => {
    const { player, scene, wake } = preview();
    const frames = vi.fn();
    const close = player.watch(frames);
    player.set({ clip: "fold", playing: true, speed: 2, weights: { bend: 1 } });
    player.advance(1.5);
    expect(frames).toHaveBeenLastCalledWith(0.5);
    player.set({ playing: false });
    close();
    frames.mockClear();
    player.advance(0.1);
    expect(frames).not.toHaveBeenCalled();
    expect(player.pose.phase).toBe(0.5);
    expect(wake).toHaveBeenCalledTimes(2);
    const saved = player.pose;
    player.dispose();
    expect(scene.animationGroups).toHaveLength(0);
    expect(scene.skeletons).toHaveLength(0);
    expect(scene.animatables).toHaveLength(0);
    const another = preview(saved, { ...rig, clips: [...rig.clips].reverse() });
    expect(another.player.pose).toEqual(saved);
    expect(point(another.plate.mesh)).toEqual([expect.closeTo(2), expect.closeTo(5), 1]);
    const stripped = preview(saved, { ...rig, clips: [], channels: [] });
    expect(stripped.player.pose).toMatchObject({
      clip: null,
      phase: 0,
      playing: false,
      weights: {},
    });
  });

  it("carries an offset portrait target through both a local turn and an animated ancestor before paint", () => {
    const { player } = preview(undefined, {
      ...rig,
      focus: { at: [3, 3, 0], joint: 1, radius: 0.2 },
    });
    const target = Vector3.Zero();
    player.set({ clip: "fold", phase: 0.5 });
    const up = Vector3.Zero(),
      forward = Vector3.Zero();
    player.focusToRef(target, up, forward);
    expect(up.asArray()).toEqual([expect.closeTo(-1), expect.closeTo(0), 0]);
    expect(forward.asArray()).toEqual([0, 0, 1]);
    expect(target.asArray()).toEqual([expect.closeTo(2), expect.closeTo(4), 0]);
    player.set({ clip: "lift", phase: 0.5 });
    player.focusToRef(target);
    expect(target.asArray()).toEqual([3, 3, 1]);
    const fixed = preview().player;
    fixed.set({ clip: "lift", phase: 0.5 });
    fixed.focusToRef(target);
    expect(target.asArray()).toEqual([2, 3, 0]);
  });

  it("projects an independent absolute palette over a clip and restores both layers after a seek", () => {
    const { player, plate, scene } = preview();
    player.set({ clip: "lift", phase: 0.75, playing: true, weights: { bend: 0.5 } });
    const previous = player.pose,
      before = point(plate.mesh);
    const first = {
      rotations: [
        [0, 0, 0, 1],
        [0, 0, Math.SQRT1_2, Math.SQRT1_2],
      ],
      translations: [
        [1, 0, -1],
        [0, 0.4, 0],
      ],
      face: { bend: 0.5, brace: 1 },
    } as const;
    player.solve(first);
    expect(player.playing).toBe(false);
    expect(scene.animationGroups).toHaveLength(0);
    const posed = point(plate.mesh);
    expect(posed).toEqual([expect.closeTo(3), expect.closeTo(4.4), expect.closeTo(-0.5)]);
    player.solve({
      ...first,
      face: {},
      translations: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    });
    expect(point(plate.mesh)).toEqual([expect.closeTo(2), expect.closeTo(4), 0]);
    player.solve(first);
    expect(point(plate.mesh)).toEqual(posed);
    expect(() => {
      player.solve({ ...first, rotations: [] });
    }).toThrow(RangeError);
    expect(() => {
      player.solve({
        ...first,
        rotations: [
          [0, 0, 0, 1],
          [1, 1, 1, 0],
        ],
      });
    }).toThrow(RangeError);
    expect(() => {
      player.solve({ ...first, face: { bad: 1 } });
    }).toThrow(RangeError);
    expect(point(plate.mesh)).toEqual(posed);
    player.set({});
    expect(player.pose).toEqual(previous);
    expect(player.playing).toBe(true);
    expect(point(plate.mesh)).toEqual(before);
    expect(scene.animationGroups).toHaveLength(1);
  });

  it("refuses invalid playback requests before changing pose", () => {
    const { player, wake } = preview();
    const original = player.pose;
    for (const next of [
      { clip: "absent" },
      { phase: -1 },
      { speed: Infinity },
      { weights: { bend: 1.1 } },
      { weights: { unknown: 0.5 } },
    ])
      expect(() => {
        player.set(next);
      }).toThrow(RangeError);
    expect(player.pose).toEqual(original);
    expect(wake).not.toHaveBeenCalled();
  });
});

describe("procedural scene projections", () => {
  it("keeps a dragged target on its original camera-depth plane over varied projections", () => {
    for (let i = 0; i < 128; i++) {
      const theta = (i * Math.PI) / 64;
      const view = Matrix.LookAtRH(
        new Vector3(2 * Math.cos(theta), 2, 2 * Math.sin(theta)),
        Vector3.Zero(),
        Vector3.Up(),
      );
      const projection =
        i % 2
          ? Matrix.PerspectiveFovRH(1, 1.3, 0.1, 50)
          : Matrix.OrthoOffCenterRH(-1, 1, -1, 1, 0.1, 50);
      const matrix = view.multiply(projection),
        inverse = Matrix.Invert(matrix);
      const world = [Math.cos(3 * theta) * 0.4, 0.4, Math.sin(7 * theta) * 0.4] as const;
      const w = 340 + 3 * i,
        h = 433 + i;
      const { x, y, z } = project(world, matrix, w, h);
      const anchor = unproject(x, y, z, w, h, inverse);
      for (const k of [0, 1, 2] as const) expect(anchor[k]).toBeCloseTo(world[k], 4);
      const moved = project(unproject(x + 12, y - 5, z, w, h, inverse), matrix, w, h);
      expect(moved.x).toBeCloseTo(x + 12, 2);
      expect(moved.y).toBeCloseTo(y - 5, 2);
      expect(moved.z).toBeCloseTo(z, 5);
    }
  });
  it("isolates a branch by influence even across a weighted seam and ignores padding", () => {
    const { plate } = preview();
    const all = subtree(rig, 0),
      tip = subtree(rig, 1);
    expect([...all]).toEqual([0, 1]);
    expect([...tip]).toEqual([1]);
    const source = {
      ...plate.source,
      indices: Uint16Array.of(0, 1, 2, 1, 2, 3),
      skin: {
        indices: Float32Array.from({ length: 16 }, (_, i) => (i === 0 ? 0 : 1)),
        weights: Float32Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 1 : 0)),
        morphs: [],
      },
    };
    // The first vertex is only affected by root despite the non-zero padding IDs.
    expect(influenced(source, new Set([0]))).toEqual([0, 1, 2]);
    expect(influenced(source, tip)).toEqual([...source.indices]);
    expect(influenced(source, new Set([2]))).toEqual([]);
    expect(() => subtree(rig, 2)).toThrow(RangeError);
  });
  it("keeps partner geometry, motion and shadow leases independent", () => {
    const { player, scene, plate } = preview();
    const addShadowCaster = vi.fn(),
      removeShadowCaster = vi.fn();
    const original = scene.meshes.length;
    const props = createProps(
      scene,
      { addShadowCaster, removeShadowCaster },
      player.rig,
      [{ ...plate, source: { ...plate.source, participantTint: true } }],
      (["sphere", "cylinder", "cup", "ring", "box", "actor"] as const).map((shape) => ({
        id: shape,
        shape,
        ...(shape === "actor" && {
          actor: {
            version: 1 as const,
            duration: 2,
            seed: 0,
            tracks: [],
            props: ["hot", "cold"].map((id) => ({
              id,
              shape: "sphere" as const,
              color: "#ca804f",
              size: [0.1, 0.1, 0.1] as const,
              target: { space: "world" as const, at: [0, 0, 0] as const },
              emission: 1,
              opacity: 1,
            })),
          },
        }),
        size: [0.3, 0.4, 0.5],
        color: "#ca804f",
        target: { space: "world", at: [0, 0, 0] },
      })),
    );
    expect(scene.skeletons).toHaveLength(2);
    const partner = scene.getMeshByName("actor/plate");
    if (!(partner instanceof Mesh)) throw Error("Missing independent partner");
    expect(partner.geometry).not.toBe(plate.mesh.geometry);
    expect(partner.material).not.toBe(plate.mesh.material);
    props.update([
      {
        id: "actor",
        at: [0, 0, 1],
        rotation: [0, 0, 0, 1],
        actorPose: {
          positions: [],
          rotations: [
            [0, 0, 0, 1],
            [0, 0, 0, 1],
          ],
          translations: [
            [1, 0, 0],
            [0, 0, 0],
          ],
          face: { bend: 1 },
          props: [
            { id: "hot", at: [0.5, 1, 1], rotation: [0, 0, 0, 1], opacity: 0.4, emission: 2 },
            { id: "cold", at: [0, 0, 0], rotation: [0, 0, 0, 1], opacity: 0 },
          ],
        },
      },
    ]);
    const light = scene.getMeshByName("hot");
    expect(light?.computeWorldMatrix(true).getTranslation().asArray()).toEqual([0.5, 1, 2]);
    expect(light?.material?.alpha).toBe(0.4);
    expect(scene.getMeshByName("cold")?.isEnabled()).toBe(false);
    expect(light?.material).not.toBe(scene.getMeshByName("cold")?.material);
    expect(addShadowCaster.mock.calls.some(([mesh]) => mesh === light)).toBe(false);
    expect(point(partner)).toEqual([5, 3, 1]);
    expect(point(plate.mesh)).toEqual([3, 3, 0]);
    props.update([{ id: "box", at: [0, 0, 3], rotation: [0, 0, 1, 0] }]);
    expect(partner.isEnabled()).toBe(false);
    expect(scene.getMeshByName("box")?.computeWorldMatrix(true).getTranslation().asArray()).toEqual(
      [0, 0, 3],
    );
    props.dispose();
    expect(scene.skeletons).toHaveLength(1);
    expect(removeShadowCaster.mock.calls.length).toBe(addShadowCaster.mock.calls.length);
    expect(scene.meshes).toHaveLength(original);
  });

  it("stretches the native cylinder between moving endpoints including antipodal and collapsed spans", () => {
    const { scene, player } = preview();
    const props = createProps(
      scene,
      { addShadowCaster: vi.fn(), removeShadowCaster: vi.fn() },
      player.rig,
      [],
      [
        {
          id: "cord",
          shape: "cylinder",
          size: [0.03, 0.5, 0.03],
          color: "#ffcc66",
          target: { space: "world", at: [0, 0, 0] },
          end: { space: "world", at: [0, 1, 0] },
        },
      ],
    );
    const cord = scene.getMeshByName("cord");
    if (!cord) throw Error("missing cord");
    for (const target of [
      [1, 2, 3],
      [1, -2, 3],
      [4, 6, 7],
      [1, 2, 3],
      [1, 7, 3],
    ] as const) {
      props.update([{ id: "cord", at: [1, 2, 3], rotation: [0, 0, 0, 1], end: target }]);
      expect(cord.isEnabled()).toBe(target[1] !== 2);
      if (!cord.isEnabled()) continue;
      const matrix = cord.computeWorldMatrix(true);
      for (const sign of [-1, 1]) {
        const endpoint = Vector3.TransformCoordinates(new Vector3(0, sign * 0.25, 0), matrix);
        const expected = sign === 1 ? new Vector3(...target) : new Vector3(1, 2, 3);
        expect(Vector3.Distance(endpoint, expected)).toBeLessThan(1e-5);
      }
    }
    props.dispose();
  });
  it("tracks horizontal displacement without following a vertical jump or framing distant scenery", () => {
    const frame = (x: number, y: number): MotionFrame => ({
      time: 0,
      rotations: [],
      translations: [],
      positions: [
        [x, 1 + y, 0],
        [x, 2 + y, 0],
      ],
      face: {},
      targets: [],
      support: [],
      center: [0, 0, 0],
      diagnostics: [],
      events: [],
      props: [],
    });
    const a = motionBounds([frame(0, 0), frame(9, 0.5)], [], 2);
    const b = motionBounds([frame(0, 0), frame(0, 0.5)], [], 2);
    expect(a).toEqual(b);
    expect(a.size[1]).toBeGreaterThan(1.5);
    const actor = {
      id: "p",
      shape: "actor",
      size: [1, 1, 1],
      color: "#fff",
      target: { space: "world", at: [0, 0, 0] },
    } as const;
    const survey = [
      { ...frame(0, 0), props: [{ id: "p", at: [1, 0, 1], rotation: [0, 0, 0, 1] }] },
    ] as const;
    expect(ensembleAngle(survey, [actor], 0.5)).toBeCloseTo((3 * Math.PI) / 4);
    expect(ensembleAngle(survey, [{ ...actor, shape: "box" }], 0.5)).toBe(0.5);
    const partner = motionBounds(
      [{ ...frame(0, 0), props: [{ id: "p", at: [3, 0, 0], rotation: [0, 0, 0, 1] }] }],
      [
        {
          id: "p",
          shape: "actor",
          size: [1, 1, 1],
          color: "#ffffff",
          target: { space: "world", at: [3, 0, 0] },
        },
      ],
      2,
    );
    expect(partner.size[0]).toBeGreaterThan(3);
    // Opposing actors cross, leaving both original floor marks behind.
    const crossing: MotionFrame = {
      ...frame(3, 0),
      props: [
        {
          id: "p",
          at: [1, 0, 0],
          rotation: [0, 1, 0, 0],
          actorPose: {
            ...frame(4, 0),
            positions: [
              [4, 1, 0],
              [5, 2, 0],
            ],
          },
        },
      ],
    };
    expect(trackingPoint(crossing)).toEqual([0, 1, 0]);
    expect(motionBounds([crossing], [actor], 2).size[0]).toBeGreaterThan(7);
    // Both dark effects are nearby in performer space but far from the
    // ensemble centroid. The guest has reversed X and a larger local proxy.
    const light = {
      ...actor,
      id: "spark",
      shape: "sphere" as const,
      opacity: 0,
      emission: 3,
      size: [0.1, 0.1, 0.1] as const,
    };
    const dark = {
      id: light.id,
      at: [5, 1, 0] as const,
      rotation: [0, 0, 0, 1] as const,
      opacity: 0,
    };
    const staged = {
      ...actor,
      actor: {
        version: 1 as const,
        seed: 5,
        duration: 2,
        tracks: [],
        props: [{ ...light, size: [0.44, 0.44, 0.44] as const }],
      },
    };
    const group: MotionFrame = {
      ...frame(3, 0),
      props: [
        dark,
        {
          id: "p",
          at: [1, 0, 0],
          rotation: [0, 1, 0, 0],
          actorPose: { ...frame(4, 0), props: [{ ...dark, at: [6, 1, 0] }] },
        },
      ],
    };
    const fit = motionBounds([group], [light, staged], 2);
    expect(fit.size[0]).toBeCloseTo(10 + 0.05 + 0.22 + 0.28, 6);
    expect(fit.center[0]).toBeCloseTo((0.05 - 0.22) / 2, 6);
    const far = {
      ...group,
      props: [...group.props, { ...dark, id: "distant", at: [70, 1, 0] as const }],
    };
    expect(motionBounds([far], [light, staged, { ...light, id: "distant" }], 2)).toEqual(fit);
  });
});

it("layers bounded head input in local axes without key drift or implicit camera permissions", () => {
  const attention = { joint: "hinge", yaw: Math.PI / 2, pitch: Math.PI / 2 };
  const data = { ...rig, attention };
  const look = { joint: "hinge", yaw: 1, pitch: 0 };
  const { player, plate } = preview(undefined, data);
  rigBuffers(data, [plate.source], 1 << 20);
  for (const bad of [
    { joint: "base" },
    { joint: "missing" },
    { yaw: -1 },
    { pitch: Math.PI },
    { yaw: NaN },
  ])
    expect(() =>
      rigBuffers({ ...data, attention: { ...attention, ...bad } }, [plate.source], 1 << 20),
    ).toThrow();
  player.set({ look, clip: "fold", phase: 0.5 });
  // Heading turns +X into -Z before the clip's local quarter-turn about Z.
  expect(point(plate.mesh)).toEqual([expect.closeTo(2), expect.closeTo(3), expect.closeTo(-1)]);
  player.set({ clip: "lift", phase: 0.5 });
  for (let i = 0; i < 40; i++) player.set({ phase: 0.5 });
  expect(point(plate.mesh)).toEqual([expect.closeTo(2), expect.closeTo(3), expect.closeTo(0)]);
  const saved = player.pose;
  const resumed = preview(saved, data);
  expect(point(resumed.plate.mesh)).toEqual(point(plate.mesh));
  expect(preview(saved).player.pose.look).toBeUndefined();
  for (const bad of [{ joint: "base" }, { yaw: -1.1 }, { pitch: Infinity }])
    expect(() => {
      player.set({ look: { ...look, ...bad }, phase: 0 });
    }).toThrow();
  expect(player.pose).toEqual(saved);
  player.set({ look: null });
  expect(point(plate.mesh)).toEqual([3, 3, 1]);
  player.set({ clip: null, look: { joint: "hinge", yaw: 0, pitch: 1 } });
  const forward = Vector3.Zero();
  player.focusToRef(Vector3.Zero(), undefined, forward);
  // The unbound focus remains stationary: neither channel infers the other.
  expect(forward.asArray()).toEqual([0, 0, 1]);
  player.set({ look: null, clip: "fold", phase: 0.5 });
  expect(point(plate.mesh)).toEqual([expect.closeTo(2), expect.closeTo(4), expect.closeTo(0)]);
});
