import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import {
  decodeTieParameters,
  tieDefaults,
  tieFields,
  type TieControls,
  type TieParameters,
} from "../../shared/tie/parameters";

export const bomberDesign = starKey("tie-sa-v1");
export const bomberProvider = starKey("tieBomber");

/** Physical dimensions in metres. Counts and percentages are encoded as
 * integers so a detached recipe and the inspector admit identical controls. */
const dimension = (
  label: string,
  value: number,
  min: number,
  max: number,
  step = 0.01,
  unit = "m",
) => ({
  label,
  value,
  min,
  max,
  step,
  unit,
  kind: "range" as const,
});
const percent = (label: string, value: number, min: number, max: number) =>
  dimension(label, value, min, max, 1, "%");
const count = (label: string, value: number, min: number, max: number) =>
  dimension(label, value, min, max, 1, "");
const toggle = (label: string, value: boolean) => ({ label, value, kind: "toggle" as const });

/** These fields describe changes to a single family of surfaces. No colour,
 * finish or preset can turn the second cap into another cockpit. The fold is
 * a fraction of the available pylon run, so editing radius or gap separately
 * never drives the array through the casing. */
const extras = {
  gap: dimension("Separation between skins", 0.43, 0.31, 0.96),
  barrel: percent("Second cylinder / crew diameter", 101, 88, 112),
  extension: dimension("Hull aft extension", 1.96, 1.28, 3.35),
  offset: dimension("Second pod nose offset", 0.06, -0.25, 0.36),
  crown: percent("Dome depth / second cylinder radius", 54, 33, 72),
  recess: percent("Centre recess / dome radius", 25, 17, 32),
  vents: count("Radial grille count", 8, 5, 12),
  blades: count("Slats per grille", 8, 3, 12),
  clasps: toggle("Paired centre clasps", true),
  strips: count("Longitudinal casings", 12, 8, 18),
  bands: count("Aft bands per barrel", 3, 1, 5),
  spine: count("Bridge ridges", 7, 0, 12),
  chin: toggle("Ventral fairing", true),
  drop: dimension("Ventral fairing depth", 0.49, 0.22, 0.62),
  centreBand: dimension("Straight section height", 1.43, 1.36, 1.88),
  upperFold: percent("Upper return / pylon run", 93, 10, 98),
  lowerFold: percent("Lower return / pylon run", 93, 10, 98),
  ribStation: percent("Chord divider from aft", 58, 27, 73),
  sweep: dimension("Tip aft sweep", 0.12, -0.45, 0.63),
  shoulder: percent("Hub along aft cylinder", 39, 27, 62),
};
type Additions = { readonly [K in keyof typeof extras]: (typeof extras)[K]["value"] };
export type BomberControls = TieControls & Additions;
export type BomberParameters = TieParameters & Additions;
const additionalKeys = Object.keys(extras) as (keyof Additions)[];
/** Panel thickness, solar finish, supports, canopy and all interior dimensions
 * retain their TIE editor contracts; only this hull's reference values differ. */
export const bomberDefaults: BomberControls = {
  ...tieDefaults,
  height: 4.82,
  chord: 5.72,
  span: 5.8,
  taper: 82,
  hub: 0.56,
  spar: 0.28,
  channels: 27,
  port: 0.77,
  centre: 0.31,
  opacity: 68,
  strut: 0.048,
  rim: 0.19,
  edgeColor: 0xa3acb6,
  hullColor: 0xb5bbc4,
  metalColor: 0x717a89,
  panelColor: 0x17191e,
  wear: 34,
  ...(Object.fromEntries(additionalKeys.map((k) => [k, extras[k].value])) as Additions),
};
export const bomberFields: readonly GalleryField[] = [
  ...additionalKeys.map((key) => {
    const { value, ...control } = extras[key];
    void value;
    return {
      key,
      ...control,
      group: ["centreBand", "upperFold", "lowerFold", "ribStation", "sweep", "shoulder"].includes(
        key,
      )
        ? "Bent arrays"
        : "Twin cylinders",
    };
  }),
  ...tieFields.map((f) =>
    f.key === "height" && f.kind === "range"
      ? { ...f, min: 4.6, max: 7 }
      : f.key === "span"
        ? { ...f, label: "Hub spacing minus pod pitch" }
        : f.key === "spoke"
          ? { ...f, label: "Collector divider width" }
          : f,
  ),
];

/** @param raw - User patch or complete sealed controls. @returns A detached,
 * strictly checked assignment. Validate shared parameters in the family
 * decoder, not by copying the bounds of its ~45 controls into this builder. */
export function decodeBomberParameters(raw: unknown): BomberParameters {
  const reject = (key: string): never => {
    throw new ContractFault("InvalidRequirement", "/tie-bomber/" + key, "Invalid TIE/sa control");
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return reject("");
  const patch = raw as Record<string, unknown>,
    base: Record<string, unknown> = {},
    values: Record<string, boolean | number> = {};
  for (const key of Object.keys(patch))
    if (key !== "design" && !Object.hasOwn(bomberDefaults, key)) reject(key);
  for (const key of Object.keys(tieDefaults) as (keyof TieControls)[])
    base[key] = Object.hasOwn(patch, key) ? patch[key] : bomberDefaults[key];
  if (Object.hasOwn(patch, "design")) base.design = patch.design;
  const p = decodeTieParameters(base, bomberDesign);
  // The ventral fitting must stay clear of the deck even with maximum radius.
  if (p.height < 4.6 || p.height > 7) reject("height");
  for (const k of additionalKeys) {
    const d = extras[k],
      v = Object.hasOwn(patch, k) ? patch[k] : d.value;
    if (d.kind === "toggle") {
      if (typeof v !== "boolean") return reject(k);
    } else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < d.min ||
      v > d.max ||
      (d.step === 1 && !Number.isInteger(v))
    )
      return reject(k);
    values[k] = v;
  }
  return { ...p, ...(values as Additions) };
}

/** @param p - Admitted controls. @returns The one shared XYZ frame for the
 * saddle, casings, cap and folded arrays. As in the fighter, the pilot axis
 * stays X=0 and the forward window looks along +Z. */
export function stations(p: BomberControls) {
  const r = p.radius,
    q = (r * p.barrel) / 100,
    pitch = r + q + p.gap,
    cy = p.height / 2;
  const end = -r - p.extension,
    nose = p.offset + r * 0.9,
    shoulder = nose - (q * p.crown) / 100;
  const hubZ = (-p.extension * p.shoulder) / 100;
  return { r, q, pitch, cy, end, nose, shoulder, hubZ };
}
