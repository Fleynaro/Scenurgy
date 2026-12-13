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

// Reuse existing registered appearance slots, rather than silently changing
// an old catalog digest to introduce a second alloy or diffuser. The stock
// itself still owns its droid role, substrate, occurrence and optical response.
const additional = {
  shellPaint: ["hand.finish.trim", "alloy"],
  capPaint: ["eta2-coat.accent", "paint"],
  crownPaint: ["eta2-coat.mark", "paint"],
  enamel: ["eta2-coat.enamel", "paint"],
  canopy: ["eta2-coat.glaze", "glass"],
  beacon: ["hand.finish.lamp", "diffuser"],
} as const;
type ExtraPaint = keyof typeof additional;
export type DroidFinish = Finish | ExtraPaint;
export type DroidStock = CutList<DroidKind, Role, DroidFinish>;
const coat = new Map(
  Object.entries(additional).map(([key, [id]]) => [
    "finish." + key,
    parseSymbol("star-wars:" + id, "/droids"),
  ]),
);
const materialTable = {
  ...substances,
  ...Object.fromEntries(Object.entries(additional).map(([k, [, material]]) => [k, material])),
} as Record<DroidFinish, string>;
const resolve = (key: string) => coat.get(key) ?? symbol(key);
type Field = readonly [number, number, number, number, string] | readonly [boolean, string];
type Rules = Readonly<Record<string, Field>>;
export type Values<T extends Rules> = {
  readonly [K in keyof T]: T[K] extends readonly [boolean, string] ? boolean : number;
};
export interface DroidModel extends PropModel {
  /** Original codec for the installed operation, including retained editions. */
  readonly pinnedSettings: PropModel["settings"];
  readonly title: string;
  readonly description: string;
  readonly fields: readonly GalleryField[];
  readonly examples: readonly (readonly [string, string, Controls])[];
}
/** Each profile is drawn in metres at the documented reference height.
 * Scaling is deferred until the cut list so every sole, collider, pose
 * and pickup shares the same transform as its visual surface. Inputs
 * are default/min/max/step/label tuples or a default and checkbox label. */
export function model<const T extends Rules, const E extends Rules = Record<never, never>>(
  kind: DroidKind,
  title: string,
  description: string,
  height: number,
  rules: T,
  paint: Partial<Record<Finish, number>>,
  examples: DroidModel["examples"],
  draw: (d: DroidStock, p: Values<T>, extension: Values<E> | undefined) => void,
  extension?: { readonly rules: E; readonly paint: Record<ExtraPaint, number> },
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
  const pigment = (k: string, rgb: number) => {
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
  };
  for (const [k, rgb] of Object.entries(paint)) pigment(k, rgb);
  field("intensity", "Finish", [0.54, 0, 1, 0.01, "Optical emission"]);
  field("polish", "Finish", [0.48, 0, 1, 0.01, "Shell polish"]);
  field("wear", "Finish", [0.19, 0, 1, 0.01, "Surface wear"]);
  // Freeze the installation's exact field set and iteration order. A partial
  // in-pack edit such as { headTurn: 30 } must reproduce the old geometry
  // byte-for-byte; any new field explicitly requests the richer workshop.
  const pins = fields.slice(),
    original = { ...defaults };
  if (extension) {
    for (const [k, r] of Object.entries(extension.rules)) field(k, "Refinement", r);
    for (const [k, rgb] of Object.entries(extension.paint)) pigment(k, rgb);
  }
  const keys = fields.slice(pins.length).map((f) => f.key);
  const edited = (raw: object) => keys.some((k) => Object.hasOwn(raw, k));
  const parse = (raw: unknown, fresh: boolean, workshop: boolean) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw TypeError("Invalid droid controls");
    const extra = workshop && edited(raw);
    return checkedGalleryValues(
      { fields: extra ? fields : pins },
      fresh ? { ...(extra ? defaults : original), ...raw } : raw,
    ) as Controls;
  };
  return {
    kind,
    title,
    description,
    fields,
    examples,
    pinnedSettings: (raw, fresh = false) => parse(raw, fresh, false),
    settings: (raw, fresh = false) => parse(raw, fresh, true),
    design(p) {
      const d = new CutList<DroidKind, Role, DroidFinish>(
        kind,
        [Number(p.breadth), Number(p.height) / height, Number(p.depth)],
        { type: droidType, symbol: resolve, mount: droidMount, substances: materialTable },
      );
      draw(d, p as Values<T>, edited(p) ? (p as Values<E>) : undefined);
      return d;
    },
    finishes(p) {
      const palette: Record<string, GalleryFinish> = {};
      const active = extension && edited(p) ? { ...paint, ...extension.paint } : paint;
      for (const k of Object.keys(active) as DroidFinish[]) {
        const material = materialTable[k],
          lit = material === "diffuser",
          gloss = material === "glass",
          metal = material === "alloy";
        const shell = metal || material === "paint";
        palette[resolve("finish." + k)] = {
          rgb: Number(p[k]),
          metallic: metal ? 0.52 : shell ? 0.18 : 0,
          roughness: gloss ? 0.12 : shell ? 0.64 - 0.4 * Number(p.polish) : lit ? 0.29 : 0.82,
          weathering: lit || gloss ? 0 : Number(p.wear),
          clearFinish: gloss ? 1 : shell ? Number(p.polish) : 0,
          ...(lit ? { emission: Number(p.intensity) } : {}),
          ...(k === "canopy" ? { opacity: 1 - Number(p.transmission) } : {}),
        };
      }
      return palette;
    },
  };
}
