import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { compileSeatedContact } from "@scenurgy/animations-pack/kinematics";
import { arc170Anchors } from "@scenurgy/star-wars-pack/spacecraft/arc-170";
import { expect, it } from "vitest";
import { RigPlayer } from "../../../apps/client/gallery/rendering/rig";
import { performer } from "../../../apps/client/games/performer";
import { mountPilot } from "../../../apps/client/games/space/pilot";
import { buildPilot, type PilotStation } from "../../../apps/client/games/space/pilot-asset";

it("samples the shared human once in the worker, matching native bone deformation", async () => {
  const native = await performer(true, 1);
  const posed = await buildPilot();
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const reference = new Mesh("native", scene);
    const vertex = new VertexData();
    vertex.positions = native.mesh.positions;
    vertex.indices = native.mesh.indices;
    vertex.applyToMesh(reference);
    const player = new RigPlayer(
      scene,
      native.rig,
      [{ mesh: reference, source: native.mesh }],
      () => {},
    );
    const contact = compileSeatedContact(native.rig, native.crown, {
      support: [0, 0, 0],
      floor: -0.3,
      ceiling: native.crown,
      toeStop: 0.64,
    });
    player.solve(contact.sample(0));
    reference.skeleton?.prepare(true);
    const skin = reference.getPositionData(true);
    if (!skin) throw Error("Missing native pilot pose");
    let error = 0;
    expect(posed.positions.length).toBe(skin.length);
    for (const [i, v] of skin.entries()) {
      const delta = v + (contact.origin[i % 3] ?? NaN) - (posed.positions[i] ?? NaN);
      error = Math.max(error, Math.abs(delta));
    }
    expect(error).toBeLessThan(0.00001);
    expect(posed.indices).toEqual(native.mesh.indices);
    expect(posed.bodyIndices).toBe(native.firstPerson?.bodyIndices);
    player.dispose();
  } finally {
    engine.dispose();
  }
}, 10000);

it("carries one posed pilot through origin correction, cockpit changes and disposal", async () => {
  const station = arc170Anchors({ slide: 0.14, length: 16 }).stations.find((s) => s.id === "pilot");
  if (!station) throw Error("No real ARC-170 station");
  const place = { seat: station.seat.position, eye: station.eye.position };
  const pilot = structuredClone(await buildPilot(place));
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const ship = new TransformNode("flying", scene),
      frame = new TransformNode("model", scene);
    ship.position.set(151, 270, -12);
    ship.rotationQuaternion = Quaternion.RotationYawPitchRoll(0.37, -0.21, 0.5);
    frame.parent = ship;
    frame.position.set(-0.31, -2, 0.17);
    const mount = mountPilot(scene, frame, place, pilot);
    expect(scene.meshes.length).toBe(1);
    expect(scene.skeletons.length).toBe(0);
    const mesh = scene.meshes[0];
    if (!mesh) throw Error("Missing pilot");
    expect(mesh.parent).toBe(frame);
    expect(mesh.subMeshes.length).toBe(1);
    expect(pilot.indices.length / 3).toBeLessThan(19000);
    const retained = mesh.getIndices();
    const height = (count: number) => {
      let y = -Infinity;
      for (let i = 0; i < count; i++)
        y = Math.max(y, pilot.positions[(pilot.indices[i] ?? -1) * 3 + 1] ?? NaN);
      return y;
    };
    expect(height(pilot.indices.length)).toBeGreaterThan(pilot.eye[1]);
    expect(height(pilot.bodyIndices)).toBeLessThan(pilot.eye[1]);
    for (const active of [true, true, false, true, false]) {
      mount.cockpit(active);
      ship.position.y += 2;
      const model = frame.computeWorldMatrix(true),
        pilotMatrix = mesh.computeWorldMatrix(true);
      expect(
        Vector3.Distance(Vector3.FromArray(mount.eye), Vector3.FromArray(place.eye)),
      ).toBeLessThan(0.001);
      const target = Vector3.TransformCoordinates(Vector3.FromArray(place.eye), model);
      const actual = Vector3.TransformCoordinates(Vector3.FromArray(pilot.eye), pilotMatrix);
      expect(Vector3.Distance(actual, target)).toBeLessThan(0.0001);
      expect(mesh.isEnabled()).toBe(!active);
      expect(mesh.subMeshes[0]?.indexCount).toBe(pilot.indices.length);
      expect(mesh.getIndices()).toBe(retained);
    }
    const finish = mesh.material;
    mount.dispose();
    expect(scene.meshes.length).toBe(0);
    expect(scene.materials).not.toContain(finish);
    expect(frame.isDisposed()).toBe(false);
    expect(() => mountPilot(scene, frame, { ...place, eye: place.seat }, pilot)).toThrow();
    expect(scene.meshes.length).toBe(0);
  } finally {
    engine.dispose();
  }
}, 10000);

it("uses the compact flight deck limits, not an automobile footwell", async () => {
  // The Eta-2 refit has just 161 mm below the top of the removable pad.
  const deck = {
    seat: [0, 0.795, -1.025],
    eye: [0, 1.38, -0.975],
    floor: 0.634,
    toeStop: -0.306,
  } as const satisfies PilotStation;
  const p = await buildPilot(deck);
  const scale = (deck.eye[1] - deck.seat[1]) / p.eye[1];
  let sole = Infinity,
    pad = Infinity,
    nose = -Infinity;
  for (let i = 0; i < p.positions.length; i += 3) {
    const y = (p.positions[i + 1] ?? NaN) * scale + deck.seat[1];
    const z = (p.positions[i + 2] ?? NaN) * scale + deck.seat[2];
    if (Math.abs(z - deck.seat[2]) < 0.1) pad = Math.min(pad, y);
    sole = Math.min(sole, y);
    nose = Math.max(nose, z);
  }
  expect(sole).toBeGreaterThanOrEqual(deck.floor);
  expect(sole - deck.floor).toBeLessThan(0.02);
  expect(nose).toBeLessThan(deck.toeStop);
  expect(Math.abs(pad - deck.seat[1])).toBeLessThan(0.03);
}, 10000);
