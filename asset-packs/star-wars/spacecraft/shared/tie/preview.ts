import type {
  AssetConstruction,
  GalleryModel,
  GalleryStage,
  GalleryGeometryQuality,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../../ships/cruiser/identity";
import { anchors, type TieKit, type TieAnchors } from "./construction";
import { layout } from "./drawing";
import { tieHatchControl } from "./hatch-mechanism";
import { paint, tieSymbols, type Finish, tieDesign, tieProvider } from "./identity";
import type { TieControls, TieParameters } from "./parameters";
import { linker } from "./provider";

/** @param p - Decoded independent materials. Only LED faces are emissive.
 * Collector current strips are modelled separately to preserve sharp edges. */
function finishes(p: TieControls) {
  const shell = {
    roughness: 0.68 - 0.0035 * p.gloss,
    metallic: 0.22,
    weathering: p.wear / 100,
    weatheringScale: 15,
    clearFinish: p.gloss * 0.005,
  };
  const stock: Record<Finish, GalleryFinish> = {
    hot: { rgb: 0x5a1e2b, metallic: 0.38, roughness: 0.42 },
    hull: { ...shell, rgb: p.hullColor },
    edge: { ...shell, rgb: p.edgeColor, metallic: 0.33 },
    joint: { rgb: 0x22252d, roughness: 0.59, metallic: 0.34 },
    metal: { ...shell, rgb: p.metalColor, metallic: 0.54 },
    cell: {
      rgb: p.panelColor,
      roughness: 0.48,
      metallic: 0.22,
      detail: { kind: "weave", strength: 0.55 },
    },
    conductor: { rgb: 0x41444c, roughness: 0.47, metallic: 0.5 },
    glass: {
      rgb: p.glassColor,
      opacity: p.opacity / 100,
      roughness: 0.226,
      metallic: 0.03,
      clearFinish: 0.41,
    },
    lining: {
      rgb: p.wallColor,
      roughness: 0.61,
      metallic: 0.17,
      ...(p.detailedCockpit
        ? {
            detail: { kind: "grain" as const, strength: 0.24 },
            weathering: p.wear / 160,
            weatheringScale: 42,
          }
        : {}),
    },
    bezel: { rgb: 0x33353b, roughness: 0.43, metallic: 0.49 },
    pad: { rgb: p.seatColor, roughness: 0.62, detail: { kind: "grain", strength: 0.4 } },
    signal: { rgb: p.signalColor, emission: p.signal * 0.032, roughness: 0.24 },
    light: { rgb: p.lampColor, emission: p.lamp * 0.033, roughness: 0.23 },
  };
  return Object.fromEntries(Object.entries(stock).map(([k, v]) => [paint(k as Finish), v]));
}
/** Only the inspector imports this manifest. Provider identity changes with the
 * design. The installation and authenticated saves keep their original pins. */
export async function inspection<P extends TieParameters>(kit: TieKit<P>) {
  const { starWarsManifest, starWarsSetting } = await import("../../../worker-assets");
  const fighter = starKey("Starfighter"),
    settings = [starWarsSetting];
  const add: SymbolDefinition[] = [
    {
      id: kit.design,
      kind: "design",
      label: kit.name,
      design: { type: fighter, edition: "v1" },
      settings,
    },
    { id: kit.provider, kind: "provider", label: kit.name, outputs: [fighter], settings },
  ];
  return {
    ...starWarsManifest,
    symbols: [
      ...starWarsManifest.symbols,
      ...tieSymbols.filter((s) => s.id !== tieDesign && s.id !== tieProvider),
      ...add,
    ],
  };
}
export type TieModel = GalleryModel & {
  readonly construction: AssetConstruction;
  readonly anchors: TieAnchors;
};
/** Build through normal prepare, budget and validation. The owner may compose
 * the resulting indexed batches using their exact part IDs, never a photograph. */
export async function renderTie<P extends TieParameters>(
  kit: TieKit<P>,
  level: number,
  p: P,
  quality?: GalleryGeometryQuality,
): Promise<TieModel> {
  if (![0, 1, 2].includes(level)) throw RangeError("Unsupported TIE/ln level");
  const pack = await inspection(kit);
  let built: AssetConstruction | undefined;
  const review = await buildGalleryProvider(
    pack,
    linker(kit),
    { ...p },
    level,
    1,
    finishes(p),
    undefined,
    "standard",
    (data) => {
      built = data;
    },
    quality,
  );
  if (!built) throw Error("Missing checked TIE construction");
  const hatch = tieHatchControl(built, review.meshes, p);
  return {
    ...review,
    ...(hatch ? { mechanisms: { schemaVersion: 1, controls: [hatch] } } : {}),
    construction: built,
    anchors: anchors(kit, p),
  };
}
/** Presentation hints only. No camera selector enters provider data. The deck
 * supports the two runners; the cockpit uses the actual fitted eye position. */
export function stage(p: TieControls, view: unknown, lod: number): GalleryStage {
  const l = layout(p),
    y = l.cy,
    pilot = view === "pilot" && p.interior && lod < 2,
    seat = view === "seat" && p.interior && lod < 2;
  const distance = Math.max(p.height * 1.72, p.span * 1.21, p.chord * 1.43);
  const profile = p.parked ? "deck" : "orbit";
  const camera: GalleryStage["camera"] = pilot
    ? [...l.eye, 0, y + 0.015, l.front, 1.57]
    : seat
      ? [0, y + 0.128, l.front - 0.071, 0, l.seatY + 0.324, l.seatZ, 1.28]
      : view === "hatch"
        ? [0.24, l.roof + 1.41, 0.365, 0, l.seatY + 0.22, l.seatZ, 0.79]
        : [-0.412 * distance, y + 0.23 * distance, 0.925 * distance, 0, y, 0, 0.8];
  return {
    profile,
    camera,
    intensity: 1.12,
    lights:
      (seat || pilot || view === "hatch") && p.interior && lod < 2
        ? [-1, 1].map((side) => ({
            at: l.lights(side),
            color: side < 0 ? p.lampColor : p.signalColor,
            range: 1.82,
            intensity: side < 0 ? p.lamp * 0.049 : p.signal * 0.019,
          }))
        : [],
  };
}
