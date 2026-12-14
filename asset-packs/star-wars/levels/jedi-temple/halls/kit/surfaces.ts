import { metricChart } from "../../../shared/metric-uv";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { HallControls, HallDetail } from "../controls";
import type { Coat } from "../identity";
import { makeMarbleStone } from "../../../naboo/theed-palace/interiors/kit/marble";
type Finish = Pick<
  GalleryMesh,
  | "color"
  | "roughness"
  | "metallic"
  | "emission"
  | "opacity"
  | "clearFinish"
  | "detail"
  | "surfaceMap"
>;
/** Packed sRGB8 → inspector sRGB; the renderer owns the linear conversion. */
const rgb = (v: number): GalleryMesh["color"] => [
  (v >>> 16) / 255,
  ((v >>> 8) & 255) / 255,
  (v & 255) / 255,
];
/** Surface recipes and textures live for a single build. Match the established
 * palace stone chart so mineral phase stays continuous through adjoining panels.
 * Diffusers are actual luminous surfaces, not runtime point lights. */
export function coatings(c: HallControls, lod: HallDetail) {
  const stone = (v: number, g: number): Finish => ({
    color: rgb(v),
    roughness: 0.78 - 0.52 * c.polish * g,
    metallic: 0,
    clearFinish: c.polish * g * 0.46,
  });
  const metal = (v: number): Finish => ({
    color: rgb(v),
    roughness: 0.39,
    metallic: 0.51,
    clearFinish: 0.24,
  });
  const lamp = (v: number, gain: number): Finish => ({
    color: rgb(v),
    roughness: 0.25,
    emission: c.emission * gain,
  });
  const palette: Record<Coat, Finish> = {
    wall: stone(c.wall, 0.38),
    trim: stone(c.trim, 0.63),
    stone: stone(c.stone, 0.96),
    floor: stone(c.floor, 1),
    inset: stone(c.inlay, 0.91),
    shade: stone(0x302c31, 0.44),
    alloy: metal(0x687783),
    bronze: metal(0x987354),
    gold: metal(c.gold),
    ink: metal(0x24262e),
    carpet: { color: rgb(c.fabric), detail: { kind: "weave", strength: 0.77 }, roughness: 0.93 },
    banner: { color: rgb(c.fabric), detail: { kind: "weave", strength: 0.42 }, roughness: 0.78 },
    thread: { color: rgb(c.trim), roughness: 0.67 },
    timber: { color: rgb(c.inlay), roughness: 0.51 },
    leather: { color: rgb(c.fabric), roughness: 0.58 },
    enamel: stone(0x882f26, 0.83),
    light: lamp(c.softLight, 0.87),
    cool: lamp(c.coolLight, 0.76),
    data: lamp(c.coolLight, 0.44),
    signal: lamp(0xff6331, 0.86),
    glass: { color: rgb(c.glass), roughness: 0.16, opacity: c.opacity, clearFinish: 0.1 },
  };
  const quarry = new Map<string, ReturnType<typeof makeMarbleStone>>();
  return (coat: Coat, positions: Float32Array, normals: Float32Array): Finish => {
    const response = palette[coat];
    if ((coat !== "stone" && coat !== "floor" && coat !== "wall") || !c.grain || lod === 2)
      return response;
    const initial = coat === "stone" ? "vein" : coat === "wall" ? "field" : "base";
    const tile = quarry.get(coat) ?? makeMarbleStone(response.color, c.grain, c.seed, initial, lod);
    quarry.set(coat, tile);
    return {
      ...response,
      color: tile.color,
      // Two complete mineral periods are already resident in the stock.
      // Use an invariant metric span instead of stretching the swatch on a
      // long uninterrupted wall. No extra texture per bay is generated.
      surfaceMap: {
        ...tile.pixels,
        uv: metricChart(positions, normals, coat === "floor" ? 4 : 7),
        repeatV: true,
        grain: 0.33,
      },
    };
  };
}
