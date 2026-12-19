import {
  checkedGalleryValues,
  type GalleryBuildContext,
  type GalleryBuilder,
  type GalleryValues,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import {
  buildGalleryProvider,
  galleryArticulation,
  type GalleryFinish,
} from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import {
  astromechDefaults,
  astromechFields,
  type AstromechControls,
} from "../../shared/astromech-well";
import { withAstromech } from "../../shared/astromech-bay";
import { paint, torrentSymbols, type Finish } from "./identity";
import {
  decodeTorrentParameters,
  torrentDefaults,
  torrentFields,
  type TorrentControls as P,
} from "./parameters";
import { linkTorrent } from "./builder";
import { frames, joints } from "./frames";

const ports = { glow: 3.6, amber: 1.63, cyan: 1.87 };
const amber = 0xffa657,
  cyan = 0x76dffc;
/** @param p - Inspector choices. @returns Intrinsic panel and glass stocks;
 * the global material tier drives sampling independently of geometry LOD. */
export function torrentFinishes(p: P) {
  const wear = p.wear / 100,
    shine = p.polish / 100;
  const enamel = (rgb: number): GalleryFinish => ({
    rgb,
    stock: "enamel",
    stockStrength: 0.72,
    metallic: 0.16,
    roughness: 0.65 - 0.31 * shine,
    weathering: wear,
    weatheringScale: 0.27,
    clearFinish: 0.39 * shine,
  });
  const alloy = (rgb: number): GalleryFinish => ({
    ...platedAlloy(rgb, shine, wear * 0.67),
    stock: "metal",
    stockStrength: 0.64,
    weatheringScale: 0.31,
  });
  const lamp = (rgb: number, value: number, max: number) => ({
    rgb: value > 0 ? rgb : 0x28272b,
    roughness: 0.23,
    emission: (max * value) / 100,
  });
  const coats: Record<Finish, GalleryFinish> = {
    hull: enamel(p.hull),
    plate: enamel(p.plate),
    red: enamel(p.red),
    gold: enamel(p.gold),
    rim: alloy(p.rim),
    iron: alloy(0x45424a),
    black: { rgb: 0x1a1c23, metallic: 0.23, roughness: 0.61 },
    cast: { ...alloy(0x817567), roughness: 0.62, stockStrength: 0.30 },
    liner: { ...alloy(0x5c6366), roughness:0.72, metallic:0.26, stockStrength:0.32 },
    buff: { ...alloy(0xcbbd9b), roughness:0.49 },
    scopeGlass: {rgb:0x10201e, clearFinish:0.65, roughness:0.23, metallic:0.08},
    seat: { rgb: p.seat, roughness: 0.83 },
    glass: {
      rgb: p.glass,
      opacity: p.opacity / 100,
      clearFinish: 0.94,
      metallic: 0.14,
      roughness: 0.114,
    },
    glow: lamp(p.glow, p.driveLight, ports.glow),
    amber: lamp(amber, p.consoleLight, ports.amber),
    cyan: lamp(cyan, p.consoleLight, ports.cyan),
  };
  return Object.fromEntries(
    Object.entries(coats).map(([id, value]) => [paint(id as Finish), value]),
  );
}
/** @returns Opt-in Models vocabulary without migrating a pinned world. */
export async function torrentInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-torrent.1",
    symbols: [...starWarsManifest.symbols, ...torrentSymbols],
  };
}
const residentFields = astromechFields.filter((field) => field.key !== "astromech");
const defaults = { ...astromechDefaults, ...torrentDefaults, lod: "near" };
const fields = [
  ...torrentFields,
  ...residentFields,
  {
    key: "lod",
    group: "Representation",
    kind: "select" as const,
    label: "Geometry detail",
    options: levels,
  },
];
/** @param values - Editor overrides. @param context - Independent observer budget.
 * @returns One edited pilot craft plus a native resident only on an installed
 * retrofit. A missing bearing or an unsupported droid must fail admission. */
