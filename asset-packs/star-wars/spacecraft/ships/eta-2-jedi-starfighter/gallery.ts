import { installActisDeck } from "./live-deck";
import { buildSourceEta } from "./source/compose";
import { exactDefaults, exactSettings } from "./source/settings";
import type { GalleryBuildContext, GalleryValues } from "@scenurgy/asset-sdk";
import { boardCanopy, galleryArticulation, linkedLeaves } from "../../shared/articulation";
import { actisHinge } from "./refit/foils";
import { canopyFrame } from "./cockpit";
import { checkedGalleryValues, type GalleryBuilder, type GalleryField } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { withAstromech } from "../../shared/astromech-bay";
import { astromechFields, astromechDefaults } from "../../shared/astromech-well";
import { decodeActis, fields, defaults } from "./refit/controls";
import { actisInspectionManifest, linkActis } from "./refit/provider";
import { wellLip } from "./refit/berth";
import { mul } from "./surfaces";
import { eta2Anakin, eta2ObiWan, eta2Fields } from "./parameters";
import { finishes } from "./preview";

const detail: GalleryField = {
  key: "lod",
  kind: "select",
  label: "Geometry detail",
  group: "Representation",
  options: levels,
};
const equipment = {
  ...defaults,
  ...astromechDefaults,
  cover: false,
  seatColor: 0xb47946,
  collar: true,
  lod: "near",
};

/** A preset is a sparse art direction decision, never a different shape compiler. */
const stockFlightCard = {
  id: "eta-2-jedi-starfighter",
  name: "Eta-2 Jedi Starfighter",
  description:
    "Eta-2 Actis-class light interceptor. Split radiator wings, pilot station, rising canopy, removable R2–R9 astromech and deck supports.",
  category: "Vehicles",
  tags: [
    "Star Wars",
    "Eta-2",
    "Actis",
    "Jedi Interceptor",
    "Anakin Skywalker",
    "Obi-Wan Kenobi",
    "Invisible Hand",
    "Astromech",
    "R2–R9",
  ],
  featured: true,
  fields: [
    ...eta2Fields.map((f) =>
      f.key === "cover"
        ? { ...f, label: "Close empty service well", visibleWhen: [{ astromech: [false] }] }
        : f,
    ),
    ...fields,
    ...astromechFields,
    {
      key: "collar",
      group: "Astromech berth",
      kind: "toggle",
      label: "Fit shoulder retainer",
      visibleWhen: [{ astromech: [true] }],
    },
    detail,
  ],
  previousSettings: [
    {
      fields: [...eta2Fields, detail],
      additions: { ...defaults, ...astromechDefaults, astromech: false, collar: false },
    },
  ],
  presets: [
    {
      name: "Anakin Skywalker · Yellow",
      description: "Yellow enamel, independent R2 astromech, folded wings and closed canopy.",
      values: { ...eta2Anakin, ...equipment, opacity: 42 },
    },
    {
      name: "Obi-Wan Kenobi · Red",
      description: "Deep red markings, cool grey foils, R4 and a smoked canopy.",
      values: { ...eta2ObiWan, ...equipment, droidSeries: "R4", opacity: 47 },
    },
    {
      name: "Invisible Hand · Open",
      description:
        "Red parked airframe with empty service socket, raised canopy and exposed pilot seat.",
      values: { ...eta2ObiWan, ...equipment, astromech: false, canopy: 68 },
    },
    {
      name: "Coruscant · Deployed",
      description: "Extended heat radiators, illuminated exhaust recesses and no landing feet.",
      values: {
        ...eta2Anakin,
        ...equipment,
        gear: false,
        upperFoils: 81,
        lowerFoils: 81,
        exhaust: 91,
        opacity: 43,
      },
    },
    {
      name: "Refit · Split pose",
      description:
        "Bare silver crown, asymmetric foils, opposite socket and a half-open windscreen.",
      values: {
        ...eta2Anakin,
        ...equipment,
        paintColor: 0x1c636a,
        foilColor: 0x93c1af,
        canopy: 31,
        droidSeries: "R7",
        domeTurn: 54,
        portSocket: false,
        bands: 0,
        upperFoils: 66,
        lowerFoils: 12,
        wear: 8,
        polish: 95,
        insignia: false,
      },
    },
    {
      name: "Azure · Half fold",
      description: "Blue flight test, the four outboard leaves halfway to vertical.",
      values: {
        ...eta2Anakin,
        ...equipment,
        gear: false,
        paintColor: 0x1c438a,
        foilColor: 0x365ea5,
        upperFoils: 42,
        lowerFoils: 42,
        opacity: 49,
        exhaust: 52,
        droidSeries: "R3",
      },
    },
    {
      name: "Gold · Boarding",
      description: "Raised canopy, R2 installed and paired yokes in the flight deck.",
      values: { ...eta2Anakin, ...equipment, canopy: 68, opacity: 45, domeTurn: -31 },
    },
  ],
  /** @param values - Current inspector patch. @returns Verified refit with the resident
   * admitted by the shared adapter after the empty ship has passed SDK verification. */
  build: (values) => buildShip(values),
  buildGeometry: buildShip,
} satisfies GalleryBuilder;

/** @param values - Checked recipe and independent child options.
 * @param context - Optional mesh quality; kept out of the airframe recipe.
 * @returns A single furnished model. The same control and socket pass runs
 * on every tier, so installing a finer fascia cannot drop live mechanisms. */
