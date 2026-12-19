import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import city from "@scenurgy/wardrobe-deprecated-pack/wearables";
import patrol from "@scenurgy/star-wars-pack/wearables";
import { expect, it } from "vitest";
import { RigPlayer } from "../../../apps/client/gallery/rendering/rig";

const shin = "wardrobe.trousers/fabric.leftShin";
const shoe = "star-wars.patrol.boots/leftFoot.shoe";
const cuff = "star-wars.patrol.boots/leftFoot.cuff";
const tread = "star-wars.patrol.boots/leftFoot.tread";
// The ray starts one metre along the outward normal. Measure only the
// near half of the ankle; never pair a missing wall with the distant leg.
const distance = 1;
type Surface = { part: string; indices: Uint16Array | Uint32Array; positions: Float32Array };

/** @param surfaces - Actual skinned draws split at pick-owner boundaries.
 * @param origin - Outside the model, looking toward the actual cuff.
 * @param forward - Posed cuff normal toward the front of the foot.
 * @param atCuff - The lip must also be visible to a distant observer.
 * @returns Signed depth of the trouser fabric in front of the boot (metres).
 * Inside the shaft is intentional; only visible emergence through the outside matters.
 * Check other parts too: a probe into the far leg or behind another panel is not evidence. */
function exposure(
  surfaces: readonly Surface[],
  origin: Vector3,
  forward: Vector3,
  atCuff: boolean,
) {
  const ray = new Ray(origin, forward.negate());
  let cloth = Infinity,
    boot = Infinity,
    other = Infinity,
    foreground = Infinity;
  let occluder = "",
    wall = "";
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    normal = new Vector3();
  for (const { part, indices, positions } of surfaces) {
    let nearest = Infinity;
    for (let i = 0; i < indices.length; i += 3) {
      Vector3.FromArrayToRef(positions, 3 * (indices[i] ?? NaN), a);
      Vector3.FromArrayToRef(positions, 3 * (indices[i + 1] ?? NaN), b);
      Vector3.FromArrayToRef(positions, 3 * (indices[i + 2] ?? NaN), c);
      const hit = ray.intersectsTriangle(a, b, c);
      if (!hit || hit.distance <= 0 || hit.distance > distance || hit.distance >= nearest) continue;
      // Use the actual deformed CCW triangle, never bind-pose normals.
      Vector3.CrossToRef(b.subtractInPlace(a), c.subtractInPlace(a), normal);
      if (Vector3.Dot(normal, forward) <= 0) continue;
      // The raised toe can cover the lower shaft from outside. Still test
      // the local wall within 90 mm of the cuff axis, behind the toe box.
      if (hit.distance < distance - 0.09) {
        if (hit.distance < foreground) {
          foreground = hit.distance;
          occluder = part;
        }
      } else nearest = hit.distance;
    }
    if (part === shin) cloth = Math.min(nearest, cloth);
    else if (part === shoe || part === cuff) {
      if (nearest < boot) {
        boot = nearest;
        wall = part;
      }
    } else other = Math.min(nearest, other);
  }
  if (occluder && (atCuff || (occluder !== tread && occluder !== shoe)))
    throw Error("Unexpected foreground: " + occluder);
  if (atCuff && wall !== cuff) throw Error("No front cuff wall");
  if (!Number.isFinite(cloth + boot) || other <= Math.min(cloth, boot))
    throw Error("Missing or occluded ankle witness");
  return boot - cloth;
}

/** @param rest - Unchanged rest readback, used only to find the same cuff landmarks.
 * @param frame - Posed garment surfaces.
 * @returns Exposures along the front of the shaft and at the lip. Reconstruct the
 * plane from skin samples: probing a tilted collar in world or foot space could
 * mistake fabric legitimately visible through its open end for penetration. */
