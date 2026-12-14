import {
  applyPose,
  composePoses,
  rotateVector,
  type LocalPose,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import { compileSeatedContact, euler } from "@scenurgy/animations-pack/kinematics";
import { performer } from "../performer";

/** Worker output in metres from the seat contact. One static native draw;
 * no animation library, per-vertex skin weights or character builder needed
 * on the rendering thread. The final triangles comprise the head and neck. */
export interface Pilot {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly bodyIndices: number;
  readonly eye: V;
}

const zero: V = [0, 0, 0];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const triple = (stream: Float32Array, i: number): V => [
  stream[i] ?? 0,
  stream[i + 1] ?? 0,
  stream[i + 2] ?? 0,
];

/** Physical station, not a camera inferred from an external bounds box.
 * Its optional stops are absolute coordinates, just like the support. */
export interface PilotStation {
  readonly seat: V;
  readonly eye: V;
  readonly floor?: number;
  readonly toeStop?: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));
/** @param station - Optional measured envelope for a constrained flight deck.
 * @returns The native human and seated animation sampled ONCE inside the
 * assembly worker. The ship exposes no live limb targets yet. Keep both hands
 * on the lap rather than steering a fictitious automobile wheel. */
export async function buildPilot(station?: PilotStation): Promise<Pilot> {
  const { mesh, rig, crown, firstPerson } = await performer(true, 1);
  const { positions, normals, colors, indices, skin } = mesh;
  if (!normals || !colors || !skin || !firstPerson) throw Error("Incomplete flight crew");
  const spineIndex = rig.joints.findIndex((j) => j.id === "spine"),
    headIndex = rig.joints.findIndex((j) => j.id === "head");
  const spine = rig.joints[spineIndex],
    skull = rig.joints[headIndex];
  if (!spine || !skull) throw Error("Missing flight joints");
  // These are actor-space nominal limits, not invented hull colliders.
  const space = { support: zero, floor: -0.3, ceiling: crown, toeStop: 0.64 };
  const neutral = compileSeatedContact(rig, crown, space);
  let contact = neutral,
    lean = 0;
  if (station) {
    const delta = sub(station.eye, station.seat);
    if (!delta.every(Number.isFinite) || !(delta[1] > 0))
      throw RangeError("Invalid pilot viewpoint");
    // Recline around the lower spine, counter-rotate at the head to
    // keep the sight line horizontal. The cornea traces a circle in YZ:
    // pivot + Rx(lean)·reach. Intersect its projection with the authored
    // seat-to-eye ray. A camera dolly is NOT permission to fold a person.
    const pivot = add(add(neutral.origin, spine.at), sub(firstPerson.eye, skull.at));
    const reach = sub(skull.at, spine.at);
    const desired = Math.atan2(delta[2], delta[1]);
    const offset = pivot[1] * Math.sin(desired) - pivot[2] * Math.cos(desired);
    lean = clamp(
      desired -
        Math.atan2(reach[2], reach[1]) +
        Math.asin(clamp(offset / Math.hypot(reach[1], reach[2]), -1, 1)),
      -0.33,
      0.22,
    );
    // Uniform scale is resolved at mount; map actual stops back to
    // actor metres before fitting soles and knees. Very deep decks can
    // leave the feet hanging but may not stretch bones to the floor.
    const scale = delta[1] / (pivot[1] + rotateVector(reach, euler([lean, 0, 0]))[1]);
    const floor =
      station.floor === undefined
        ? space.floor
        : clamp((station.floor - station.seat[1]) / scale, -0.45, -0.075);
    const toeStop =
      station.toeStop === undefined
        ? space.toeStop
        : clamp((station.toeStop - station.seat[2]) / scale, 0.44, 0.72);
    if (!Number.isFinite(floor + toeStop)) throw RangeError("Invalid pilot footwell");
    if (floor !== space.floor || toeStop !== space.toeStop)
      contact = compileSeatedContact(rig, crown, { ...space, floor, toeStop });
  }
  const pose = contact.sample(0);
  pose.rotations[spineIndex] = euler([lean, 0, 0]);
  pose.rotations[headIndex] = euler([-lean, 0, 0]);
  const world: LocalPose[] = [];
  const palette = rig.joints.map(({ at, parent }, i) => {
    const rotation = pose.rotations[i],
      delta = pose.translations[i];
    if (!rotation || !delta) throw Error("Missing pilot joint");
    const ancestor = world[parent],
      bind = rig.joints[parent];
    if (parent >= 0 && (!ancestor || !bind)) throw Error("Invalid pilot topology");
    // Rest positions are absolute; animation deltas are parent-local.
    // Compose the seated pose before moving its origin to the cushion.
    const local = { position: add(sub(at, bind?.at ?? zero), delta), rotation };
    const frame = ancestor ? composePoses(ancestor, local) : local;
    world.push(frame);
    return {
      rotation: frame.rotation,
      position: sub(add(frame.position, contact.origin), rotateVector(at, frame.rotation)),
    };
  });
  // Linear blend at most four influences. This is deformation only:
  // lighting remains live PBR, including normals in the posed frame.
  const posed = new Float32Array(positions.length),
    vectors = new Float32Array(normals.length);
  for (let v = 0; v < positions.length / 3; v++) {
    const start = 3 * v,
      p = triple(positions, start),
      n = triple(normals, start);
    let x = 0,
      y = 0,
      z = 0,
      nx = 0,
      ny = 0,
      nz = 0;
    for (let i = v * 4; i < v * 4 + 4; i++) {
      const weight = skin.weights[i];
      if (!weight) continue;
      const joint = palette[skin.indices[i] ?? -1];
      if (!joint) throw Error("Invalid pilot influence");
      const point = applyPose(p, joint),
        normal = rotateVector(n, joint.rotation);
      x += weight * point[0];
      y += weight * point[1];
      z += weight * point[2];
      nx += weight * normal[0];
      ny += weight * normal[1];
      nz += weight * normal[2];
    }
    posed[start] = x;
    posed[start + 1] = y;
    posed[start + 2] = z;
    const magnitude = Math.hypot(nx, ny, nz) || 1;
    vectors[start] = nx / magnitude;
    vectors[start + 1] = ny / magnitude;
    vectors[start + 2] = nz / magnitude;
  }
  const head = palette[headIndex];
  if (!head) throw Error("Missing pilot head");
  return {
    positions: posed,
    normals: vectors,
    colors,
    indices,
    bodyIndices: firstPerson.bodyIndices,
    eye: applyPose(firstPerson.eye, head),
  };
}
