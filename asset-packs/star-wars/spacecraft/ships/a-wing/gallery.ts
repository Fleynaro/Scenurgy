import type {
  GalleryBuildContext,
  GalleryBuilder,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import {
  buildGalleryProvider,
  galleryArticulation,
  type GalleryFinish,
  type GalleryJoint,
} from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { across, add, front, mul, radians } from "../../shared/sheet-metal";
import { linkArrow } from "./builder";
import { deploy, frame, scale, settle } from "./drawing";
import { arrowName, arrowSymbols, paint, type Finish } from "./identity";
import {
  decodeArrowParameters,
  arrowDefaults,
  arrowFields,
  type ArrowControls as P,
} from "./parameters";

const engine = 2.62;
const dashboard = {
  cyan: { rgb: 0x74eafe, emission: 1.37 },
  amber: { rgb: 0xffad46, emission: 1.12 },
  jade: { rgb: 0x5fd2a8, emission: 1.08 },
};
/** @param p - Intrinsic artwork; no baked highlights or footprint shadows.
 * @returns Material swatches keyed by the same names as construction slots. */
export function arrowFinishes(p: P) {
  const wear = p.wear / 100,
    shine = p.polish / 100;
  const enamel = (rgb: number): GalleryFinish => ({
    rgb,
    stock: "enamel",
    stockStrength: 0.78,
    metallic: 0.16,
    roughness: 0.63 - 0.31 * shine,
    weathering: wear,
    weatheringScale: 0.43,
    clearFinish: 0.48 * shine,
  });
  const alloy = (rgb: number): GalleryFinish => ({
    ...platedAlloy(rgb, shine, wear * 0.66),
    stock: "metal",
    stockStrength: 0.67,
    weatheringScale: 0.39,
  });
  const lit = (rgb: number, emission: number, brightness: number): GalleryFinish => ({
    rgb: brightness ? rgb : 0x172025,
    roughness: 0.24,
    emission: (emission * brightness) / 100,
  });
  const finishes: Record<Finish, GalleryFinish> = {
    shell: enamel(p.enamel),
    band: enamel(p.band),
    trim: alloy(0xb1afa6),
    steel: alloy(0x787d80),
    panel: alloy(p.panel),
    dark: alloy(0x32333a),
    black: { rgb: 0x12151c, roughness: 0.77 },
    marker: enamel(p.marker),
    casing: { ...enamel(0x69716c), metallic: 0.14, roughness: 0.64, stockStrength: 0.58 },
    legend: { rgb: 0xb5b39a, metallic: 0.03, roughness: 0.78, emission: 0.13 },
    fabric: { rgb: p.cushion, roughness: 0.856 },
    glass: {
      rgb: p.glass,
      opacity: p.opacity / 100,
      roughness: 0.104,
      metallic: 0.075,
      clearFinish: 0.78,
    },
    cyan: lit(dashboard.cyan.rgb, dashboard.cyan.emission, p.instruments),
    amber: lit(dashboard.amber.rgb, dashboard.amber.emission, p.instruments),
    jade: lit(dashboard.jade.rgb, dashboard.jade.emission, p.instruments),
    guideGlow: lit(0x54aeb7, 0.31, p.instruments),
    guideGlowAmber: lit(0xb1794a, 0.31, p.instruments),
    glow: lit(p.light, engine, p.power),
  };
  return Object.fromEntries(
    Object.entries(finishes).map(([key, value]) => [paint(key as Finish), value]),
  );
}
/** Isolated manifest; never mutate the application worker registry. */
export async function arrowInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.19.0-arrow.1",
    symbols: [...starWarsManifest.symbols, ...arrowSymbols],
  };
}
/** @param p - A potentially part-deployed model. The folded leg is the
 * neutral position for the real-time system. Apply the hinge stroke
 * about the initial elevated pin, then let gravity settle the keel.
 * The separate canopy stroke inherits the whole-ship translation. */
function joints(p: P) {
  const f = frame(p),
    k = scale(p),
    lift = 1.92 - f.h;
  const fall = { kind: "translate", delta: mul([0, -f.lift, 0], k), phase: settle } as const;
  const groups: GalleryJoint["motions"][number][] = [{ root: "keel", ...fall }];
  for (const leg of f.legs) {
    const root = leg.id + ".leg";
    groups.push(
      {
        root,
        kind: "hinge",
        axis: across,
        pivot: mul(add(leg.top, [0, lift, 0]), k),
        radians: -leg.travel,
        phase: deploy,
      },
      { root, ...fall },
    );
  }
  return galleryArticulation([
    {
      id: "park",
      label: "Landing gear",
      initial: p.park / 100,
      durationTicks: 109,
      endpointLabels: ["Flight", "Parked"],
      motions: groups,
      fixed: ["canopy"],
    },
    {
      id: "hatch",
      label: "Cockpit canopy",
      initial: p.canopy / 86,
      durationTicks: 54,
      endpointLabels: ["Closed", "Open"],
      motions: [
        {
          root: "canopy",
          kind: "hinge",
          axis: front,
          pivot: mul(f.hinge, k),
          radians: radians(-86),
        },
      ],
    },
  ]);
}

/** @param values - Checked gallery fields. @param context - Independent curve
 * budget. @returns The live model; omitted instrument faces cannot be lit. */