function strip(rest: readonly Surface[], frame: readonly Surface[]) {
  const before = rest.find((s) => s.part === cuff),
    band = frame.find((s) => s.part === cuff);
  if (!band || !before) throw Error("Missing boot cuff");
  const indices = [...new Set(before.indices)];
  /** @param axis - Rest X or Z. @param sign - Positive or negative end.
   * @returns Mean position on the deformed rim at this rest extremum.
   * Group vertices within one micrometre to tolerate float quantization. */
  const edge = (axis: 0 | 2, sign: 1 | -1) => {
    const coordinate = (i: number) => sign * (before.positions[3 * i + axis] ?? NaN);
    const end = Math.max(...indices.map(coordinate));
    const rim = indices.filter((i) => end - coordinate(i) < 1e-6);
    if (!rim.length) throw Error("Missing rim");
    return rim
      .reduce((sum, i) => sum.addInPlace(Vector3.FromArray(band.positions, 3 * i)), new Vector3())
      .scaleInPlace(1 / rim.length);
  };
  const front = edge(2, 1),
    back = edge(2, -1);
  const forward = front.subtract(back).normalize(),
    right = edge(0, 1).subtract(edge(0, -1)).normalize();
  const up = Vector3.Cross(forward, right).normalize();
  const eye = front.add(back).scale(0.5).add(forward.scale(distance)).add(right.scale(0.001));
  // A 1 mm lateral offset avoids shared axial triangle edges. Follow
  // the actual rim down to the lower shaft; all distances are in metres.
  return [0.035, 0.025, 0.01, 0].map((drop) =>
    exposure(frame, eye.subtract(up.scale(drop)), forward, drop === 0),
  );
}

it("keeps mixed-pack trouser fabric inside the visible patrol shaft during left ankle flexion", async () => {
  const body = await buildEquipmentBody("human", {
    lod: "near",
    fat: 0.8,
    muscle: 0.72,
    height: 1.52,
  });
  const model = composeOutfit(
    body,
    [...city, ...patrol],
    ["wardrobe.jacket", "wardrobe.trousers", "star-wars.patrol.boots", "star-wars.patrol.belt"].map(
      (provider) => ({ provider }),
    ),
  );
  expect(model.facts?.Equipped).toBe(4);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  try {
    const draws = model.meshes.map((source) => {
      const mesh = new Mesh(source.part, scene);
      const data = new VertexData();
      const bind = source.positions.slice();
      data.positions = source.positions.slice();
      data.indices = source.indices;
      data.normals = source.normals ?? null;
      data.applyToMesh(mesh, true);
      return { mesh, source, bind };
    });
    const player = new RigPlayer(scene, body.model.rig, draws, () => {});
    try {
      /** @param phase - Normalized walk key; omit for the bind pose.
       * @returns Immutable readback of the native skin, never a second hand-written skinning pass. */
      function pose(phase?: number) {
        player.set(phase === undefined ? { clip: null } : { clip: "walk", phase });
        scene.skeletons[0]?.prepare(true);
        return draws.flatMap(({ mesh, source }) => {
          const posed = mesh.getPositionData(true, false);
          if (!posed) throw Error("Missing posed positions");
          const positions = Float32Array.from(posed);
          const spans = source.surfaces ?? [
            { part: source.part, firstIndex: 0, indexCount: source.indices.length },
          ];
          return spans.map(({ part, firstIndex, indexCount }) => ({
            part,
            positions,
            indices: source.indices.subarray(firstIndex, firstIndex + indexCount),
          }));
        });
      }
      // Maximum and minimum sagittal angles of the leftFoot track at the 33 walk keys.
      const rest = pose(),
        extended = pose(1),
        flexed = pose(23 / 32);
      const inside = strip(rest, rest),
        extension = strip(rest, extended),
        flexion = strip(rest, flexed);
      // A deliberate 30 mm shell placement error must fail the same observer.
      const shifted = rest.map((s) =>
        s.part === shin
          ? { ...s, positions: s.positions.map((v, i) => (i % 3 === 2 ? v + 0.03 : v)) }
          : s,
      );
      const negative = strip(rest, shifted);
      expect(Math.max(...inside)).toBeLessThan(-0.005);
      expect(Math.max(...negative)).toBeGreaterThan(0.005);
      for (const { source, bind } of draws)
        expect(source.positions.every((v, i) => v === bind[i])).toBe(true);
      for (const id of [shin, cuff]) {
        const initial = rest.find((s) => s.part === id);
        if (!initial) throw Error("Missing moving garment");
        for (const frame of [flexed, extended]) {
          const current = frame.find((s) => s.part === id);
          if (!current) throw Error("Lost posed garment");
          expect(
            initial.indices.some(
              (i) =>
                Vector3.Distance(
                  Vector3.FromArray(initial.positions, i * 3),
                  Vector3.FromArray(current.positions, i * 3),
                ) > 0.03,
            ),
          ).toBe(true);
        }
      }
      // A quarter-millimetre near-contact tolerance is well below the garment's millimetre-scale ease.
      for (const [label, samples] of [
        ["rest", inside],
        ["walk 1", extension],
        ["walk 23/32", flexion],
      ] as const)
        expect(
          Math.max(...samples),
          label + " shaft-to-cuff projection (m): " + samples.join(", "),
        ).toBeLessThanOrEqual(0.00025);
    } finally {
      player.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
