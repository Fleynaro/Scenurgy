import { checkedGalleryValues, type AttachmentPort, type GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Controls, PropModel } from "../shared/contract";
import { CutList } from "../shared/stock";
import { droidType, symbol, substances, type DroidKind, type Role, type Finish } from "./identity";

/** Body-local origin on the completed floor, +Y up and +Z forward. This
 * is a placement frame. Only the separate sole contacts need real support. */
export function droidMount(kind: DroidKind): AttachmentPort {
  return {
    id: parseLocalId("deck", "/droids"),
    part: parseLocalId(kind, "/droids"),
    pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
    contract: parseSymbol("star-wars:hand.deckMount", "/droids"),
    version: 1,
    tolerance: 0.001,
    required: true,
  };
}

export type DroidStock = CutList<DroidKind, Role, Finish>;
type Field = readonly [number, number, number, number, string] | readonly [boolean, string];
type Rules = Readonly<Record<string, Field>>;
type Values<T extends Rules> = {
  readonly [K in keyof T]: T[K] extends readonly [boolean, string] ? boolean : number;
};
export interface DroidModel extends PropModel {
  readonly title: string;
  readonly description: string;
  readonly fields: readonly GalleryField[];
  readonly examples: readonly (readonly [string, string, Controls])[];
}
/** Each profile is drawn in metres at the documented reference height.
 * Scaling is deferred until the cut list so every sole, collider, pose
 * and pickup shares the same transform as its visual surface. Inputs
 * are default/min/max/step/label tuples or a default and checkbox label. */
export function model<const T extends Rules>(
  kind: DroidKind,
  title: string,
  description: string,
  height: number,
  rules: T,
  paint: Partial<Record<Finish, number>>,
  examples: DroidModel["examples"],
  draw: (d: DroidStock, p: Values<T>) => void,
): DroidModel {
  const fields: GalleryField[] = [],
    defaults: Record<string, number | boolean> = {};
  const field = (key: string, group: string, s: Field) => {
    defaults[key] = s[0];
    if (s.length === 2) fields.push({ kind: "toggle", group, key, label: s[1] });
    else fields.push({ kind: "range", group, key, min: s[1], max: s[2], step: s[3], label: s[4] });
  };
  field("height", "Scale", [
    height,
    Math.round(height * 78) / 100,
    Math.round(height * 121) / 100,
    0.01,
    "Height (m)",
  ]);
  field("breadth", "Scale", [1, 0.79, 1.24, 0.01, "Width multiplier"]);
  field("depth", "Scale", [1, 0.79, 1.24, 0.01, "Depth multiplier"]);
  for (const [k, r] of Object.entries(rules)) field(k, "Anatomy", r);
  for (const [k, rgb] of Object.entries(paint)) {
    defaults[k] = rgb;
    fields.push({
      kind: "range",
      group: "Finish",
      key: k,
      label: k + " colour",
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
    });
  }
  field("intensity", "Finish", [0.54, 0, 1, 0.01, "Optical emission"]);
  field("polish", "Finish", [0.48, 0, 1, 0.01, "Shell polish"]);
  field("wear", "Finish", [0.19, 0, 1, 0.01, "Surface wear"]);
  return {
    kind,
    title,
    description,
    fields,
    examples,
    settings(raw, fresh = false) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw TypeError("Invalid droid controls");
      return checkedGalleryValues({ fields }, fresh ? { ...defaults, ...raw } : raw) as Controls;
    },
    design(p) {
      const d = new CutList<DroidKind, Role, Finish>(
        kind,
        [Number(p.breadth), Number(p.height) / height, Number(p.depth)],
        { type: droidType, symbol, mount: droidMount, substances },
      );
      draw(d, p as Values<T>);
      return d;
    },
    finishes(p) {
      const palette: Record<string, GalleryFinish> = {};
      for (const k of Object.keys(paint) as Finish[]) {
        const material = substances[k],
          lit = material === "diffuser",
          gloss = material === "glass",
          metal = material === "alloy";
        const shell = metal || material === "paint";
        palette[symbol("finish." + k)] = {
          rgb: Number(p[k]),
          metallic: metal ? 0.52 : shell ? 0.18 : 0,
          roughness: gloss ? 0.12 : shell ? 0.64 - 0.4 * Number(p.polish) : lit ? 0.29 : 0.82,
          weathering: lit || gloss ? 0 : Number(p.wear),
          clearFinish: gloss ? 1 : shell ? Number(p.polish) : 0,
          ...(lit ? { emission: Number(p.intensity) } : {}),
        };
      }
      return palette;
    },
  };
}
