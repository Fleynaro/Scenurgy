import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { equipment } from "../equipment";
const { metal, trim, gear, interior, bays, drive } = equipment;
const schema = { ...metal, ...trim, ...gear, ...interior, ...bays, ...drive };
export type VazParameters = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export const vazFields: readonly GalleryField[] = Object.entries({
  "Paint and glass": metal,
  "Body fittings": trim,
  "Wheels and stance": gear,
  "Cockpit and seats": interior,
  "Engine and boot": bays,
  "Test drive": drive,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof VazParameters]>(pins).map(([key, { initial, ...f }]) => ({
    ...f,
    key,
    group,
    help:
      "Default: " +
      ("display" in f ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const base = Object.fromEntries(Object.entries(schema).map(([key, f]) => [key, f.initial]));
/** @param source - Either sparse SDK input or full editor settings without seed/LOD.
 * @returns Checked primitive values on the same numeric grid as Models. */
export function decodeVaz2105(source: unknown): VazParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/vaz2105", "Expected saloon controls");
  return Object.freeze(
    checkedGalleryValues({ fields: vazFields }, { ...base, ...source }),
  ) as VazParameters;
}
