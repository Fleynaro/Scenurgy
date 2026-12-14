import type {
  AssetConstruction,
  GalleryModel,
  GalleryMotionParent,
  MotionVec,
} from "@scenurgy/asset-sdk";
import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import type { VehicleChassis } from "../fabrication/chassis";
import { installDrive, steeringControl, type DriveControl } from "../fabrication/drive";
import { hinge, scaled, within } from "../fabrication/showroom";
import { rad, type Layout } from "./layout";
import { finishID } from "./materials";
import type { MotorcycleParameters } from "./parameters";
import { ridingPlaces } from "./boarding";

/** @param stock - Real visible owners on this build. @returns Local
 * fracture groups. A turn indicator is not part of a headlamp just
 * because both share the same emissive swatch. */
function finishDamage(stock: readonly string[]): NonNullable<VehicleChassis["finishDamage"]> {
  const lamps = new Map<string, string[]>();
  for (const part of stock) {
    const [root, group, name] = part.split(".");
    if (
      root !== "bike" ||
      group !== "lighting" ||
      !name ||
      !/^(?:tail|main|(?:left|right)(?:Spot|Front|Back|Tail)?)$/.test(name)
    )
      continue;
    const groupParts = lamps.get(name) ?? [];
    groupParts.push(part);
    lamps.set(name, groupParts);
  }
  return {
    paint: {
      materials: [finishID("body"), finishID("panel"), finishID("accent")],
      exposed: 0x747472,
      yield: 0.028,
    },
    assemblies: [...lamps].map(([name, parts]) => ({
      kind: "lamp",
      parts,
      outward: [0, 0, /tail|Tail|Back/.test(name) ? -1 : 1],
      yield: 0.12,
      lenses: [finishID("lamp"), finishID("red"), finishID("amber"), finishID("display")],
    })),
  };
}

/** @param model - Existing stock with independent spindles and service levers.
 * @param p - Fabrication pins. @param d - Same unscaled datums as the frame.
 * @param stock - Installed surface owners for this LOD.
 * @param construction - Source of the seat, peg and grip contact points.
 * @returns A stem, suspended carriers and two or three actual road stations.
 * Steering lives above compression above spin, never in the odometer. */