async function build(values: GalleryValues, context?: GalleryBuildContext): Promise<GalleryModel> {
  const full = checkedGalleryValues({ fields }, { ...defaults, ...values });
  const pick = (keys: object) =>
    Object.fromEntries(Object.entries(full).filter(([key]) => Object.hasOwn(keys, key)));
  const p = decodeTorrentParameters(pick(torrentDefaults)),
    resident = pick(astromechDefaults) as AstromechControls;
  const level = levels.findIndex((o) => o.value === full.lod),
    motion = galleryArticulation(joints(p));
  const source = await buildGalleryProvider(
    await torrentInspectionManifest(),
    linkTorrent,
    p,
    level,
    p.detailSeed,
    torrentFinishes(p),
    undefined,
    "standard",
    (construction) => {
      motion.capture(construction);
    },
    context?.geometryQuality,
  );
  // Collect only actually represented indicator ranges: high-detail switches
  // can disappear at fleet distance without leaving phantom light outputs.
  const owners = source.meshes
    .filter((m) => m.material === paint("amber") || m.material === paint("cyan"))
    .flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
  const ship: GalleryModel = {
    ...motion.publish(source),
    ...(p.detailedCockpit && level < 2 ? {cameraLocations: [{id:"live-cockpit",label:"Pilot: instrument panel",description:"V-19 Republic pilot station with central round repeater.",eye:frames(p).eye,target:[0,.24,.86] as const,fov:.98,owners:["live.screen.radar"]}]} : {}),
    emissionControls: [
      {
        kind: "emission",
        id: "power",
        label: "Engine power",
        path: ["engines"],
        durationTicks: 36,
        initial: p.driveLight / 100,
        coldReflectance: 0.042,
        parts: ["port.pod.lens", "starboard.pod.lens"],
        ratings: [{ material: paint("glow"), emission: ports.glow, rgb: p.glow }],
      },
      {
        kind: "emission",
        id: "power",
        label: "Panel illumination",
        path: ["cockpit"],
        durationTicks: 23,
        initial: p.consoleLight / 100,
        coldReflectance: 0.06,
        parts: owners,
        ratings: [
          { material: paint("cyan"), emission: ports.cyan, rgb: cyan },
          { material: paint("amber"), emission: ports.amber, rgb: amber },
        ],
      },
    ],
  };
  return withAstromech(ship, resident, frames(p).well.lip, 1, level);
}
const preset = (name: string, description: string, patch: Partial<P & AstromechControls> = {}) => ({
  name,
  description,
  values: { ...defaults, ...patch },
});
/** Catalog art direction is entirely editable. A fresh flight uses the
 * six-metre reference without a resident, a parked preview is not a new hull. */
export const torrentGallery = {
  id: "v19-torrent",
  name: "V-19 Torrent",
  category: "Vehicles",
  featured: true,
  description:
    "One-seat Republic starfighter with rising foils, a rear-sweeping ventral fin and an optional shoulder-mounted service droid.",
  tags: ["V-19", "Torrent", "Republic", "Clone Wars", "Star Wars", "Starfighter", "Spacecraft"],
  fields,
  presets: [
    preset("Republic · Flight", "Descended outer foils, amber cockpit and a plain fixed shoulder."),
    preset("Hangar · Parked", "Vertical outer panels, tail swung clear and three feet on deck.", {
      park: 100,
      parkedAngle: 90,
      driveLight: 0,
      consoleLight: 26,
    }),
    preset(
      "Boarding · Port retrofit",
      "Raised canopy, deep service socket and an independent port-side R2.",
      {
        park: 100,
        canopy: 77,
        astromech: true,
        portWell: true,
        domeTurn: 42,
        driveLight: 0,
        seat: 0x473d3c,
        wear: 24,
      },
    ),
    preset("Patrol · Dusk", "Optional starboard R4, cobalt wings and gold squadron accents.", {
      astromech: true,
      droidSeries: "R4",
      domeTurn: -34,
      customEnamel: true,
      droidAccent: 0x265483,
      red: 0x224974,
      hull: 0xb4b7ad,
      glow: 0xffb25d,
      dihedral: 55,
      reach: 564,
      chord: 89,
      tail: 411,
      bars: 3,
      polish: 76,
      wear: 22,
      seatSlide: 3,
      detailSeed: 763,
    }),
    preset(
      "Workshop · Primer",
      "Neutral panels, asymmetric repair stencils and no outboard fairings.",
      {
        park: 44,
        canopy: 34,
        insignia: false,
        tips: false,
        vanes: false,
        bars: 0,
        wear: 79,
        driveLight: 0,
        consoleLight: 0,
        hull: 0xb0ada0,
        red: 0x7b7973,
        rim: 0x565a5d,
        ribs: 7,
        hub: 253,
        sweep: -21,
        chord: 107,
        detailSeed: 1471,
      },
    ),
    preset("Blue Squadron - live flight deck", "Republic cast console, round repeater, side controls and two asymmetric instrument cheeks.", {detailedCockpit:true}),
  ],
  geometryQuality: true,
  build,
  buildGeometry: build,
} satisfies GalleryBuilder;
