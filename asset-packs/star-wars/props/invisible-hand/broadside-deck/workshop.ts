import {
  checkedGalleryValues,
  type GalleryField,
  type GalleryGeometryQuality as Quality,
  type AssetConstruction,
  type AssetPart,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseSymbol, parseLocalId, type Vec3 } from "@scenurgy/contracts";
import type { Controls, PropModel } from "../../shared/contract";
import type { Profile } from "../../shared/profiles";
import { CutList } from "../../shared/stock";
import { mark, pigments, propType, type Feature, type Dye, type BroadsideKind } from "./identity";

const local = (s: string) => parseLocalId(s, "/deck-art");
const unit: LocalPose["rotation"] = [0, 0, 0, 1];
const zero: Vec3 = [0, 0, 0];
const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const q = Math.SQRT1_2;
const left: LocalPose["rotation"] = [0, -q, 0, q],
  right: LocalPose["rotation"] = [0, q, 0, q];
const above: LocalPose["rotation"] = [-q, 0, 0, q];

/** A surface datum on the back of the curved casing, not the centre of a box.
 * Keep the crest and the curved light strip independent: neither knows the
 * room's ceiling height. The host reads both actual sockets before installing. */
export const ornamentSeat: Vec3 = [3.88, 3.18, 0];
export function propMount(kind: BroadsideKind): AttachmentPort {
  const trim = kind === "festoon";
  return {
    id: local(trim ? "start" : "deck"),
    part: local(kind),
    contract: trim ? mark("ornamentSeat") : parseSymbol("star-wars:hand.deckMount", "/deck-art"),
    version: 1,
    tolerance: 0.0001,
    required: true,
    pose: { position: zero, rotation: trim ? left : unit },
  };
}

/** CutList already owns batch counting, surface identity, tessellation and
 * conservative static proxies. This extension adds stable subassemblies and
 * measured, part-relative seating frames to the otherwise flat cut list. */
export class Decor extends CutList<BroadsideKind, Feature, Dye> {
  private readonly centres = new Map<string, AssetPart>();
  private readonly extras: AttachmentPort[] = [];
  constructor(
    kind: BroadsideKind,
    readonly quality?: Quality,
  ) {
    super(
      kind,
      [1, 1, 1],
      {
        type: propType,
        mount: propMount,
        symbol: mark,
        substances: pigments,
      },
      quality !== undefined,
    );
  }
  /** @param standard - Native number of subdivisions.
   * @param high - Curvature budget at close range.
   * @param ultra - Upper bound for the largest intended on-screen view.
   * @returns A sample count divisible by four, preserving cardinal points. */
  samples(standard: number, high: number, ultra: number) {
    switch (this.quality) {
      case "eco":
        return Math.max(8, Math.ceil(standard / 8) * 4);
      case "high":
        return high;
      case "ultra":
        return ultra;
      default:
        return standard;
    }
  }
  /** @param owner - Existing finish/semantic identity. @param profiles - Near
   * surface treatments. These have no independent slots, joints or support. */
  relief(owner: string, ...profiles: readonly Profile[]) {
    this.inlay(owner, ...profiles);
  }
  /** Features with small projected sizes are never allocated on cheap tiers. */
  get detailed() {
    return this.quality === "high" || this.quality === "ultra";
  }
  /** Group a repeated detail by local datum; positions use metres. */
  group(name: string, type: Feature, position: Vec3 = zero) {
    const id = local(this.kind + "." + name);
    this.centres.set(id, {
      id,
      parent: local(this.kind),
      pose: { position, rotation: unit },
      type: mark("part." + type),
    });
  }
  /** Optional art sockets lie on the actual exposed faces in source coordinates. */
  seat(top?: Vec3) {
    const pos = top ?? ornamentSeat;
    this.extras.push({
      ...propMount(this.kind),
      id: local(top ? "top" : "ornament"),
      contract: top ? parseSymbol("star-wars:main.crane-seat", "/deck-art") : mark("ornamentSeat"),
      pose: { position: pos, rotation: top ? above : right },
    });
  }
  override describe(): AssetConstruction {
    const base = super.describe(),
      attachments = [...base.attachments, ...this.extras];
    const parts: AssetPart[] = [
      ...base.parts.slice(0, 1),
      ...this.centres.values(),
      ...base.parts.slice(1).map((p) => {
        const parent = this.centres.get(p.id.slice(0, p.id.lastIndexOf(".")));
        return parent
          ? {
              ...p,
              parent: parent.id,
              pose: { ...p.pose, position: subtract(p.pose.position, parent.pose.position) },
            }
          : p;
      }),
    ];
    const supports = base.supports.slice();
    const top = attachments.find((p) => p.id === "top");
    if (top)
      supports.push({ ...top, id: local("top.load"), mode: "requiresSupport", loadNewtons: 480 });
    const ports = [...attachments, ...supports].map((p) => p.id);
    const size = Math.max(...subtract(base.bounds.max, base.bounds.min));
    return {
      ...base,
      parts,
      attachments,
      supports,
      lods: base.lods.map((l) => ({
        ...l,
        ports,
        deviation: size * ([0, 0.055, 0.17][l.level] ?? 0),
      })),
    };
  }
}