async function buildShip(values: GalleryValues, context?: GalleryBuildContext, replaceDeck=false) {
  const { lod = "near", ...raw } = values,
    resident = { ...astromechDefaults },
    airframe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (Object.hasOwn(resident, key)) Object.assign(resident, { [key]: value });
    else airframe[key] = value;
  }
  checkedGalleryValues({ fields: astromechFields }, resident);
  // A dormant shutter control is retained in the editor, never allowed
  // to close through a mounted chassis. A vacant bay is open by default.
  airframe.cover = !resident.astromech && (airframe.cover ?? false);
  airframe.collar = resident.astromech && (airframe.collar ?? true);
  const p = decodeActis(replaceDeck?{...airframe,replacementDeck:true}:airframe),
    k = p.length / 5.47,
    level = levels.findIndex((v) => v.value === lod);
  const motion = galleryArticulation([
    boardCanopy("lid", "Canopy", mul(canopyFrame(p).pivot, k), [1, 0, 0], p.canopy, 68, -1),
    // Two independent banks are needed to retain asymmetrical poses.
    // Unlike a level wing, each panel pivots on a pitched rail and
    // starts by pointing INBOARD, reversing the ordinary roll sign.
    ...[1, -1].map((sign) => {
      const upper = sign === 1,
        id = upper ? "upper" : "lower";
      return linkedLeaves(
        id + "-radiators",
        upper ? "Upper radiators" : "Lower radiators",
        (upper ? p.upperFoils : p.lowerFoils) / 100,
        100,
        [-1, 1].map((side) => {
          const { origin, pitch } = actisHinge(p, side, sign);
          return {
            root: (side < 0 ? "port" : "starboard") + "." + id,
            pivot: mul(origin, k),
            axis: [0, -Math.sin(pitch), Math.cos(pitch)],
            direction: -side * sign,
          };
        }),
      );
    }),
  ]);
  const aircraft = await buildGalleryProvider(
    await actisInspectionManifest(),
    linkActis,
    p,
    level,
    202,
    finishes(p),
    { min: [-3.2, 0, -3.3], max: [3.2, 4, 3.3] },
    "standard",
    (stock) => {
      motion.capture(stock);
    },
    context?.geometryQuality,
  );
  return withAstromech(motion.publish(aircraft), resident, mul(wellLip(p), k), k, level);
}

const { buildGeometry: legacyGeometry, ...modelsCard } = stockFlightCard;
void legacyGeometry;
const destructible = {
  key: "destructible", label: "Destructible", group: "Simulation", kind: "toggle",
} as const satisfies GalleryField;

/** Actual pinned v9 Models appearance, separate from stable flight/World stock.
 * Native Mesh LOD is the geometry control here, not an inherited no-op quality knob.
 * Old settings may still import, but cannot silently request the unrelated old stock. */
const stockModelsCard: GalleryBuilder = {
  ...modelsCard,
  previousSettings: [
    ...stockFlightCard.previousSettings,
    {
      fields: [...stockFlightCard.fields, destructible],
      additions: {},
      retired: ["destructible"],
    },
  ],
  presets: stockFlightCard.presets.map((preset,index)=>
    index===0 ? {...preset,values:exactDefaults} : preset),
  build: (values)=>buildSourceEta(exactSettings(stockFlightCard.fields,values)),
};

/** The late-bound cockpit is a representation choice, not a change to the
 * archived refit/World recipe. Strip its key before strict historic decoders
 * and keep the unmodified stock geometry for old settings and empty cabins. */
function withLiveDeck(stock:GalleryBuilder, frame:"source"|"flight"):GalleryBuilder {
  const valuesWithOption=(values:GalleryValues)=>({...values,detailedCockpit:false});
  const run=async(values:GalleryValues,context?:GalleryBuildContext)=>{
    const {detailedCockpit=false,...legacy}=values;
    if(typeof detailedCockpit!=="boolean")throw Error("Invalid detailed cockpit selection");
    const model=detailedCockpit && frame==="flight" ? await buildShip(legacy,context,true) : await (stock.buildGeometry&&context?stock.buildGeometry(legacy,context):stock.build(legacy));
    if(!detailedCockpit)return model;
    const valuesAtBuild={...stock.presets[0]?.values,...legacy};
    const p={length:Number(valuesAtBuild.length),upholstery:valuesAtBuild.upholstery===true,
      gripSpacing:Number(valuesAtBuild.gripSpacing),seatSlide:Number(valuesAtBuild.seatSlide),lights:valuesAtBuild.lights===true};
    const lod=valuesAtBuild.lod==="far"?2:valuesAtBuild.lod==="mid"?1:0;
    return installActisDeck(model,p,frame,lod,context?.geometryQuality);
  };
  return {...stock,geometryQuality:true,fields:[...stock.fields,{key:"detailedCockpit",label:"Detailed cockpit",group:"Flight deck",kind:"toggle"}],
    presets:stock.presets.map(p=>({...p,values:valuesWithOption(p.values)})),
    previousSettings:[...(stock.previousSettings??[]).map(old=>({...old,additions:valuesWithOption(old.additions)})),
      {fields:stock.fields,additions:{detailedCockpit:false}}],
    build:run, buildGeometry:run};
}
export const eta2FlightGallery=withLiveDeck(stockFlightCard,"flight");
export const eta2Gallery=withLiveDeck(stockModelsCard,"source");
