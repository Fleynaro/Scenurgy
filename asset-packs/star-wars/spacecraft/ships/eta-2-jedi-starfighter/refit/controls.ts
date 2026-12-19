import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault, type SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../../cruiser/identity";
import { decodeEta2Parameters, type Eta2Controls } from "../parameters";

/** Scope the replacement to Models: a retained Invisible Hand or an archived World
 * keeps its original design, installation hash, recipe codec and byte stream. */
export const actisDesign = starKey("eta2-actis-v2"),
  actisProvider = starKey("eta2Inspection"),
  seatPort = starKey("actis.seat"),
  eyePort = starKey("actis.eye"),
  entryPort = starKey("actis.entry");
const settings = [starKey("galaxy")],
  type = starKey("Starfighter");
export const inspectionSymbols: readonly SymbolDefinition[] = [
  {
    id: actisDesign,
    kind: "design",
    label: "Eta-2 Actis-class light interceptor · refit",
    design: { type, edition: "v2" },
    settings,
  },
  { id: actisProvider, kind: "provider", label: "Eta-2 inspection", outputs: [type], settings },
  { id: seatPort, kind: "value", label: "Eta-2 pilot cushion", settings },
  { id: eyePort, kind: "value", label: "Eta-2 pilot eye", settings },
  { id: entryPort, kind: "value", label: "Eta-2 open hatch", settings },
];

const controls = {
  seatRibs: ["Backrest bolsters", 8, 3, 12, ""],
  seatSlide: ["Seat travel", 0, -35, 55, "mm"],
  gripSpacing: ["Grip separation", 482, 424, 520, "mm"],
  struts: ["Radiator ribs per leaf", 2, 1, 4, ""],
  taper: ["Leaf tip taper", 65, 35, 99, "%"],
} as const;
export type Refinement = { readonly [K in keyof typeof controls]: number } & {
  readonly collar: boolean;
  readonly replacementDeck?: true;
};
export type ActisParameters = Eta2Controls & Refinement & { readonly design: typeof actisDesign };
const keys = Object.keys(controls) as (keyof typeof controls)[];
export const defaults = Object.fromEntries(keys.map((key) => [key, controls[key][1]])) as Record<keyof typeof controls, number>;
export const fields: readonly GalleryField[] = keys.map((key) => {
  const [label, , min, max, unit] = controls[key];
  const deck = key !== "struts" && key !== "taper";
  return {
    key,
    label,
    kind: "range",
    min,
    max,
    unit,
    step: 1,
    group: deck ? "Flight deck" : "Hardware",
    ...(deck ? { visibleWhen: [{ upholstery: [true] }] } : {}),
  };
});

/** @param raw - Partial inspector request or the complete recipe on replay.
 * @returns A bounded v2 airframe. The attached droid is admitted separately:
 * changing the resident never inserts child choices into the parent's codec. */
export function decodeActis(raw: unknown): ActisParameters {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new ContractFault("InvalidRequirement", "/actis", "Expected Eta-2 controls");
  const body: Record<string, unknown> = { ...raw };
  if (Object.hasOwn(body, "design") && body.design !== actisDesign)
    throw new ContractFault("InvalidRequirement", "/actis/design", "Wrong Eta-2 edition");
  delete body.design;
  const replacementDeck=Object.hasOwn(body,"replacementDeck");
  if(replacementDeck && body.replacementDeck!==true)throw new ContractFault("InvalidRequirement","/actis/replacementDeck","Expected an installed replacement");
  delete body.replacementDeck;
  const fit = { ...defaults };
  const collar = Object.hasOwn(body, "collar") ? body.collar : false;
  if (typeof collar !== "boolean" || (collar && body.cover !== false))
    throw new ContractFault(
      "InvalidRequirement",
      "/actis/collar",
      "A shutter and a collar cannot overlap",
    );
  delete body.collar;
  for (const key of keys) {
    if (!Object.hasOwn(body, key)) continue;
    const v = body[key],
      [, , min, max] = controls[key];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
      throw new ContractFault("InvalidRequirement", "/actis/" + key, "Out of range");
    fit[key] = v;
  }
  const base = Object.fromEntries(
    Object.entries(body).filter(([key]) => !Object.hasOwn(controls, key)),
  );
  return { ...decodeEta2Parameters(base), ...fit, collar, ...(replacementDeck ? {replacementDeck:true as const} : {}), design: actisDesign };
}
