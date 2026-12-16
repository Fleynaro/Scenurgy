import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";
import { MonCalMetal } from "./drawing";
import { cruises, type HullStyle } from "./profiles";
import { monCalBay } from "./surface";

const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
] as const;

const byStyle = {
  mc75: { name: "MC75 Profundity", length: 1200, tint: 0x617fad },
} as const;

const range = (key: string, label: string, min: number, max: number, step: number) =>
  ({ key, label, kind: "range", min, max, step }) as const;

const rgb = (packed: number): GalleryMesh["color"] => [
  ((packed >> 16) & 255) / 255,
  ((packed >> 8) & 255) / 255,
  (packed & 255) / 255,
];

function number(v: GalleryValues, key: string, fallback: number, min: number, max: number) {
  const x = v[key] ?? fallback;
  if (typeof x !== "number" || !Number.isFinite(x) || x < min || x > max)
    throw new RangeError("Invalid Mon Cal control: " + key);
  return x;
}

function ship(style: HullStyle): GalleryBuilder {
  const def = byStyle[style];
  const stock = {
    length: def.length,
    breadth: 100,
    tint: def.tint,
    wear: 42,
    mast: 100,
    keel: 100,
    badge: 0x525b25,
    windows: 96,
    field: true,
    lod: "near",
  };
  function draw(values: GalleryValues, quality: number): GalleryModel {
    const level = levels.findIndex((x) => x.value === (values.lod ?? "near"));
    const field = values.field ?? stock.field;
    if ((level !== 0 && level !== 1 && level !== 2) || typeof field !== "boolean")
      throw new RangeError("Invalid Mon Cal representation");
    const lengthMetres = number(values, "length", stock.length, 800, 1800);
    const width = number(values, "breadth", 100, 80, 130) * 0.01;
    const tint = number(values, "tint", stock.tint, 0, 0xffffff);
    const wear = number(values, "wear", 42, 0, 100) * 0.01;
    const mast = number(values, "mast", 100, 75, 125) * 0.01;
    const keel = number(values, "keel", 100, 75, 125) * 0.01;
    const windows = number(values, "windows", 96, 0, 100) * 0.01;
    const badge = number(values, "badge", stock.badge, 0, 0xffffff);
    const bay = monCalBay(cruises[style]);
    const meshes = new MonCalMetal(
      { style, field, lengthMetres, width, mast, keel, windows, quality },
      level,
    )
      .skin()
      .map((batch): GalleryMesh => {
        const finish = batch.id.split(".").at(-1);
        const optical = finish === "hangar-field",
          bayStock = finish === "bay-floor";
        const rim = finish === "rim",
          drive = finish === "drive",
          port = finish === "port";
        const collar = finish === "collar";
        // Paint changes are physical material choices, not highlights baked
        // into the mesh. Recolour the secondary lots with the main enamel.
        const shift = (factor: number) =>
          rgb(tint).map((x) => Math.min(1, x * factor)) as [number, number, number];
        const swatches: Record<string, GalleryMesh["color"]> = {
          "hangar-field": rgb(0x3d9bde),
          "bay-floor": rgb(0x737b7d),
          rim: rgb(0x66ccff),
          drive: rgb(0xbfa8e0),
          port: rgb(0xfffae8),
          primer: rgb(0x7b584b),
          badge: rgb(badge),
          collar: shift(0.39),
          shade: shift(0.72),
          panel: shift(1.061),
          mist: shift(0.94),
          paint: rgb(tint),
        };
        const color = finish && swatches[finish];
        if (!color) throw Error("No MC75 appearance for " + String(finish));
        return {
          material: parseSymbol("star-wars:mc75." + finish, "/mc75/material"),
          part: optical ? "bay-field" : bayStock ? "bay" : rim ? "bay-rim" : "main",
          positions: batch.positions,
          normals: batch.normals,
          indices: batch.indices,
          surfaces: batch.surfaces.map((s) => {
            const [part] = s.slot.split(".");
            if (part === undefined) throw Error("Missing MC75 surface slot");
            return { ...s, part };
          }),
          color,
          ...(optical
            ? { opacity: 0.13, emission: 0.35, metallic: 0, roughness: 0.72 }
            : rim || drive || port
              ? { emission: rim ? 0.9 : port ? 1.86 : 0.83, metallic: 0, roughness: 0.35 }
              : {
                  stock: "enamel",
                  metallic: collar ? 0.33 : 0.16,
                  roughness: collar ? 0.51 : 0.56,
                  weathering: wear,
                  weatheringScale: 0.31,
                }),
        };
      });
    return {
      presentation: "space",
      stage: { profile: "orbit" },
      meshes,
      facts: {
        "Bay width (m)": bay.mouth.width * lengthMetres * 0.01,
        "Bay minimum height (m)": bay.mouth.height * lengthMetres * 0.01,
      },
    };
  }
  return {
    id: "mc75",
    name: def.name,
    category: "Vehicles",
    featured: true,
    description:
      "Mon Calamari flagship of the Rebel Alliance, with one empty port bay just aft of the collar ribs.",
    tags: ["Star Wars", "Spacecraft", "Rebel Alliance", "Mon Calamari"],
    fields: [
      range("length", "Length (m)", 800, 1800, 5),
      range("breadth", "Beam (%)", 80, 130, 1),
      { ...range("tint", "Hull enamel", 0, 0xffffff, 1), display: "color" },
      range("wear", "Paint wear (%)", 0, 100, 1),
      range("mast", "Mast height (%)", 75, 125, 1),
      range("keel", "Keel reach (%)", 75, 125, 1),
      range("windows", "Window occupancy (%)", 0, 100, 1),
      { ...range("badge", "Collar marking", 0, 0xffffff, 1), display: "color" },
      { key: "field", label: "Visual hangar field", kind: "toggle" },
      { key: "lod", label: "Geometry detail", kind: "select", options: levels },
    ],
    presets: [
      {
        name: "Fleet standard",
        description: "Procedural finish, visible entry field.",
        values: stock,
      },
      {
        name: "Hangar inspection",
        description: "Visual field off. The opening remains the same size.",
        values: { ...stock, field: false },
      },
      {
        name: "Pearl fleet",
        description: "Pale hull and ochre repair lots, as in the lateral study.",
        values: { ...stock, tint: 0xbbbcbf, badge: 0x9a8449, wear: 72, windows: 43 },
      },
    ],
    geometryQuality: true,
    buildGeometry(values, ctx) {
      return draw(values, { eco: 0.65, standard: 1, high: 1.16, ultra: 1.32 }[ctx.geometryQuality]);
    },
    build(values) {
      return draw(values, 1);
    },
  };
}
export const mc75Gallery = ship("mc75");
