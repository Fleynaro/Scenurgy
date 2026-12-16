import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { AssetConstruction, GalleryGeometryQuality, GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { parseSymbol } from "@scenurgy/contracts";
import {
  palette,
  finishID,
  roadWheelsets,
  roadSurvey,
  roadFinish,
  stagedRoadVehicle,
  centerRoadVehicle,
  articulate,
  hinge,
  within,
  type RoadLeaf,
  type SeatPort,
  type V,
} from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import { vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { linkZil, zilSymbols, localTruck } from "./index";
import { drawing, sides, type Plan } from "./plan";
import type { ZilParameters } from "./parameters";

/** @param model - Signed regional geometry.
 * @returns Shared physical coatings and part types for installed lighting
 * and fracture. No orientation, semantic address or slot is remeshed. */
function commonStock(model: GalleryModel) {
  const common = (key: string) =>
    parseSymbol(key.replace(/^russia:truck\./u, "trucks:"), "/zil/material");
  return {
    ...model,
    meshes: model.meshes.map((m) => ({
      ...m,
      material: common(m.material),
      ...(m.partType && { partType: common(m.partType) }),
      ...(m.surfaces && {
        surfaces: m.surfaces.map((s) => ({
          ...s,
          ...(s.partType && { partType: common(s.partType) }),
        })),
      }),
    })),
  };
}

/** @param source - A complete single LOD.
 * @param stock - Physical assembly including undrawn parent datums.
 * @param a - Shared envelope and real bearing centres.
 * @returns A centred vehicle. The physics host and Models see the same
 * positive-Z nose, wheel radii, signed opening arcs and occupant pivots. */
function install(source: GalleryModel, stock: AssetConstruction, a: Plan) {
  const { p, d, deck, hub, floor, cowl, roof, belt } = a;
  const offset = d.length / 2;
  const frame = roadSurvey(stock, source, offset);
  const centre = ([x, y, z]: V): V => [x, y, z + offset];
  const controls: MechanismControl[] = [],
    closures: RoadLeaf[] = [];
  const pivot = (id: string, label: string, root: string, at: V, axis: V, radians: number) => {
    const parts = frame.stock.filter((v) => within(v, "truck." + root));
    if (parts.length)
      controls.push({
        id,
        label,
        path: ["access"],
        initial: 0,
        durationTicks: 57,
        outputs: hinge(parts, at, axis, radians),
      });
    return parts;
  };
  const X: V = [1, 0, 0],
    Y: V = [0, 1, 0],
    Z: V = [0, 0, 1];
  for (const { s, name } of sides) {
    for (const { start, span, key } of a.doorways) {
      const front = key === "frontDoor",
        at: V = [s * (a.sideX(belt) + 0.009), belt, start];
      const parts = pivot(
        name + (front ? "FrontDoor" : "RearDoor"),
        (s === 1 ? "Left " : "Right ") + (front ? "cab door" : "crew door"),
        "cab." + name + "." + key,
        at,
        Y,
        -s * 1.225,
      );
      closures.push({
        parts,
        pivot: centre(at),
        axis: Y,
        radians: -s * 0.39,
        outward: [s, 0, 0],
        centre: centre([at[0], belt, start - span / 2]),
        half: [0.157, 0.583, span / 2],
        latch: centre([at[0], belt - 0.135, start - span + 0.093]),
        yield: 0.31,
        compliance: 0.65,
        fold: 0,
        belt: [belt - 0.16, belt],
      });
    }
    if (p.bodyKind === "fire") {
      for (let i = 0; i < p.lockers; i++) {
        const root = "body.side" + name + ".lid" + String(i);
        const [x, y, z] = frame.at("truck." + root);
        pivot(
          name + "Locker" + String(i),
          name + " locker " + String(i + 1),
          root,
          [x, y, z - offset],
          Z,
          s * 1.524,
        );
      }
    }
    // Existing freight kit calls negative X left. Always resolve its own
    // closure keys and never mirror the entire truck to suit an aisle.
    if (["van", "reefer", "container"].includes(p.bodyKind)) {
      pivot(
        name + "Barn",
        name + " cargo door",
        "body.closure." + (s < 0 ? "left" : "right"),
        [s * (d.bodyWidth / 2 - 0.04), deck, -d.length + 0.033],
        Y,
        -s * 1.492,
      );
    }
  }
  const lid: V = [0, a.head + a.hoodRise, cowl];
  const hood = pivot("bonnet", "Open bonnet", "cab.hood", lid, X, -1.024);
  closures.push({
    parts: hood,
    pivot: centre(lid),
    axis: X,
    radians: -0.24,
    outward: Z,
    centre: centre([0, a.head, -0.195]),
    half: [a.mask, 0.62, 0.195],
    latch: centre([0, a.head - 0.085, -0.199]),
    yield: 0.34,
    compliance: 0.79,
    fold: 0.58,
  });
  if (p.bodyKind === "dump")
    pivot("tip", "Raise tipper body", "body", [0, deck + 0.053, -d.length + 0.09], X, -0.751);
  if (p.bodyKind === "dropside" || p.bodyKind === "tarp")
    pivot("gate", "Drop tailboard", "body.gate", [0, a.cargoFloor, -d.length + 0.023], X, -1.615);
  const rolling = roadWheelsets(
    articulate(source, frame.stock, controls),
    [{ ...d, axles: d.axles.map((q, i) => ({ ...q, beam: "chassis.axle" + String(i + 1) })) }],
    1,
  );
  const amount = (p.maxSteer * Math.PI) / 180;
  const seats: SeatPort[] = [];
  for (const role of ["driver", "passenger", ...(p.crew ? ["crewL", "crewR"] : [])]) {
    const part = "truck.cab." + role + ".pad";
    const rear = role.startsWith("crew"),
      driver = role === "driver";
    seats.push({
      part,
      support: frame.at(part),
      floor: floor + 0.019,
      ceiling: roof - 0.112,
      toeStop: offset + (rear ? a.seatZ - 0.27 : cowl - 0.066),
      entryDoor:
        (driver || role === "crewL" ? "left" : "right") + (rear ? "RearDoor" : "FrontDoor"),
      ...(driver && {
        steering: {
          part: "truck.cab.wheel",
          hub: centre(hub),
          radius: p.steering,
          up: [0, 0.8, 0.6] as V,
          lock: -17 * amount,
        },
      }),
    });
  }
  const stations = frame.contacts(
    d.axles.map((q, i) => ({
      id: "truck.chassis.axle" + String(i + 1),
      steer: Number(q.steer),
      lift: 0,
    })),
    p.stroke,
  );
  const { massKg, acceleration, braking, maxSpeed, grip } = p;
  const maxHeight = Math.max(
    roof + (p.beacons ? 0.215 : 0),
    deck + d.bodyHeight + (p.bodyKind === "fire" ? 0.296 : 0.145),
  );
  const ready = centerRoadVehicle(
    stagedRoadVehicle(rolling, {
      offset,
      stations,
      halfLength: offset + 0.12,
      halfWidth: Math.max(d.width + 0.053, p.bodyKind === "none" ? 0 : d.bodyWidth + 0.08) / 2,
      height: maxHeight,
      maxSteer: amount,
      seats,
      handling: { massKg, acceleration, braking, maxSpeed, grip, reverseSpeed: 5.48 },
      deformation: {
        panels: frame.stock.filter(
          (id) =>
            !/^truck\.(chassis\.axle\d+|cab\.(driver|passenger|crewL|crewR|dash|wheel|column|motor|lever\d+|pedal\d+|floor)|body\.cargo)(\.|$)/u.test(
              id,
            ),
        ),
        closures,
        maxDepth: 0.53,
        crushScale: 1.42,
      },
      finishDamage: roadFinish(
        frame.stock,
        [finishID("cab"), finishID("body"), finishID("accent")],
        [finishID("head"), finishID("amber"), finishID("red")],
        [
          {
            sign: 1,
            lamps: ["truck.cab.left.lamp", "truck.cab.right.lamp"],
            apron: "truck.cab.bumper",
          },
          {
            sign: -1,
            lamps: ["truck.chassis.leftLamp", "truck.chassis.rightLamp"],
            apron: "truck.chassis.rearBar",
          },
        ],
      ),
    }),
  );
  const rig = vehicleChassis(ready);
  if (!rig) throw Error("Missing installed ZIL chassis");
  const powered = d.axles.filter((v) => v.drive);
  return {
    ...ready,
    chassis: {
      ...rig,
      wheels: rig.wheels.map((w) => ({
        ...w,
        driveShare: powered.some((q) => Math.abs(q.z + offset - w.z) < 1e-6)
          ? 1 / (2 * powered.length)
          : 0,
      })),
    },
  };
}

/** @param p - Canonical, validated assignment. @param level - Distance tier.
 * @param seed - Serial. @param quality - Independent geometry budget.
 * @returns Native vehicle in both simulator and inspector. */
export async function preview(
  p: ZilParameters,
  level: number,
  seed: number,
  quality: GalleryGeometryQuality,
) {
  const a = drawing(p);
  const swatches = palette(a.common);
  const wood = finishID("wood");
  const timber = swatches[wood];
  if (timber) swatches[wood] = { ...timber, rgb: p.bodyPaint, roughness: 0.77 };
  const finishes = Object.fromEntries(Object.entries(swatches).map(([k, v]) => [localTruck(k), v]));
  let stock: AssetConstruction | undefined;
  const manifest = { namespace: "russia", version: "1.0.0", symbols: zilSymbols };
  const model = await buildGalleryProvider(
    manifest,
    linkZil,
    p,
    level,
    seed,
    finishes,
    undefined,
    "assembly",
    (geometry) => {
      stock = geometry;
    },
    quality,
  );
  if (!stock) throw Error("Missing truck datums");
  return install(commonStock(model), stock, a);
}
