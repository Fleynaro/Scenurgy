import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import gallery from "@scenurgy/animals-pack/gallery";
import { expect, it } from "vitest";
import { RigPlayer, type PreviewPose } from "../../../apps/client/gallery/rendering/rig";

/**
 * The unit of evidence is an indexed, material-split surface after *native*
 * skinning, not an animation declaration, a changed joint, or a vertex which
 * never appears in any triangle. The same observer also checks fitted gear.
 */
type Snapshot = Map<string, Float32Array>;

/** @param a - Sample in asset metres. @param b - Same LOD and occurrence.
 * @param part - Optional semantic part key for testing one attachment.
 * @returns Greatest absolute axis displacement among rendered vertices. */
function change(a: Snapshot, b: Snapshot, part?: string) {
  let distance = 0;
  for (const [key, p] of a) {
    if (part && key !== part) continue;
    const q = b.get(key);
    if (!q || p.length !== q.length) throw Error("Topology changed: " + key);
    for (let i = 0; i < p.length; i++)
      distance = Math.max(distance, Math.abs((p[i] ?? NaN) - (q[i] ?? NaN)));
  }
  if (!Number.isFinite(distance)) throw Error("Nonfinite retained animal surface");
  return distance;
}

for (const card of gallery)
  it(
    card.id + " animates the installed native skin and restores its pose at every LOD",
    async () => {
      // Bind gear to independently known anatomical owners. Merely moving
      // somewhere when the whole actor walks does not prove a correct fit.
      const gear: ReadonlyArray<readonly [string, string]> =
        card.id === "dog"
          ? [
              ["collar", "neck"],
              ["coat", "root"],
            ]
          : card.id === "horse"
            ? [
                ["noseband", "head"],
                ["saddle", "root"],
                ["cloth", "root"],
                ["leftFlap", "root"],
                ["rightFlap", "root"],
              ]
            : [];
      const fitted =
        card.id === "dog"
          ? { collar: true, coat: true }
          : card.id === "horse"
            ? { bridle: true, saddle: true, blanket: true }
            : {};
      let previous: PreviewPose | undefined;
      for (const lod of ["near", "mid", "far"]) {
        const model = await card.build({ ...card.presets[0]?.values, ...fitted, lod });
        const { rig } = model;
        if (!rig || !rig.stature || !rig.clips[0]) throw Error("No active animal rig");
        const eps = rig.stature * 1e-6;
        const engine = new NullEngine(),
          scene = new Scene(engine);
        scene.useRightHandedSystem = true;
        try {
          const draws = model.meshes.map((source) => {
            const mesh = new Mesh(source.part, scene);
            const data = new VertexData();
            data.positions = source.positions.slice();
            data.indices = source.indices;
            data.normals = source.normals ?? null;
            data.applyToMesh(mesh, true);
            return { source, mesh, bind: source.positions.slice() };
          });
          const player = new RigPlayer(scene, rig, draws, () => {}, previous);
          try {
            /** @returns A copy of positions referenced in deployed semantic ranges. */
            function read(): Snapshot {
              scene.skeletons[0]?.prepare(true);
              const out: Snapshot = new Map();
              for (const { mesh, source } of draws) {
                const p = mesh.getPositionData(true, false);
                if (!p) throw Error("Missing posed stream");
                const spans = source.surfaces ?? [
                  { part: source.part, firstIndex: 0, indexCount: source.indices.length },
                ];
                for (const { part, firstIndex, indexCount } of spans) {
                  const old = out.get(part);
                  const start = old?.length ?? 0;
                  const referenced = new Float32Array(start + 3 * indexCount);
                  if (old) referenced.set(old);
                  for (let i = 0; i < indexCount; i++) {
                    const v = 3 * (source.indices[firstIndex + i] ?? NaN);
                    for (let j = 0; j < 3; j++) referenced[start + 3 * i + j] = p[v + j] ?? NaN;
                  }
                  out.set(part, referenced);
                }
              }
              return out;
            }
            if (previous) expect(player.pose).toEqual(previous);
            const initial = read();
            player.set({ clip: null, weights: {}, look: null });
            const neutral = read();
            if (previous) expect(change(initial, neutral)).toBeGreaterThan(eps);
            for (const clip of rig.clips) {
              player.set({ clip: clip.id, phase: 0.125, playing: true });
              const early = read();
              const look = { joint: "head", yaw: 0.55, pitch: -0.75 };
              player.set({ look });
              const steered = read();
              expect(change(early, steered, "leftEye")).toBeGreaterThan(eps);
              expect(change(early, steered, "mandible")).toBeGreaterThan(eps);
              if (card.id === "horse") {
                expect(change(early, steered, "saddle")).toBeLessThan(eps);
                expect(change(early, steered, "noseband")).toBeGreaterThan(eps);
              }
              player.set({ look: null });
              expect(change(early, read())).toBeLessThan(eps);
              // A non-quarter offset distinguishes symmetric scan and repeated gait keys.
              player.advance(0.189 * clip.duration);
              const late = read();
              expect(change(early, late), clip.id).toBeGreaterThan(eps);
              if (clip.id === "walk") {
                for (const [part, joint] of gear) {
                  expect(change(early, late, part), part).toBeGreaterThan(eps);
                  const bind = neutral.get(part),
                    posed = late.get(part);
                  const skeleton = scene.skeletons[0],
                    draw = draws[0];
                  const index = rig.joints.findIndex((j) => j.id === joint);
                  if (!bind || !posed || !skeleton || !draw || index < 0)
                    throw Error("Missing attachment: " + part);
                  const owner = Matrix.FromArray(
                    skeleton.getTransformMatrices(draw.mesh),
                    index * 16,
                  );
                  const expected = new Vector3();
                  let worst = 0;
                  for (let i = 0; i < bind.length; i += 3) {
                    Vector3.TransformCoordinatesFromFloatsToRef(
                      bind[i] ?? NaN,
                      bind[i + 1] ?? NaN,
                      bind[i + 2] ?? NaN,
                      owner,
                      expected,
                    );
                    worst = Math.max(
                      worst,
                      Vector3.Distance(expected, Vector3.FromArray(posed, i)),
                    );
                  }
                  expect(worst, part + " lost " + joint).toBeLessThan(eps);
                }
              }
              player.set({ phase: 0.125, playing: false });
              expect(change(early, read())).toBeLessThan(eps);
            }
            player.set({ clip: null, weights: { tongueOut: 1 } });
            expect(change(neutral, read())).toBeLessThan(eps);
            player.set({ weights: { jawOpen: 1 } });
            const open = read();
            expect(change(neutral, open, "mandible")).toBeGreaterThan(eps);
            player.set({ weights: { jawOpen: 1, tongueOut: 1 } });
            const extended = read();
            const tongues = Array.from(open.keys()).filter((key) => key.startsWith("tongue"));
            expect(tongues.length).toBeGreaterThan(0);
            for (const tongue of tongues)
              expect(change(open, extended, tongue), tongue).toBeGreaterThan(eps);
            for (const side of ["Left", "Right"]) {
              player.set({ weights: { ["eyeBlink" + side]: 1 } });
              const wink = read();
              // The ocular cap flattens behind the fixed lid, not vice versa.
              const [moving, resting] =
                side === "Left" ? ["leftEye", "rightEye"] : ["rightEye", "leftEye"];
              expect(change(neutral, wink, moving)).toBeGreaterThan(eps);
              expect(change(neutral, wink, resting)).toBeLessThan(eps);
            }
            player.set({ weights: {} });
            expect(change(neutral, read())).toBeLessThan(eps);
            for (const { bind, source } of draws)
              expect(bind.every((v, i) => source.positions[i] === v)).toBe(true);
            player.set({
              clip: rig.clips[0].id,
              phase: 0.333,
              look: { joint: "head", yaw: -0.6, pitch: 0.1 },
              playing: false,
              weights: { jawOpen: 0.77, tongueOut: 0.52, eyeBlinkLeft: 0.9 },
            });
            previous = player.pose;
          } finally {
            player.dispose();
          }
        } finally {
          scene.dispose();
          engine.dispose();
        }
      }
    },
    30000,
  );