async function build(values: GalleryValues, context?: GalleryBuildContext): Promise<GalleryModel> {
  const { lod = "near", ...raw } = values,
    p = decodeArrowParameters(raw);
  const level = levels.findIndex((row) => row.value === lod);
  if (level < 0) throw RangeError("Invalid Arrow detail");
  const motion = joints(p);
  const model = motion.publish(
    await buildGalleryProvider(
      await arrowInspectionManifest(),
      linkArrow,
      p,
      level,
      p.detailSeed,
      arrowFinishes(p),
      undefined,
      "standard",
      (construction) => {
        motion.capture(construction);
      },
      context?.geometryQuality,
    ),
  );
  const hatch = model.mechanisms?.controls.find((c) => c.id === "hatch");
  if (!hatch) throw Error("Missing drawn Arrow canopy");
  const panels = [
    "instrument0.readout",
    "instrument1.readout",
    "instrument2.readout",
    "instrument3.readout",
  ];
  if (p.detailedCockpit)
    panels.splice(
      0,
      panels.length,
      "live.lamp.threat",
      "live.lamp.boost",
      "live.lamp.damage",
      "live.lamp.brake",
      "live.lamp.fire",
      "live.lamp.power.relay",
      "live.lamp.contact.guard",
      "live.lamp.power.tape",
      "live.lamp.boost.tape",
      "live.lamp.contact",
      "live.lamp.threat.tape",
      "live.lamp.boost.jewels",
      "live.lamp.damage.jewels",
    );
  if (!p.detailedCockpit && level === 0 && p.displays)
    for (const side of ["port", "starboard"])
      for (let i = 0; i < 8; i++) panels.push(side + ".display.bar" + String(i));
  return {
    ...model,
    ...(p.detailedCockpit &&
      level < 2 && {
        cameraLocations: [
          {
            id: "interceptor-pilot",
            label: "Pilot: flight instruments",
            description:
              "From the physical seat across the port scope, target hood and energy instruments.",
            eye: mul(frame(p).eye, scale(p)),
            target: mul(frame(p).at(0, 0.35, 0.68), scale(p)),
            fov: 1.08,
            owners: ["live.screen.radar", "live.screen.target"],
          },
          {
            id: "interceptor-controls",
            label: "Pilot: switch banks and grips",
            description:
              "Look down from the real pilot eye to see both instrument bank guards and the two hand controls.",
            eye: mul(frame(p).eye, scale(p)),
            target: mul(frame(p).at(0, 0.24, 0.38), scale(p)),
            fov: 1.25,
            owners: ["console.guardedBank", "live.stick", "live.throttle"],
          },
        ],
      }),
    motionParents: hatch.outputs.map(({ part }) => ({ part, parent: "keel" })),
    emissionControls: [
      {
        kind: "emission",
        id: "power",
        path: ["engines"],
        label: "Engine power",
        durationTicks: 30,
        initial: p.power / 100,
        coldReflectance: 0.043,
        ratings: [{ material: paint("glow"), emission: engine, rgb: p.light }],
        parts: [
          "port.light",
          "starboard.light",
          "port.upper.lamp",
          "port.lower.lamp",
          "starboard.upper.lamp",
          "starboard.lower.lamp",
        ],
      },
      ...(level < 2
        ? [
            {
              kind: "emission" as const,
              id: "light",
              path: ["cockpit"],
              label: "Panel lighting",
              durationTicks: 14,
              initial: p.instruments / 100,
              coldReflectance: 0.055,
              ratings: [
                { material: paint("cyan"), ...dashboard.cyan },
                { material: paint("amber"), ...dashboard.amber },
                { material: paint("jade"), ...dashboard.jade },
              ],
              parts: panels,
            },
          ]
        : []),
    ],
  };
}
/** Presets are fully editable examples, never branches in the drawing. */
const preset = (name: string, description: string, patch: Partial<P> = {}) => ({
  name,
  description,
  values: { ...arrowDefaults, ...patch, lod: "near" },
});
export const arrowGallery = {
  id: "a-wing",
  name: arrowName,
  category: "Vehicles",
  featured: true,
  description:
    "Notched Alliance arrowhead with a glazed single-seat cockpit, four stabilizers and a pair of ringed engines.",
  tags: ["Star Wars", "Alliance", "A-wing", "Starfighter", "Spacecraft"],
  fields: [
    ...arrowFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    preset(
      "Alliance · Red flight",
      "Warm white wings, deep red centre, two yellow exhausts and four smaller lights.",
    ),
    preset(
      "Alliance · Boarding",
      "Parked with three landing pads, raised hatch and dark exhausts.",
      { park: 100, canopy: 86, power: 0, wear: 36, polish: 63 },
    ),
    preset(
      "Patrol · Arctic",
      "Cold-blue spine, wider shoulders, canted fins and high-contrast markings.",
      {
        band: 0x22537b,
        enamel: 0xd7dee1,
        panel: 0x3b3c41,
        tips: true,
        span: 107,
        cant: 8,
        bands: 6,
        ribsAft: 18,
        light: 0xa5d9ff,
        wear: 23,
        polish: 66,
        cushion: 0x363634,
        detailSeed: 913,
        beam: 4.23,
        notch: 0.75,
        spacing: 2.51,
      },
    ),
    preset(
      "Depot · Moss",
      "Compact weathered airframe, worn olive paint and auxiliary readouts removed.",
      {
        park: 100,
        power: 0,
        canopy: 62,
        instruments: 0,
        span: 91,
        skirt: 87,
        beam: 3.84,
        slide: 38,
        grips: 406,
        displays: false,
        stance: 1.59,
        ribs: 9,
        bays: 9,
        band: 0x576645,
        wear: 88,
        polish: 18,
        tips: true,
        detailSeed: 2962,
        sweep: 75,
        nose: 1.2,
      },
    ),
    preset(
      "Interceptor · Flight instruments",
      "Pilot installation with port stalk scope, trapezoid target hood and live controls.",
      { detailedCockpit: true },
    ),
  ],
  geometryQuality: true,
  build,
  buildGeometry: build,
} satisfies GalleryBuilder;
