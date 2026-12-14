import {
  buildGalleryProvider,
  galleryArticulation,
  type GalleryJoint,
} from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryModel, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { parseLocalId, ContractFault } from "@scenurgy/contracts";
import { planTrain, type TrainRequest, type Member } from "./formation";
import { trainsManifest, linkTrain } from "./index";
import { palette } from "./materials";
import { batch } from "./batch";
import { mountMechanismControl, type MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { vanAperture } from "./freight/van";
import { place, rotate } from "./track";
import { hinge, installedStock } from "../fabrication/showroom";
import { installDrive, rollingControl, rollingSweep } from "../fabrication/drive";
import { Car } from "./mesh";
import { coaches } from "./parameters";
import { layout as coachLayout } from "./passenger/layout";

/** @param model - ONE resolved body and its own bogies after any template reuse.
 * @param car - Placed occurrence, including every independently yawed swivel.
 * @returns A signed road-distance channel on actual rail wheelsets only.
 * Reversing a coach flips its local +Z, not the direction of train travel.
 * A maglev, monorail or coupled steam frame has no ordinary bogie wheelsets;
 * don't infer any from requested axle counts or names on the superstructure. */
function fitWheelsets(model: GalleryModel, car: Member): GalleryModel {
  const stock = new Set(installedStock(model));
  const radius = car.diameter / 2;
  const outputs: MechanismOutput[] = [];
  for (const [i, truck] of car.trucks.entries()) {
    // Same absolute bogie frame as fabricate(). Never use the chord of
    // the whole carriage as the tangent at both ends of a tight curve.
    const base = car.id + ".truck" + String(i) + ".axle";
    const frame = { origin: place(car, truck.origin), yaw: car.yaw + truck.yaw };
    const axis = rotate(frame.yaw, [car.reverse ? -1 : 1, 0, 0]);
    for (let j = 0; j < car.p.axles; j++) {
      const rod = base + String(j);
      const parts = [rod];
      for (const side of [".left", ".right"]) {
        const wheel = rod + side;
        // A brake disc turns with the wheel, not a brake shoe, spring,
        // bearing or yoke. The axle rod disappears at the coarsest LOD.
        parts.push(wheel, wheel + ".flange", wheel + ".brake");
      }
      const owners = parts.filter((id) => stock.has(id));
      if (!owners.length) continue;
      const pivot = place(frame, [0, radius, j * car.pitch - car.wheelbase / 2]);
      outputs.push(...hinge(owners, pivot, axis, rollingSweep));
    }
  }
  return outputs.length
    ? installDrive(model, [rollingControl(radius, outputs, [car.id, "drive"])])
    : model;
}

/** Each set of leaves owns the two actual runners on its occurrence. */
function vanDoors(car: Member): GalleryJoint[] {
  const { p } = car;
  if (p.kind !== "boxcar" && p.kind !== "reefer") return [];
  const { opening } = vanAperture(car.length, p.kind === "reefer", p.vanDoorWidth);
  return ["left", "right"].map((side) => ({
    id: "cargo-doors",
    path: [car.id, side],
    label: (side === "left" ? "Left" : "Right") + " cargo doors · Car " + String(car.index + 1),
    initial: p.vanDoorTravel / 100,
    durationTicks: 80,
    motions: [-1, 1].map((end) => ({
      root: car.id + ".body." + side + (end < 0 ? ".doorrear" : ".doorfront"),
      kind: "translate",
      delta: rotate(car.yaw, [0, 0, (end * opening) / 2]),
    })),
  }));
}

/** Hinges in the exact resolved vestibule frame. The baggage rolling shutter
 * has different physics and never borrows a swing joint. */
function passengerDoors(car: Member): GalleryJoint[] {
  const { p } = car;
  if (!(coaches as readonly string[]).includes(p.kind) || p.kind === "baggage") return [];
  const s = coachLayout(new Car(p, { ...car, kind: p.kind }));
  return ([-1, 1] as const).flatMap((side) => {
    const bank = side < 0 ? "left" : "right";
    return s.doors.map((bay, i): GalleryJoint => {
      const id = "door" + String(i);
      const root = car.id + ".coach." + bank + "." + id;
      return {
        id: "passenger-doors",
        path: [car.id, bank, id],
        label:
          (side < 0 ? "Left" : "Right") +
          " passenger door " +
          String(i + 1) +
          " · Car " +
          String(car.index + 1),
        initial: 0,
        durationTicks: 62,
        motions: Array.from({ length: s.leaves }, (_, leaf) => ({
          root: root + ".leaf" + String(leaf),
          kind: "hinge",
          pivot: place(car, [side * s.half, s.base, leaf === 0 ? bay.a + 0.05 : bay.b - 0.05]),
          axis: [0, side * (leaf === 0 ? 1 : -1), 0],
          radians: (88 * Math.PI) / 180,
        })),
      };
    });
  });
}

/** @param car - Solved member. @param level - Effective car detail.
 * @returns Geometry key for straight track repeats. Curves and numbered
 * cars require their own meshes. Ignore a serial only when it is invisible.
 * The intermodal palette deliberately cycles with the occurrence index. */
function template(car: Member, level: number) {
  const { p } = car;
  if (
    car.yaw !== 0 ||
    car.trucks.some((b) => b.yaw !== 0) ||
    ["container", "autorack", "hopper", "gondola", "flatbed", "log"].includes(p.kind) ||
    (p.numbering && level !== 2)
  )
    return;
  return JSON.stringify(
    [
      { ...p, serial: 0 },
      car.cab,
      car.first,
      car.length,
      car.width,
      car.deck,
      car.height,
      car.next,
      level,
    ],
    (_, v: unknown) => (typeof v === "number" ? Math.round(v * 1e9) / 1e9 : v),
  );
}
/** @param source - Validated exemplar with the same section and orientation.
 * @param from - Original member. @param to - Equivalent translated member.
 * @returns New occurrence positions and labels. Normals and index views
 * are shared read-only up to the final material merge. No cache survives a job. */
function repeat(source: GalleryModel, from: Member, to: Member): GalleryModel {
  const rename = (name: string) =>
    name === from.id || name.startsWith(from.id + ".") ? to.id + name.slice(from.id.length) : name;
  const delta = to.origin.map((v, i) => v - from.origin[i as 0 | 1 | 2]) as [
    number,
    number,
    number,
  ];
  return {
    ...source,
    ...(source.mechanisms && {
      mechanisms: {
        schemaVersion: 1,
        controls: source.mechanisms.controls.map((control) =>
          mountMechanismControl(
            { ...control, path: control.path?.map(rename) ?? [] },
            { path: [], part: rename, pose: { position: delta, rotation: [0, 0, 0, 1] } },
          ),
        ),
      },
    }),
    meshes: source.meshes.map((mesh) => {
      const positions = mesh.positions.slice();
      for (let i = 0; i < positions.length; i += 3)
        for (const ax of [0, 1, 2] as const)
          positions[i + ax] = (positions[i + ax] ?? 0) + (to.origin[ax] - from.origin[ax]);
      return {
        ...mesh,
        positions,
        part: rename(mesh.part),
        ...(mesh.surfaces
          ? {
              surfaces: mesh.surfaces.map((s) => ({
                ...s,
                slot: parseLocalId(rename(s.slot), "/trains/slot"),
                part: rename(s.part),
              })),
            }
          : {}),
      };
    }),
  };
}
/** @param request - Validated by the formation and every opened SDK provider.
 * @param level - Requested base level. @param seed - Stable visual variation.
 * @param near - How many leading cars to keep at requested detail. Following
 * cars use one step less then far. Explicit per-member choices win.
 * @param geometryQuality - Shared profile within each car’s independent distance limit.
 * @returns A single measured gallery model with exact semantic ranges. */
export async function buildTrain(
  request: TrainRequest,
  level: number,
  seed: number,
  near = 64,
  geometryQuality?: GalleryGeometryQuality,
): Promise<GalleryModel> {
  if (![0, 1, 2].includes(level) || !Number.isInteger(near) || near < 1 || near > 64)
    throw new ContractFault("InvalidRequirement", "/trains/detail", "Invalid car detail");
  const cars = planTrain(request),
    models: GalleryModel[] = [];
  const templates = new Map<string, { source: GalleryModel; car: Member }>();
  let bytes = 0,
    reused = 0;
  for (const car of cars) {
    const detail =
      car.level ?? Math.min(2, level + (car.index < near ? 0 : car.index < near * 2 ? 1 : 2));
    const k = template(car, detail),
      hit = k ? templates.get(k) : undefined;
    const motion = galleryArticulation([...vanDoors(car), ...passengerDoors(car)]);
    const model = hit
      ? repeat(hit.source, hit.car, car)
      : motion.publish(
          await buildGalleryProvider(
            trainsManifest,
            (pin) => linkTrain(pin, true),
            { ...request, member: car.index },
            detail,
            seed,
            palette(car.p),
            { min: [-10016, -1, -10016], max: [10016, 12, 10016] },
            "assembly",
            (construction) => {
              motion.capture(construction);
            },
            geometryQuality,
          ),
        );
    if (hit) reused++;
    if (k && !hit) templates.set(k, { source: model, car });
    for (const m of model.meshes)
      bytes += m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength;
    if (bytes > 64 * 1024 * 1024)
      throw new ContractFault(
        "BudgetExceeded",
        "/trains/preview",
        "Reduce the near range or use a coarser level",
      );
    models.push(fitWheelsets(model, car));
  }
  const merged = batch(models);
  const controls = models.flatMap((model) => model.mechanisms?.controls ?? []);
  return {
    ...merged,
    ...(controls.length && { mechanisms: { schemaVersion: 1, controls } as const }),
    facts: { ...merged.facts, Reused: reused },
  };
}
