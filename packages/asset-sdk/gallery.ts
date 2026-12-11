/** Plain editor inputs. Strings are option IDs. Seeds are bounded integers. */
export type GalleryValues = Readonly<Record<string, string | number | boolean>>;
interface Field {
  readonly key: string;
  readonly label: string;
  readonly help?: string;
  readonly group?: string;
}
export type GalleryField = Field &
  (
    | {
        readonly kind: "range";
        readonly min: number;
        readonly max: number;
        readonly step: number;
        readonly unit?: string;
      }
    | {
        readonly kind: "select";
        readonly options: readonly { readonly value: string; readonly label: string }[];
      }
    | { readonly kind: "toggle" }
  );
export interface GalleryPreset {
  readonly name: string;
  readonly description: string;
  /** Every example is a complete reproducible set of controls. First is card default. */
  readonly values: GalleryValues;
}
export interface GalleryBuilder {
  /** Unique within a pack. Use lowercase letters, digits and hyphens. */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly tags: readonly string[];
  /** Expensive constructions require an explicit request for their turntable. */
  readonly heavy?: boolean;
  /** Highlight a representative object on a pack's first row. Does not override heavy loading. */
  readonly featured?: boolean;
  readonly fields: readonly GalleryField[];
  readonly presets: readonly GalleryPreset[];
  /** @param values - Complete validated controls. @returns Local geometry, never a World write. */
  build(values: GalleryValues): GalleryModel | Promise<GalleryModel>;
}
/** Right-handed XYZ metres, Y up, CCW. Each draw exposes the actual part and finish. */
export interface GalleryMesh {
  readonly part: string;
  readonly material: string;
  /** sRGB components in [0,1]. */
  readonly color: readonly [number, number, number];
  readonly positions: Float32Array;
  readonly normals?: Float32Array;
  /** Per-vertex linear RGBA, if emitted by the builder. */
  readonly colors?: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly roughness?: number;
  readonly metallic?: number;
  /** Strength of local metre-scale panel wear in the PBR inspector, from 0 to 1. */
  readonly weathering?: number;
  /** Positive frequency multiplier for object-space wear. One keeps the original metre pitch. */
  readonly weatheringScale?: number;
  /** Nonnegative self-light multiplier of linear base color, zero for ordinary stock. */
  readonly emission?: number;
  readonly opacity?: number;
}
export interface GalleryModel {
  readonly meshes: readonly GalleryMesh[];
  /** Additional measured or declared information, e.g. ports, collision counts and LOD. */
  readonly facts?: Readonly<Record<string, string | number>>;
}
