import type { FractureComponent, GalleryValues } from "@scenurgy/asset-sdk";
import * as cars from "../automobiles/materials";
import * as bikes from "../motorcycles/materials";
import * as trucks from "../trucks/materials";
import * as buses from "../buses/materials";
import * as trains from "../trains/materials";
import * as boats from "../ships/materials";
import { parameters as vessel } from "../ships/parameters";
import { finishID, stock } from "../aircraft/materials";
import { substance } from "../aircraft/surface";
import { parameters as aircraft } from "../aircraft/parameters";

export type Family =
  | "automobiles"
  | "motorcycles"
  | "trucks"
  | "buses"
  | "trains"
  | "aircraft"
  | "ships";
type Kind = NonNullable<FractureComponent["coreKind"]>;
/** @param coreKind - Shared material program, not a paint ID.
 * @param coreColor - Newly exposed pigment, sRGB. @param toughness - Relative
 * resistance. @param thickness - Local gauge in metres before model scaling.
 * @param roughness - Edge breakup. @param dent - Permanent visual compliance.
 * @returns Art-directed values, not structural engineering coefficients. */
function sample(
  coreKind: Kind,
  coreColor: NonNullable<FractureComponent["coreColor"]>,
  toughness: number,
  thickness: number,
  roughness: number,
  dent: number,
) {
  return { coreKind, coreColor, toughness, thickness, roughness, dent };
}

// Keep high-priority substrates first: when a painted panel and the lamp in
// it share a semantic ID, the panel retains that address. Only the secondary
// e.g. glass is given an additional, damage-local range owner.
export const stockByGrade = {
  spar: sample("metal", [0.35, 0.36, 0.38], 0.86, 0.082, 0.44, 0.23),
  panel: sample("metal", [0.47, 0.49, 0.5], 0.48, 0.023, 0.62, 0.89),
  timber: sample("wood", [0.64, 0.46, 0.3], 0.56, 0.052, 0.91, 0.08),
  composite: sample("polymer", [0.22, 0.23, 0.25], 0.57, 0.023, 0.84, 0.31),
  moulding: sample("polymer", [0.25, 0.24, 0.23], 0.35, 0.017, 0.72, 0.59),
  mineral: sample("masonry", [0.52, 0.46, 0.39], 0.66, 0.066, 0.98, 0),
  tread: sample("polymer", [0.14, 0.14, 0.15], 0.59, 0.03, 0.83, 0.2),
  cushion: sample("polymer", [0.64, 0.57, 0.43], 0.25, 0.047, 0.82, 0.45),
  weave: sample("polymer", [0.47, 0.42, 0.34], 0.17, 0.004, 0.98, 0.16),
  screen: sample("glass", [0.51, 0.63, 0.69], 0.39, 0.009, 0.43, 0.24),
  pane: sample("glass", [0.71, 0.84, 0.86], 0.105, 0.006, 0.98, 0),
  lens: sample("glass", [0.68, 0.72, 0.72], 0.16, 0.004, 0.88, 0),
};
export type Grade = keyof typeof stockByGrade;
export const priorities = Object.keys(stockByGrade) as Grade[];

/** @param role - Original finish key. @param material - Physical stock
 * used by the provider to create its optical slot. @returns Local response
 * independent of assigned RGB, palette, opacity, preset name and era. */
function grade(role: string, material: string): Grade {
  switch (material.toLowerCase()) {
    case "metal":
    case "steel":
    case "alloy":
    case "brass":
    case "oxide":
    case "enamel":
      return /^(frame|gear|disc|steel|spar|fork|rim|hub|rotor|caliper|brake|engine|bottom)$/.test(
        role,
      )
        ? "spar"
        : "panel";
    case "wood":
    case "teak":
    case "oak":
      return "timber";
    case "composite":
    case "carbon":
      return "composite";
    case "polymer":
    case "vinyl":
      return "moulding";
    case "rubber":
    case "sealant":
      return "tread";
    case "mineral":
    case "soil":
      return "mineral";
    case "fabric":
    case "leather":
    case "hemp":
    case "canvas":
    case "paper":
    case "textile":
      return role === "seat" || role === "saddle" ? "cushion" : "weave";
    case "glass":
      return role === "glass" ? "pane" : "lens";
    case "lens":
      return "lens";
    case "polycarbonate":
      return "screen";
    default:
      throw Error("Missing vehicle damage stock: " + material);
  }
}

/** @param finish - Existing provider vocabulary. @param resolve - Optional
 * stock overrides, e.g. a wooden hull or a fabric wing. @returns A tiny,
 * bounded lookup indexed by exact material keys (not draw names). */
function catalogue<R extends string>(
  finish: { substance: Readonly<Record<R, string>>; finishID: (key: R) => string },
  resolve: (role: R) => string = (role) => finish.substance[role],
) {
  const grades = new Map<string, Grade>();
  for (const key of Object.keys(finish.substance) as R[])
    grades.set(finish.finishID(key), grade(key, resolve(key)));
  return grades;
}

/** @param family - Provider family. @param controls - Checked display pins.
 * @returns The actual substrate table. Reuse construction resolvers without
 * turning a display option into a new signed World parameter. */
export function vehicleStock(family: Family, controls: GalleryValues) {
  const shape = { ...controls };
  delete shape.seed;
  delete shape.lod;
  switch (family) {
    case "automobiles":
      return catalogue(cars);
    case "motorcycles":
      return catalogue(bikes);
    case "buses":
      return catalogue(buses);
    case "trucks":
      return catalogue(trucks);
    case "trains":
      return catalogue(trains);
    case "ships": {
      const p = vessel(shape);
      return catalogue(boats, (role) => boats.stock(p, role));
    }
    case "aircraft": {
      const p = aircraft(shape);
      return catalogue({ substance, finishID }, (role) => stock(p, role));
    }
  }
}
