import { roadWheelsets } from "../fabrication/road-wheelsets";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismControl, MechanismVector } from "@scenurgy/asset-sdk/mechanisms";
import { articulate, hinge, installedStock, scaled, within } from "../fabrication/showroom";
import { drawing, type Drawing } from "./cab/profile";
import { layout, type Unit } from "./layout";
import { Truck } from "./mesh";
import type { TruckParameters } from "./parameters";

const degree = Math.PI / 180;

/** @param p - Complete admitted assembly. @param trailer - First follower.
 * @returns Maximum symmetric yaw about the installed pin. The body layout
 * lengthens short drawbars to accommodate corner sweep. At runtime the
 * drawbar must not stretch, so invert that monotone clearance constraint
 * on its actual degree grid, without building any additional geometry. */
function swing(p: TruckParameters, trailer: Unit) {
  if (trailer.coupling === "semi") return 32; // full fifth-wheel envelope reserved in layout
  let lo = Math.abs(p.trailerAngle),
    hi = 32;
  while (lo < hi) {
    const angle = Math.ceil((lo + hi) / 2);
    const next = layout({ ...p, trailerAngle: angle })[1];
    if (next && next.pin <= trailer.pin + 1e-9) lo = angle;
    else hi = angle - 1;
  }
  return lo;
}

/** @param p - Cab dimensions. @param a - Resolved taper and rake.
 * @param side - Driver/viewer convention is irrelevant; use the mount sign.
 * @returns A folding line through BOTH bolts on a split mirror, and
 * a conservative travel bound keeping its housing outside the cab. */
function mount(p: TruckParameters, a: Drawing, side: number) {
  const panel = a.side(side);
  const foot = panel(0.977, 0.105);
  const top = panel(0.967, 0.857);
  const direction: MechanismVector =
    p.mirrors === "split" ? [top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]] : [0, 1, 0];
  const axis = scaled(direction, 1 / Math.hypot(...direction));
  const [i, j, k] = axis;

  // A conservative envelope contains the primary pod, turn repeater,
  // camera glass and lower wide-angle mirror, not the rooted arms. Use
  // Rodrigues' X component: A cos(t) + B sin(t) + C. Over a 0..68 degree
  // arc each term admits a simple bound; checking endpoints alone could
  // miss the middle of the stroke. Dimensions match cab/equipment.ts.
  const x0 = a.half + 0.125 + 0.00184 * p.mirrorReach;
  const y0 = a.belt + (a.header - a.belt) * 0.46;
  let travel = 68;
  for (const x of [x0 - 0.1, x0 + 0.1])
    for (const y of [y0 - (p.mirrors === "split" ? 0.31 : 0.18), y0 + 0.18])
      for (const z of [-0.05, 0.105]) {
        const u = side * x - foot[0],
          v = y - foot[1];
        const along = i * (i * u + j * v + k * z);
        const A = side * (u - along),
          B = j * z - k * v;
        const C = side * (foot[0] + along);
        while (travel > 0) {
          const theta = travel * degree;
          const limit = C + Math.min(A, A * Math.cos(theta)) + Math.min(0, B * Math.sin(theta));
          if (limit >= a.half + 0.003) break;
          travel -= 2;
        }
      }
  return { pivot: scaled(foot, p.scale), axis, radians: side * travel * degree };
}

/** @param model - Current LOD in absolute model metres.
 * @param p - The same resolved recipe used by the production provider.
 * @returns Cab foldouts plus the first articulation joint where present.
 * A second follower rides its parent's rigid frame, preserving its relative
 * angle and seated hitch. No transport simulation or unproved doors. */
export function truckFittings(model: GalleryModel, p: TruckParameters) {
  const stock = installedStock(model);
  const controls: MechanismControl[] = [];
  const units = layout(p);
  const [lead, first] = units;
  if (!lead) throw Error("No truck frame");
  if (p.mirrors !== "none") {
    const a = drawing(new Truck(p, lead));
    for (const side of [-1, 1]) {
      const name = side < 0 ? "left" : "right";
      const parts = stock.filter((part) => within(part, "truck.cab." + name + ".mirror"));
      const { pivot, axis, radians } = mount(p, a, side);
      if (parts.length && radians)
        controls.push({
          id: "fold",
          path: ["cab", name, "mirror"],
          label: side < 0 ? "Fold left mirror" : "Fold right mirror",
          initial: 0,
          durationTicks: 42,
          outputs: hinge(parts, pivot, axis, radians),
        });
    }
  }
  if (first) {
    const angle = swing(p, first);
    const parts = stock.filter((part) => within(part, first.id) || within(part, "trailer2"));
    // All points along a vertical pin give the same Y rotation. Choose
    // road height so a changing saddle height cannot add vertical motion.
    if (angle && parts.length)
      controls.push({
        id: "swing",
        path: [first.id, "coupling"],
        label: first.coupling === "semi" ? "Fifth-wheel articulation" : "Drawbar articulation",
        initial: (p.trailerAngle + angle) / (2 * angle),
        durationTicks: Math.max(30, 3 * angle),
        outputs: hinge(parts, [0, 0, lead.socket * p.scale], [0, 1, 0], 2 * angle * degree),
      });
  }
  return roadWheelsets(
    articulate(model, stock, controls),
    units.map((unit) => ({
      ...unit,
      axles: unit.axles.map((axle, i) => ({ ...axle, beam: "chassis.axle" + String(i + 1) })),
    })),
    p.scale,
  );
}
