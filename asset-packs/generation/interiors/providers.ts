import { checkedGalleryValues, type GalleryBuilder, type GalleryValues } from "@scenurgy/asset-sdk";
import furniture from "@scenurgy/furniture-pack/gallery";
import home from "@scenurgy/indoor-props-pack/home";
import technical from "@scenurgy/indoor-props-pack/technical";
import joinery from "@scenurgy/interior-pack/gallery";
import type { Context, Provider, ResolveRequest, Values } from "../contracts";
import { dice } from "../core";
import { assetResult } from "../resolver/assets";

// A card here is the published scalar codec plus the actual SDK construction
// entry point, never a screenshot or a scene recipe. Aliases name capabilities,
// not choices made by placement. Multiple providers may expose a class.
const aliases: ReadonlyMap<string, readonly string[]> = new Map([
  ["spindle-chair", ["chair"]],
  ["joinery-chair", ["chair"]],
  ["joinery-table", ["table"]],
  ["leaf-table", ["table"]],
  ["pedestal-table", ["table"]],
  ["sectional", ["sofa"]],
  ["hall-bench", ["indoor-bench"]],
  ["bookcase", ["bookshelf"]],
  ["writing-desk", ["desk"]],
  ["milking-stool", ["stool"]],
  ["bar-stool", ["stool"]],
  ["potted-plant", ["potted-flower"]],
]);

// These require a wall, ceiling, rail or fabric suspension host. A free-standing
// substitute would satisfy a label but not a real mounting requirement.
const hanging = new Set([
  "wall-sconce",
  "pendant-light",
  "wall-shelf",
  "coat-rail",
  "wall-mirror",
  "picture-frame",
  "curtain",
  "towel-rail",
  "clothes-hanger",
]);

/** @param context - Inherited mixed axes; explicit zero is not absence.
 * @returns Continuous design influences, before the leaf quantizes its dials. */
export function palette(context: Context) {
  const tech =
    context.scifi ?? (context.era === "scifi" ? 0.92 : context.era === "medieval" ? 0 : 0.16);
  const gothic = context.gothic ?? (context.era === "medieval" ? 0.64 : 0.07);
  const royal = context.royal ?? 0.14;
  const cost = context.cost ?? 0.52;
  const luxury = cost * 0.52 + royal * 0.48;
  return { tech, gothic, royal, cost, luxury };
}

/** @param from - Packed sRGB8 base. @param to - Packed sRGB8 end.
 * @param t - Blend amount. @returns A paint colour, never baked illumination. */
