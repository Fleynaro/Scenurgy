import type { GalleryModel, GalleryMotionParent } from "@scenurgy/asset-sdk";
import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { installDrive, rollingControl, rollingSweep, type DriveControl } from "./drive";
import { place, rotate } from "./frame";
import { hinge, installedStock, scaled } from "./showroom";

/** Each section uses its own resolved pose. A truck trailer is not
 * necessarily parallel to its tractor or shod with the same tyres. */
interface RoadUnit {
  readonly id: string;
  readonly origin: Vec3;
  readonly yaw: number;
  readonly radius: number;
  readonly axles: readonly { readonly beam: string; readonly z: number; readonly lift: number }[];
}

/** @param model - Provider result with existing access and drawbar joints.
 * @param units - Real bus sections or tractor and followers, in authored metres.
 * @param scale - Whole-assembly scale. It changes the rolling radius, not angle axes.
 * @returns Fitted axle rotations, keeping the real brake carriers stationary.
 * Wheels on a lift axle are not in contact. Do not drive them from road distance. */
export function roadWheelsets(
  model: GalleryModel,
  units: readonly RoadUnit[],
  scale: number,
): GalleryModel {
  const stock = installedStock(model);
  const links: GalleryMotionParent[] = [];
  const wheels = new Set<string>();
  const channels: DriveControl[] = [];
  const swinging = new Set(
    model.mechanisms?.controls.find((c) => c.id === "swing")?.outputs.map((o) => o.part),
  );
  for (const unit of units) {
    const outputs: MechanismOutput[] = [];
    const axis = rotate(unit.yaw, [1, 0, 0]);
    for (const { beam, z, lift } of unit.axles) {
      if (lift > 0) continue;
      // These are the four exact wheel sockets from fabrication/wheels.
      // Do not rotate a leftWing, side mudflap, brake caliper or axle casing
      // merely because its name begins with one of the same characters.
      const prefix = unit.id + "." + beam;
      const rotating = stock.filter(
        (id) =>
          id.startsWith(prefix + ".") &&
          /^\.(left|right)(Inner)?\.(tyre(\.tread)?|rim|hub(\.(cap|lug\d+))?|brake)$/.test(
            id.slice(prefix.length),
          ),
      );
      if (!rotating.length) continue;
      const pivot = scaled(place(unit, [0, unit.radius, z]), scale);
      outputs.push(...hinge(rotating, pivot, axis, rollingSweep));
      // One angular action per rolling leaf. A swinging trailer used to
      // rotate those leaves directly; instead inherit its already-admitted
      // axle transform, so steering the coupling never erases wheel travel.
      if (swinging.has(prefix)) {
        for (const part of rotating) {
          wheels.add(part);
          links.push({ part, parent: prefix });
        }
      }
    }
    if (outputs.length)
      channels.push(rollingControl(unit.radius * scale, outputs, [unit.id, "drive"]));
  }
  const mounted =
    model.mechanisms && wheels.size
      ? {
          ...model,
          mechanisms: {
            ...model.mechanisms,
            controls: model.mechanisms.controls.map((c) =>
              c.id === "swing"
                ? { ...c, outputs: c.outputs.filter((o) => !wheels.has(o.part)) }
                : c,
            ),
          },
        }
      : model;
  return installDrive(mounted, channels, links);
}
