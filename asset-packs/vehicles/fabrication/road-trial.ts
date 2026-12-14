import type { GalleryModel, GalleryMotionParent, MotionVec } from "@scenurgy/asset-sdk";
import { mountMechanismControl, type MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import type { VehicleChassis } from "./chassis";
import { installDrive, steeringControl, type DriveControl } from "./drive";
import type { RoadFrame } from "./road-frame";
import { hinge, installedStock, within } from "./showroom";

/** @param source - One rigid, occupied road vehicle straight from the builder,
 * before draw partitioning and without the unrelated Flight fracture projection.
 * @returns A new assembly with +Z forward and road origin at body centre.
 * Conventional centre-origin vehicles pass through unchanged. The Gallery's
 * nose-origin geometry, World recipe and historical diagrams remain untouched.
 * Only positions and pivot points change, not deltas, normals or directions. */
export function centerRoadVehicle(source: GalleryModel): GalleryModel {
  const candidate: GalleryModel & {
    readonly roadFrame?: RoadFrame;
    readonly roadMount?: { readonly delta: MotionVec; readonly chassis: VehicleChassis };
  } = source;
  const { roadFrame, roadMount, ...assembled } = candidate;
  if (roadMount) {
    const vehicle = {
      ...translateRoadModel(assembled, roadMount.delta),
      chassis: roadMount.chassis,
    };
    return vehicle;
  }
  if (!roadFrame) return source;
  const { offset, stations, ...body } = roadFrame;
  const model = translateRoadModel(assembled, [0, 0, offset]);
  const { mechanisms } = model;
  const stock = installedStock(model);
  const rolling = mechanisms.controls
    .filter((c) => c.id === "roll" && "drive" in c)
    .flatMap((c) => c.outputs.map((o) => o.part));
  const links: GalleryMotionParent[] = [];
  const wheels: VehicleChassis["wheels"][number][] = [];
  const springs: DriveControl[] = [];
  const rack: MechanismOutput[] = [];
  for (const { station, hub, steer, stroke } of stations) {
    const [x, radius, z] = hub;
    const spindle = station + ".travel";
    const rotating = rolling.filter(
      (part) => within(part, station) || within(part, station + "Inner"),
    );
    if (!rotating.length) throw Error("Missing spinning tyre: " + station);
    const caliper = station + ".brake.caliper";
    const fixed = stock.includes(caliper) ? [caliper] : [];
    const kingpin = station + ".kingpin";
    const parent = steer ? kingpin : spindle;
    // A brake caliper shares the knuckle, never the wheel's roll. Non-rendered
    // carrier frames keep a single parent per moving stock, including twins.
    for (const part of rotating) links.push({ part, parent, frame: true });
    if (steer) {
      const arms = [kingpin, ...fixed];
      rack.push(...hinge(arms, hub, [0, 1, 0], 2 * steer * body.maxSteer));
      for (const part of arms) links.push({ part, parent: spindle, frame: true });
    }
    const sliding = steer ? [spindle] : [spindle, ...fixed];
    springs.push({
      id: "compress",
      path: ["suspension", station],
      initial: 0,
      durationTicks: 18,
      label: "Wheel travel",
      outputs: sliding.map((part) => ({ kind: "translate", part, delta: [0, stroke, 0] })),
      drive: { kind: "compression", station, stroke },
    });
    wheels.push({
      station,
      x,
      radius,
      z,
      stroke,
      steer,
      camber: { parts: [...rotating, ...fixed], radians: Math.sign(x) * 0.22 },
    });
  }
  const column = body.seats.find((s) => s.steering)?.steering;
  if (!column || !rack.length) throw Error("Missing steering linkage");
  const { part, hub, up, lock } = column;
  // X cross wheel-up is the steering normal. The articulated fingers sample
  // the same unwrapped lock as every attached spoke, not chassis yaw.
  rack.push(
    ...hinge(
      stock.filter((id) => within(id, part)),
      hub,
      [0, -up[2], up[1]],
      2 * lock,
    ),
  );
  const chassis: VehicleChassis = { ...body, wheels };
  const mounted = installDrive(model, [steeringControl(rack), ...springs], links);
  const vehicle = { ...mounted, chassis };
  return vehicle;
}

/** @param model - Intact bind-pose model. @param delta - Signed source-to-chassis translation.
 * @returns A new origin for drawn stock and its rigid joints, including lights.
 * Source and chassis are immutable. Never offset deltas, normals or directions. */
function translateRoadModel(model: GalleryModel, delta: MotionVec) {
  if (!model.mechanisms || model.fracture) throw Error("Expected intact road mechanisms");
  const shift = ([x, y, z]: MotionVec): MotionVec => [x + delta[0], y + delta[1], z + delta[2]];
  const mechanisms = {
    schemaVersion: 1 as const,
    controls: model.mechanisms.controls.map((control) =>
      mountMechanismControl(control, {
        pose: { position: delta, rotation: [0, 0, 0, 1] },
        path: [],
        part: (id) => id,
      }),
    ),
  };
  return {
    ...model,
    mechanisms,
    ...(model.stage?.lights && {
      stage: {
        ...model.stage,
        lights: model.stage.lights.map((light) => ({ ...light, at: shift(light.at) })),
      },
    }),
    meshes: model.meshes.map((mesh) => {
      const positions = mesh.positions.slice();
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] = Number(positions[i]) + delta[0];
        positions[i + 1] = Number(positions[i + 1]) + delta[1];
        positions[i + 2] = Number(positions[i + 2]) + delta[2];
      }
      return { ...mesh, positions };
    }),
  };
}