export function blend(from: number, to: number, t: number) {
  const channel = (s: number) =>
    Math.round(((from >>> s) & 255) * (1 - t) + ((to >>> s) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** @param item - Native construction codec. @param input - Resolution with
 * physical overrides. @returns Complete build input; requested values are
 * applied last and never clamped, including zero-valued user controls. */
function controls(item: GalleryBuilder, input: ResolveRequest): GalleryValues {
  const base = item.presets[0]?.values;
  if (!base) throw Error("No native dimensions");
  const { tech, gothic, cost, royal, luxury } = palette(input.context ?? {});
  const noise = dice(input.seed, "joinery/" + input.id);
  const wood = blend(blend(0xad7752, 0x43271f, gothic), 0x637585, tech);
  const piping = blend(blend(0x887463, 0xe2b366, royal), 0x9ebac8, tech * 0.56);
  const values: Record<string, string | number | boolean> = { ...base };
  // The joinery and furniture packs deliberately expose different units and
  // vocabularies. Apply influences in normalized space, then quantize once.
  const dials: Record<string, number> = {
    wear: (1 - cost) * 0.38 + 0.07 * noise,
    polish: 0.15 + 0.69 * luxury + 0.09 * tech,
    rounding: 0.16 + 0.53 * royal + 0.2 * noise,
    texture: 0.23 + 0.49 * luxury + 0.21 * gothic,
    turn: 0.08 + 0.54 * gothic + 0.3 * royal,
    metallic: 0.08 + 0.68 * tech,
    crown: 0.17 + 0.65 * gothic + 0.12 * royal,
    buttons: 0.08 + 0.73 * royal,
    backHeight: 0.17 + 0.48 * gothic + 0.29 * royal,
    roll: 0.15 + 0.63 * royal + 0.18 * noise,
    stockWidth: 0.22 + 0.36 * cost + 0.21 * royal,
    legWidth: 0.25 + 0.29 * gothic + 0.18 * cost,
    spindles: 0.18 + 0.49 * royal + 0.21 * gothic,
  };
  const colours: Record<string, number> = {
    wood,
    inset: blend(wood, piping, 0.42),
    trim: piping,
    accent: piping,
    metal: blend(0x817a71, 0xc8a558, royal * 0.83),
    fabric: blend(blend(0x917a66, 0x7e263c, royal), 0x486477, tech),
  };
  for (const field of item.fields) {
    const k = field.key;
    if (k === "lod") {
      values[k] =
        field.kind === "select"
          ? input.lod === 0
            ? "near"
            : input.lod === 1 && field.options.some((o) => o.value === "mid")
              ? "mid"
              : "far"
          : input.lod;
    } else if (k === "detail") values[k] = input.lod;
    else if (k === "seed") values[k] = 1 + Math.floor(noise * 9999);
    else if (field.kind === "select" && k === "wood") values[k] = luxury > 0.56 ? "walnut" : "oak";
    else if (field.kind === "select" && k === "style") {
      // Construction alternatives (trestle/apron, ladder/upholstered), not a style enum.
      values[k] =
        field.options[Number(luxury * 0.48 + gothic * 0.27 + noise * 0.25 > 0.54)]?.value ??
        field.options[0]?.value ??
        "";
    } else if (field.kind === "range") {
      const size = dials[k];
      if (field.display === "color") {
        const paint = colours[k];
        if (paint !== undefined) values[k] = paint;
        else if (k === "body" || k === "paint")
          values[k] = blend(Number(base[k]), tech > 0.45 ? 0x7894a5 : wood, 0.12 + 0.33 * tech);
      } else if (typeof size === "number") {
        const steps = Math.round(
          ((field.max - field.min) * Math.min(1, Math.max(0, size))) / field.step,
        );
        values[k] = Number(Math.min(field.max, field.min + steps * field.step).toFixed(8));
      }
    }
  }
  for (const key of Object.keys(input.params ?? {})) {
    if (!Object.hasOwn(base, key) || key === "lod" || key === "detail")
      throw Error("Unsupported native control: " + key);
  }
  return checkedGalleryValues(item, { ...values, ...input.params });
}

/** @param pack - Registry namespace. @param item - Native scalar codec and
 * construction function. @returns A worker-safe class provider. */
function provider(pack: string, item: GalleryBuilder): Provider {
  const id = pack + "." + item.id;
  return {
    id,
    classes: [item.id, ...(aliases.get(item.id) ?? [])],
    async build(input) {
      input.signal?.throwIfAborted();
      let values: GalleryValues;
      try {
        values = controls(item, input);
      } catch (error) {
        return {
          issue: {
            code: "unsupported",
            source: input.id,
            message: id + ": " + (error instanceof Error ? error.message : "invalid controls"),
          },
        };
      }
      const built = await item.build(values);
      input.signal?.throwIfAborted();
      const params: Values = Object.fromEntries(
        Object.entries(values).filter(([key]) => key !== "lod" && key !== "detail"),
      );
      return assetResult(input, id, params, built.meshes);
    },
  };
}

/** Only register geometry providers. No historical furnishing planners,
 * room/expression adapters, rule catalogs or World handles here. */
export const interiorProviders: readonly Provider[] = [
  ...joinery.map((item) => provider("interior", item)),
  ...furniture.filter((item) => !hanging.has(item.id)).map((item) => provider("furniture", item)),
  ...[...home, ...technical]
    .filter((item) => !hanging.has(item.id))
    .map((item) => provider("indoor-props", item)),
];
