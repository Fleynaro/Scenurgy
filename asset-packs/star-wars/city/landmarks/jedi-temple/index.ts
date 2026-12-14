import type { GalleryBuilder, GalleryPreset, GalleryStage } from "@scenurgy/asset-sdk";
import { ExteriorStock } from "./finishes";
import { seal, verifyJediHall } from "../../../levels/jedi-temple/halls/kit/seal";
import {
  platformHeight,
  resolveExterior,
  templeExteriorFields,
  templeExteriorDefaults,
  threshold,
  type Design,
  type TempleExteriorInput,
} from "./controls";
import { approach } from "./approach";
import { ziggurat } from "./masonry";
import { spires } from "./spires";

export { templeExteriorFields, templeExteriorDefaults, type TempleExteriorInput };
/** @param input - Independent dimensions, placement and masonry stocks.
 * @returns Common geometry ledger for both the visual and verification paths.
 * No indoor assembly build or recursive worker request occurs here. */
function construct(input: TempleExteriorInput) {
  const p = resolveExterior(input),
    stock = new ExteriorStock(p);
  const shell = stock.room.child("temple", "structure", [p.x, p.y, p.z]);
  ziggurat(shell, p);
  const gates = approach(shell, p),
    towers = spires(shell, p);
  return {
    stock,
    settings: p,
    ...gates,
    towers,
    footprint: { x: p.x, y: p.y, z: p.z, width: p.width, depth: p.depth },
    height: platformHeight(p) + p.tower,
  };
}

/** @param input - Partial recipe, defaults to the Coruscant precinct.
 * @returns Placed meshes with semantic evidence, public entrance and inner
 * mating socket. Arrays belong to the caller rather than a shared cache. */
export function buildJediTempleExterior(input: TempleExteriorInput = {}) {
  const { stock, ...placed } = construct(input);
  const { meshes } = stock.meshes();
  return {
    ...placed,
    meshes,
    parts: stock.parts,
    slots: stock.slots,
    attachments: stock.attachments,
    contact: new Float32Array(stock.contact),
  };
}
/** @param input - Same recipe as the synchronous composition.
 * @returns Hashed contact mesh and SDK construction for independent verification.
 * Deviation bounds include shaft faceting and omitted roof ornamentation.
 * No World publication or mutation of historical interior recipes. */
export async function prepareJediTempleExterior(input: TempleExteriorInput = {}) {
  const { stock, ...placed } = construct(input);
  const model = await seal(stock, [placed.entrance, placed.socket]);
  const construction = {
    ...model.construction,
    lods: model.construction.lods.map((l) => ({
      ...l,
      deviation: l.level === 0 ? 0 : l.level === 1 ? 5 : 12,
    })),
  };
  return { ...model, ...placed, construction };
}
export { verifyJediHall as verifyJediTempleExterior };

/** @param name - Editable title. @param description - Visible variation.
 * @param edits - Independent numeric values; no geometry branches on the preset. */
function preset(
  name: string,
  description: string,
  edits: Partial<typeof templeExteriorDefaults>,
): GalleryPreset {
  return { name, description, values: { ...templeExteriorDefaults, ...edits } };
}
/** @param p - Plot dimensions. @returns A reusable landscape presentation,
 * overriding only camera and two live sconces. Never bake light into albedo. */
function stage(p: Design): GalleryStage {
  const span = Math.max(p.width, p.depth, platformHeight(p) + p.tower);
  const { floor, front } = threshold(p);
  return {
    profile: "landscape",
    floor: "none",
    sky: "day",
    atmosphere: { phase: 0, visibility: 24000 },
    intensity: 0.96,
    camera: [-span * 0.65, span * 0.87, -span * 1.77, 0, span * 0.315, 0, 0.64],
    lights: ([-1, 1] as const).map((s) => ({
      at: [s * 5.22, floor + 11, front - 4],
      intensity: 195 * p.power,
      range: 19,
      color: p.softLight,
    })),
  };
}
/** The standalone card and city use exactly the same model, not two scales. */
export const jediTempleExteriorGallery: GalleryBuilder = {
  id: "jedi-temple-exterior",
  name: "Jedi Temple · Coruscant",
  category: "City / Landmarks",
  description:
    "A stepped precinct, four Council spires, the central Spire of the Order and a human-scale processional gateway.",
  tags: ["Coruscant", "Jedi Temple", "landmark", "architecture", "ziggurat", "spires"],
  heavy: true,
  fields: templeExteriorFields,
  previewImage: new URL("./overview.jpg", import.meta.url).href,
  presets: [
    preset(
      "Jedi Temple",
      "Pale stone, satin alloy spires and paired statuary on the approach.",
      {},
    ),
    preset(
      "Upper terraces",
      "Six stepped terraces, dark stone, elongated galleries and pewter spires.",
      {
        width: 1070,
        depth: 780,
        height: 293,
        taper: 0.58,
        dado: 0.19,
        tiers: 6,
        flutes: 3,
        bays: 11,
        tower: 408,
        satellite: 0.64,
        prongs: 6,
        wall: 0x86878a,
        stone: 0xbbbbbd,
        inlay: 0x424751,
        metal: 0x8c8e93,
        gold: 0xd6d8dc,
        power: 1,
      },
    ),
    preset(
      "Processional court",
      "Wider central stair and larger figures under a tighter, taller crown.",
      {
        depth: 740,
        width: 710,
        flightWidth: 8,
        guardian: 8.75,
        steps: 10,
        tread: 0.45,
        riser: 0.145,
        height: 396,
        setback: 0.59,
        flare: 1.28,
        radius: 18,
        flutes: 1,
        runner: 2.4,
        fabric: 0x3c424a,
        wall: 0xb5b6b8,
        seed: 181,
      },
    ),
  ],
  build(values) {
    const { meshes, settings, height, entrance, towers, parts, contact } =
      buildJediTempleExterior(values);
    return {
      meshes,
      stage: stage(settings),
      facts: {
        LOD: settings.lod,
        "Plot (m)": String(settings.width) + " × " + String(settings.depth),
        "Height (m)": height,
        Spires: towers.length,
        "Threshold (m)": String(entrance.width) + " × " + String(entrance.height),
        "Contact faces": contact.length / 9,
        "Semantic parts": parts.length,
      },
    };
  },
};