/** Numeric channels are [initial, lower, upper, pitch, label]. Colours are
 * packed sRGB. No preset or style name reaches the shape algorithm. */
type Rule = readonly [number, number, number, number, string] | readonly [boolean, string];
type Table = Readonly<Record<string, Rule>>;
type Values<T extends Table> = {
  readonly [P in keyof T]: T[P] extends readonly [boolean, string] ? boolean : number;
};
type Example = readonly [string, string, Controls];
export interface ScenicModel extends PropModel {
  readonly inspect: (p: Controls, tier: Quality) => Decor;
  readonly kind: BroadsideKind;
  readonly name: string;
  readonly description: string;
  readonly fields: readonly GalleryField[];
  readonly presets: readonly Example[];
}
export function workshop<const T extends Table>(
  kind: BroadsideKind,
  name: string,
  description: string,
  rules: T,
  palette: Partial<Record<Dye, number>>,
  presets: readonly Example[],
  write: (d: Decor, p: Values<T>) => void,
): ScenicModel {
  const fields: GalleryField[] = [],
    defaults: Record<string, boolean | number> = {};
  for (const [key, r] of Object.entries(rules)) {
    defaults[key] = r[0];
    fields.push(
      r.length === 2
        ? { kind: "toggle", group: "Profile", key, label: r[1] }
        : { kind: "range", group: "Profile", key, min: r[1], max: r[2], step: r[3], label: r[4] },
    );
  }
  for (const [key, rgb] of Object.entries(palette)) {
    defaults[key] = rgb;
    fields.push({
      key,
      kind: "range",
      group: "Coatings",
      label: key + " colour",
      display: "color",
      min: 0,
      max: 0xffffff,
      step: 1,
    });
  }
  for (const [key, label, v, max] of [
    ["glow", "Lens brightness", 1.26, 2.4],
    ["wear", "Worn paint", 0.43, 1],
    ["gloss", "Steel polish", 0.59, 1],
    ["fill", "Metal reflectance", 0.21, 0.65],
  ] as const) {
    defaults[key] = v;
    fields.push({ key, kind: "range", group: "Coatings", label, min: 0, max, step: 0.01 });
  }
  return {
    kind,
    name,
    description,
    fields,
    presets,
    settings(raw, fresh = false) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw TypeError("Invalid deck fitting settings");
      return checkedGalleryValues({ fields }, fresh ? { ...defaults, ...raw } : raw) as Controls;
    },
    inspect(p, tier) {
      const d = new Decor(kind, tier);
      write(d, p as Values<T>);
      return d;
    },
    design(p) {
      const d = new Decor(kind);
      write(d, p as Values<T>);
      return d;
    },
    finishes(p) {
      const out: Record<string, GalleryFinish> = {};
      for (const key of Object.keys(palette) as Dye[]) {
        const metal = pigments[key] === "steel" || key === "brass",
          lens = pigments[key] === "lens";
        out[mark("finish." + key)] = {
          rgb: Number(p[key]),
          metallic: metal ? 0.48 * (1 + Number(p.fill)) : 0.13,
          roughness: metal ? 0.81 - 0.54 * Number(p.gloss) : lens ? 0.26 : 0.66,
          emission: lens ? Number(p.glow) : 0,
          weathering: lens ? 0 : Number(p.wear),
          clearFinish: metal ? 0.65 * Number(p.gloss) : 0,
        };
      }
      return out;
    },
  };
}

/** @param model - Installed cut list; its original recipe and the assembly
 * renderer never receive this wrapper. @returns A Gallery projection with
 * one stable Near ceiling across *all* display tiers. The requested quality
 * reaches only build, not the physical or semantic preparation. No other LOD
 * incurs close-up cost; the SDK still verifies owner ranges and actual bytes. */
export function inspectionModel(model: ScenicModel): PropModel {
  return {
    ...model,
    design(p) {
      const original = model.design(p);
      return {
        describe() {
          const construction = original.describe();
          return {
            ...construction,
            lods: construction.lods.map((lod) =>
              lod.level === 0 ? { ...lod, maxTriangles: 50_000, maxBytes: 50_000 * 78 } : lod,
            ),
          };
        },
        build(level, signal, quality) {
          if (level !== 0 || !quality) return original.build(level, signal);
          signal?.throwIfAborted();
          return model.inspect(p, quality).build(level, signal);
        },
      };
    },
  };
}
