import {
  composePoses,
  type AssetConstruction,
  type GalleryModel,
  type LocalPose,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import type { VehicleChassis } from "./chassis";
import { installedStock, within } from "./showroom";

/** A carrier may hold two tyres. They share one ground reaction, vertical
 * slider and kingpin, even if their material batches are completely separate. */
export interface RoadStation {
  /** Exact axle-end construction prefix, before adding Inner or .tyre. */
  readonly station: string;
  /** True physical hub ordinate in the drive frame, after scaling. */
  readonly hub: MotionVec;
  /** Upper stop in metres and fraction of the leading steering axle lock. */
  readonly stroke: number;
  readonly steer: number;
}

/** All positions use the centre of the frame on the road, facing +Z.
 * Metadata is inert until the host requests a steering-capable mount. */
export interface RoadFrame extends Omit<VehicleChassis, "wheels"> {
  /** Distance from chassis centre to the assembly's authored nose, metres. */
  readonly offset: number;
  readonly stations: readonly RoadStation[];
}

export type RoadLeaf = NonNullable<NonNullable<VehicleChassis["deformation"]>["closures"]>[number];

/** @param geometry - Freshly validated source recipe. @param model - The exact requested LOD.
 * @param offset - Unambiguous nose-to-centre correction (metres).
 * @returns Named fixture origins in the driving frame. Read the actual
 * construction, never assume that the centroid of an indexed paint batch
 * marks a seat, tyre or steering bearing. Only visited ancestors are solved. */
export function roadSurvey(geometry: AssetConstruction, model: GalleryModel, offset: number) {
  const stock = installedStock(model);
  const owners = new Set(stock);
  const all = new Map<string, AssetConstruction["parts"][number]>(
    geometry.parts.map((part) => [part.id, part]),
  );
  const known = new Map<string, LocalPose>();
  function pose(id: string): LocalPose {
    const cached = known.get(id);
    if (cached) return cached;
    const part = all.get(id);
    if (!part) throw Error("Missing road datum " + id);
    const value = part.parent ? composePoses(pose(part.parent), part.pose) : part.pose;
    known.set(id, value);
    return value;
  }
  function at(id: string): MotionVec {
    const [x, y, z] = pose(id).position;
    return [x, y, z + offset];
  }
  /** @param axles - Production axle addresses with authored lock and lift.
   * @param stroke - Loaded wheel stroke, in scaled metres.
   * @returns One station per grounded side. A twin reaction lies midway
   * between the inner and outer treads, not on the outside wheel face. */
  function contacts(
    axles: readonly { id: string; steer: number; lift: number }[],
    stroke: number,
  ): RoadStation[] {
    const stations: RoadStation[] = [];
    for (const { id, steer, lift } of axles) {
      if (lift > 0) continue;
      for (const side of ["left", "right"]) {
        const station = id + "." + side;
        const outer = station + ".tyre",
          inner = station + "Inner.tyre";
        if (!owners.has(outer)) throw Error("Missing grounded tyre: " + station);
        const [x, y, z] = at(outer);
        const center = owners.has(inner) ? (x + at(inner)[0]) / 2 : x;
        stations.push({ station, steer, stroke, hub: [center, y, z] });
      }
    }
    return stations;
  }
  return { at, stock, owners, contacts, offset };
}
export type RoadSurvey = ReturnType<typeof roadSurvey>;

/** @param stock - Current, visible semantic owners. @param paints - Chippable finishes.
 * @param lenses - Lens finishes; never darken dashboard stock with matching pigments.
 * @param ends - Replaceable groups declared by the two actual end fabricators.
 * @returns Calibrated severe-contact effects shared across truck and bus skins. */
export function roadFinish(
  stock: readonly string[],
  paints: readonly string[],
  lenses: readonly string[],
  ends: readonly {
    sign: number;
    lamps: readonly string[];
    apron: string;
  }[],
): NonNullable<VehicleChassis["finishDamage"]> {
  const assemblies: NonNullable<VehicleChassis["finishDamage"]>["assemblies"][number][] = [];
  for (const { sign, lamps, apron } of ends) {
    const outward: MotionVec = [0, 0, sign];
    for (const root of lamps) {
      const parts = stock.filter((part) => within(part, root));
      if (parts.length) assemblies.push({ kind: "lamp", parts, outward, yield: 0.21, lenses });
    }
    const parts = stock.filter((part) => within(part, apron));
    if (parts.length) assemblies.push({ kind: "bumper", parts, outward, yield: 0.58 });
  }
  return { paint: { materials: paints, exposed: 0x747474, yield: 0.025 }, assemblies };
}

/** @param model - Original Models presentation. @param roadFrame - Centre-referenced
 * physical configuration. @returns An immutable data-only attachment, never a
 * chassis in the wrong coordinate system. Counterpart: centerRoadVehicle(). */
export function stagedRoadVehicle(model: GalleryModel, roadFrame: RoadFrame): GalleryModel {
  const capable = { ...model, roadFrame };
  return capable;
}
