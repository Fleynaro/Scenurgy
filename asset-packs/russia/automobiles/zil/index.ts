import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import {
  Truck,
  Pen,
  chassis,
  construction,
  trucksManifest,
} from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import { roadFabricator, vehicleKey } from "../provider";
import { decodeZil, zilFields, type ZilParameters } from "./parameters";
import { drawing } from "./plan";
import { cab } from "./cab";
import { nose } from "./nose";
import { face } from "./face";
import { interior } from "./interior";
import { equipment } from "./equipment";
export { decodeZil, zilFields, type ZilParameters };

/** @param p - Validated module settings. @param seed - Registration serial.
 * @returns One rigid unit, with no dependency on a trailer or named preset. */
function assemble(p: ZilParameters, seed: number) {
  const a = drawing(p);
  const t = new Truck(a.common, a.d, seed);
  chassis(t);
  cab(t, a);
  nose(t, a);
  face(t, a, seed);
  interior(t, a);
  equipment(t, a);
  return t;
}

/** @param id - Truck family symbol. @returns Corresponding regional symbol. */
export const localTruck = (id: string) => vehicleKey("truck." + id.slice(id.indexOf(":") + 1));

/** @param t - Short-lived owner of fabrication closures.
 * @returns Only data, with no duplicate runtime symbols from another package. */
function survey(t: Truck): AssetConstruction {
  const raw = construction([t]);
  return {
    ...raw,
    parts: raw.parts.map((q) => ({ ...q, type: localTruck(q.type) })),
    slots: raw.slots.map((q) => ({
      ...q,
      substance: localTruck(q.substance),
      appearance: localTruck(q.appearance),
    })),
    supports: raw.supports.map((q) => ({ ...q, contract: localTruck(q.contract) })),
    attachments: raw.attachments.map((q) => ({ ...q, contract: localTruck(q.contract) })),
    fracture: { kind: "none", reason: localTruck("rigidBodywork") },
    lods: raw.lods.map((l) => {
      const maxTriangles = l.level === 0 ? 100000 : l.level === 1 ? 40000 : 16000;
      return { ...l, maxTriangles, maxBytes: maxTriangles * 84 };
    }),
  };
}
const zil = roadFabricator(
  "zil",
  "ZilTruck",
  zilFields.length,
  decodeZil,
  assemble,
  survey,
  (t, input, signal) =>
    new Pen(input.level, input.geometryQuality).render([t], signal, input.budget),
);
export const ZilBuilder = zil.Builder;
export type ZilBuilder = InstanceType<typeof ZilBuilder>;
export const linkZil = zil.link;
export const zilSymbols: readonly SymbolDefinition[] = [
  ...zil.symbols,
  ...trucksManifest.symbols.flatMap((s): SymbolDefinition[] =>
    s.kind === "type" || s.kind === "value"
      ? [{ id: localTruck(s.id), kind: s.kind, label: s.label }]
      : [],
  ),
];
