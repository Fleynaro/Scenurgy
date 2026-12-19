import type { GalleryBuildContext, GalleryValues } from "@scenurgy/asset-sdk";
import { boardCanopy, galleryArticulation } from "../../shared/articulation";
import type { GalleryBuilder, GalleryPreset } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import {
  astromechDefaults,
  astromechFields,
  type AstromechControls,
} from "../../shared/astromech-well";
import { withAstromech } from "../../shared/astromech-bay";
import { mul } from "../../shared/sheet-metal";
import { refitFrame } from "./refit-layout";
import { linkN1Refit } from "./refit";
import {
  decodeN1Refit,
  refitFields,
  refitFinishes,
  n1RefitSymbols,
  type Refit,
} from "./refit-controls";

/** @returns A separate Models vocabulary. Do not silently re-interpret any
 * persisted hangar or standalone v1 exterior as a pilot-ready airframe. */
export async function n1InspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-n1.3",
    symbols: [...starWarsManifest.symbols, ...n1RefitSymbols],
  };
}
/** @param name - Example name. @param description - Material or shape changes.
 * @param values - Independent editable overrides. @returns A complete, standalone editor preset. */
function preset(
  name: string,
  description: string,
  values: Partial<Refit & AstromechControls>,
): GalleryPreset {
  const { design, ...airframe } = decodeN1Refit({});
  void design;
  return {
    name,
    description,
    values: { ...airframe, ...astromechDefaults, ...values, lod: "near" },
  };
}
/** Inspector discovery. No preset name enters the shape or material algorithms. */
export const nabooN1Gallery: GalleryBuilder = {
  id: "naboo-n1-starfighter",
  name: "Naboo N-1 Starfighter",
  category: "Vehicles",
  featured: true,
  description:
    "A forward-hinged hood, fitted pilot station and serviceable R-series socket behind the cockpit. Twin nacelles and tapered chromium prow.",
  tags: ["Star Wars", "Naboo", "Theed", "N-1", "Starfighter", "Spacecraft", "Astromech", "Cockpit"],
  fields: [
    ...refitFields,
    ...astromechFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    preset("Naboo gold", "Bright lacquer, chromium wing and a red R2 astromech.", {
      droidAccent: 0xb32719,
      customEnamel: true,
    }),
    preset("Theed hangar", "Canopy raised, blue R2 installed, drives at rest.", {
      opening: 77,
      exhaust: 0,
      bandColor: 0xb48835,
      seatColor: 0x30282a,
      domeTurn: 33,
    }),
    preset("Pearl study", "Broader wing, long cowling, ceramic lacquer and an R5 unit.", {
      span: 113,
      bodyWidth: 90,
      sweep: 30,
      cowlLength: 115,
      hullColor: 0xf1e9d8,
      bandColor: 0x98773b,
      glassColor: 0x26435b,
      wear: 1,
      droidSeries: "R5",
    }),
    preset("Cobalt study", "Short taper, open service hatch and no resident.", {
      hullColor: 0x124471,
      chromeColor: 0xa0b8cc,
      bandColor: 0xeb9d51,
      sideTailLength: 73,
      canopyHeight: 84,
      capLength: 122,
      span: 94,
      astromech: false,
      collar: false,
      pinstripes: false,
      polish: 51,
      wear: 44,
    }),
    preset(
      "Theed patrol · Royal instruments",
      "Three cobalt instruments and independent mechanically trimmed hand controls.",
      { detailedCockpit: true },
    ),
  ],
  /** @param values - Validated draft. @returns One ship and an optional
   * independent full chassis. The ship never fabricates a dome substitute. */
  build: (values) => buildShip(values),
  buildGeometry: buildShip,
};
export default nabooN1Gallery;

/** @param values - Checked recipe and independent child options.
 * @param context - Optional mesh quality; kept out of the airframe recipe.
 * @returns A single furnished model. The same control and socket pass runs
 * on every tier, so installing a finer fascia cannot drop live mechanisms. */
async function buildShip(values: GalleryValues, context?: GalleryBuildContext) {
  const { lod = "near", ...rest } = values,
    resident = { ...astromechDefaults },
    body: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(rest)) {
    if (Object.hasOwn(resident, key)) Object.assign(resident, { [key]: v });
    else body[key] = v;
  }
  const p = decodeN1Refit(body),
    f = refitFrame(p),
    level = levels.findIndex((e) => e.value === lod);
  const motion = galleryArticulation([
    boardCanopy("canopy", "Canopy", mul([0, f.sill, f.hinge], f.scale), [1, 0, 0], p.opening, 84),
  ]);
  const ship = await buildGalleryProvider(
    await n1InspectionManifest(),
    linkN1Refit,
    p,
    level,
    1,
    refitFinishes(p),
    undefined,
    "standard",
    (stock) => {
      motion.capture(stock);
    },
    context?.geometryQuality,
  );
  const assembled = await withAstromech(
    motion.publish(ship),
    resident,
    mul(f.lip, f.scale),
    f.scale,
    level,
  );
  if (!p.interior || !p.detailedCockpit || level >= 2) return assembled;
  return {
    ...assembled,
    cameraLocations: [
      {
        id: "royal-seat",
        label: "Pilot: royal instruments",
        description:
          "The three turned cobalt dials on the Naboo dashboard, viewed from the physical pilot seat.",
        eye: mul(f.eye, f.scale),
        target: mul([0, 1.48, 0.75], f.scale),
        fov: 1.04,
        owners: ["live.screen.radar", "live.screen.energy"],
      },
    ],
  };
}