export function bikeRunningGear(
  model: GalleryModel,
  p: MotorcycleParameters,
  d: Layout,
  stock: readonly string[],
  construction: AssetConstruction,
) {
  const k = p.scale;
  const wheels: VehicleChassis["wheels"][number][] = [];
  const links: GalleryMotionParent[] = [];
  const channels: DriveControl[] = [];
  const rake = rad(p.rake);
  const pivot = scaled([0, d.crown, d.neck], k);
  // A positive twist about the inclined steering head moves the left
  // grip forward and turns the wheel towards +X. Front travel along
  // that same axis shortens the wheelbase without sliding sideways.
  const axis: MotionVec = [0, Math.cos(rake), -Math.sin(rake)];
  const lock = rad(p.bar === "clipOn" ? 21 : p.bar === "ape" ? 26 : 29);
  // The sleeve is fixed to the crown on inverted forks and to the
  // axle on conventional forks. Only one side of the seal travels.
  const sliding = (part: string) =>
    p.fork === "inverted"
      ? /^bike\.fork\.(?:left|right)$/.test(part)
      : /^bike\.fork\.(?:left|right)\.(?:slider|seal|boot)$/.test(part);
  const rack = stock.filter((part) =>
    within(part, "bike.fork")
      ? !sliding(part)
      : within(part, "bike.cockpit") &&
        !within(part, "bike.cockpit.screen") &&
        !part.endsWith(".lever"),
  );
  const stem = "bike.cockpit.right.grip";
  channels.push(steeringControl(hinge(rack, pivot, axis, 2 * lock)));
  for (const part of stock)
    if (within(part, "bike.cockpit") && part.endsWith(".lever")) links.push({ part, parent: stem });
  for (const wheel of [d.front, d.rear, d.third]) {
    if (!wheel) continue;
    const station = wheel.id,
      root = "bike." + station,
      pin = root + ".hub.pin";
    const rotating = model.mechanisms?.controls
      .find((c) => c.id === "turn" && c.path?.[0] === station)
      ?.outputs.map((o) => o.part)
      .filter((part) => part !== "bike.transmission.gear1");
    if (!rotating?.length || !stock.includes(pin)) throw Error("Incomplete motorcycle spindle");
    const spindle = new Set(rotating);
    const carrier = stock.filter((part) => within(part, root) && !spindle.has(part));
    const front = wheel === d.front;
    const rear = wheel === d.rear;
    // Rigid tails have only tyre compliance. Keep the rear guard within
    // the seat envelope at full travel and allow a long fork more stroke.
    const stroke =
      k *
      (front
        ? Math.min(0.13, (d.crown - wheel.r) * 0.165)
        : rear
          ? p.shock === "rigid"
            ? 0.009
            : Math.min(0.088, d.seat - 2 * wheel.r - d.gap - 0.058)
          : 0.048);
    const outputs: MechanismOutput[] = [];
    let arm: { reach: number; rise: number; radians: number } | undefined;
    if (rear) {
      // Solve vertical displacement on the true ±X swing pivot. Undo
      // its rotation at the pin; a compressed wheel has travelled no
      // extra distance across the ground, so no extra odometer phase.
      const mount = scaled([0, Math.max(d.lower + 0.08, wheel.r + 0.035), d.back + 0.036], k);
      const hub = scaled(wheel.at, k);
      const reach = mount[2] - hub[2],
        rise = hub[1] - mount[1];
      const radians =
        Math.asin((rise + stroke) / Math.hypot(reach, rise)) - Math.atan2(rise, reach);
      arm = { reach, rise, radians };
      const swing = stock.filter((part) =>
        /^bike\.frame\.(?:left|right)\.(?:arm|brace)$/.test(part),
      );
      outputs.push(
        ...hinge(swing, mount, [1, 0, 0], radians),
        ...hinge(carrier, hub, [1, 0, 0], -radians),
      );
      for (const part of carrier) links.push({ part, parent: "bike.frame.left.arm" });
    } else {
      const delta: MotionVec = [0, stroke, front ? -stroke * Math.tan(rake) : 0];
      carrier.push(...stock.filter(front ? sliding : (part) => part === "bike.pod.axle"));
      for (const part of carrier) {
        outputs.push({ kind: "translate", part, delta });
        if (front) links.push({ part, parent: stem });
      }
    }
    channels.push({
      id: "compress",
      path: ["suspension", station],
      initial: 0,
      durationTicks: 18,
      label: "Wheel travel",
      endpointLabels: ["Release", "Compress"],
      outputs,
      drive: { kind: "compression", station, stroke, ...(arm && { arm }) },
    });
    for (const part of spindle) links.push({ part, parent: pin });
    wheels.push({
      station,
      x: wheel.at[0] * k,
      z: wheel.at[2] * k,
      radius: wheel.r * k,
      stroke,
      steer: front ? 1 : 0,
      camber: {
        parts: [...rotating, ...carrier.filter((part) => part.endsWith(".caliper"))],
        radians: front ? 0.31 : -0.24,
      },
    });
  }
  const compact = d.step || p.engine === "single",
    sport = p.bar === "clipOn";
  const width = Math.max(
    p.barWidth / 2,
    p.fairingWidth / 2,
    d.pipe + p.canDiameter / 2000,
    p.luggage === "none" ? 0 : d.luggage + p.caseWidth,
    0.3,
  );
  const span = d.third ? Math.abs(d.third.at[0]) + d.third.w + 0.045 : width;
  // An outrigger moves the hull centre, not the steering stem. Translate
  // road datums once. The presentation card keeps its native centreline;
  // the drive adapter will shift its mesh and pivots by the same delta.
  const shift = d.third ? (d.side * k * (width - span)) / 2 : 0;
  const delta: MotionVec = [shift, 0, 0];
  const chassis: VehicleChassis = {
    halfWidth: (k * (span + width)) / 2,
    halfLength:
      k *
      Math.max(
        d.pitch / 2 + Math.max(d.front.r, d.rear.r) + d.gap,
        -d.tail + (p.rack || p.topBox ? 0.37 : 0.04),
        d.nose + 0.15,
      ),
    height: k * Math.max(d.crown + p.barRise + 0.1, d.seat + 0.42, d.tailTop + 0.22),
    maxSteer: Math.atan(Math.cos(rake) * Math.tan(lock)),
    wheels: shift ? wheels.map((w) => ({ ...w, x: w.x + shift })) : wheels,
    seats: ridingPlaces(construction, p, axis, pivot, lock, shift),
    ...(!d.third && { balance: { maxLean: rad(sport ? 40 : compact ? 30 : 35) } }),
    handling: {
      massKg: Math.max(110, (d.third ? 410 : compact ? 225 : sport ? 265 : 340) * k * k),
      acceleration: d.third ? 3.2 : compact ? 6.8 : sport ? 9.5 : 7.6,
      braking: d.third ? 7.2 : 9.7,
      maxSpeed: d.third ? 31 : compact ? 43 : sport ? 59 : 51,
      reverseSpeed: 2,
      grip: d.third ? 0.88 : sport ? 1.1 : 1,
    },
    deformation: {
      panels: stock.filter(
        (part) =>
          /^(?:bike\.)(?:tank|cowl|lighting|pod|tail)(?:\.|$)/.test(part) &&
          !within(part, "bike.tail.pad") &&
          !within(part, "bike.pod.seat") &&
          part !== "bike.pod.axle",
      ),
      maxDepth: k * 0.135,
      crushScale: 1.15,
    },
    finishDamage: finishDamage(stock),
  };
  const moving = installDrive(model, channels, links);
  return d.third ? { ...moving, roadMount: { delta, chassis } } : { ...moving, chassis };
}
