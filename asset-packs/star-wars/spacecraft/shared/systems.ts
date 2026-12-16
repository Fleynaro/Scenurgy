import {
  emissionRating,
  type GalleryBuilder,
  type GalleryBuildContext,
  type GalleryTextureQuality,
  type GalleryEmissionControl,
  type GalleryEmissionRating,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { etaLampEmission } from "../ships/eta-2-jedi-starfighter/preview";
import { starKey } from "../ships/cruiser/identity";
import { shoulderPoses } from "../ships/venator/refit-poses";
import { driveParts } from "../ships/venator/drives";
import { driveStations } from "../ships/star-destroyer/drive-layout";
import { finishes } from "../ships/star-destroyer/materials";
import { cruiserDrives, cruiserIrises, flagshipDrives } from "./rebel-drives";
import type { frames } from "./fracture/frames";

type Frame = keyof typeof frames | "venator";
const pair = (...names: string[]) => names.flatMap((name) => ["port." + name, "starboard." + name]);
const coat = (name: string, emission: number, rgb?: number): GalleryEmissionRating => ({
  material: starKey(name),
  emission,
  ...(rgb !== undefined && { rgb }),
});

/** The Imperial provider substitutes the same dark alloy for three distinct
 * lenses in its cold preset. Match the semantic slots, not other grey metal
 * on the same nozzle. Four dark auxiliary bells are not wired to this bus. */
const imperial = driveStations
  .filter((d) => d.main)
  .flatMap((d) => [d.id + ".nozzle", d.id + ".emitter"]);
function primaryRatings(on: boolean) {
  return ["rim", "ion", "core"].map((key) => {
    const material = starKey("imperial-" + key);
    const rated = finishes[material];
    if (!rated?.emission) throw Error("Missing Imperial lamp rating");
    return on
      ? coat("imperial-" + key, rated.emission)
      : {
          ...coat("imperial-dark", rated.emission, rated.rgb),
          slots: imperial.map((owner) => owner + "." + key),
        };
  });
}

/** Only explicitly drawn emitters are powered. The material functions also
 * produce dark presets, so reading the already attenuated emission back as
 * its maximum would silently cap a dim ship and permanently disable cold ones.
 * Keep selectors and normalized rating conversions here in the pack; the
 * player sees only exact part, surface and material identifiers. */
function circuit(frame: Frame, p: GalleryValues): GalleryEmissionControl | undefined {
  const power = (
    parts: readonly string[],
    initial: number,
    ratings: readonly GalleryEmissionRating[],
    label = "Engine power",
    path = "engines",
  ): GalleryEmissionControl => ({
    kind: "emission",
    id: "power",
    path: [path],
    label,
    initial,
    durationTicks: 32,
    coldReflectance: 0.055,
    parts,
    ratings,
  });
  const pct = (key: string) => Number(p[key]) / 100;
  const twin = (
    parts: readonly string[],
    prefix: string,
    ion: number,
    core: number,
    initial = pct("engineGlow"),
  ) => power(parts, initial, [coat(prefix + "ion", ion), coat(prefix + "core", core)]);
  const lens = (parts: string[], name: string, max: number, key = "exhaust", color = "glowColor") =>
    power(parts, pct(key), [coat(name, max, Number(p[color]))]);
  switch (frame) {
    case "mc80":
      // The Models slider goes to 140%; normalize once, not once per layer.
      return power([...cruiserDrives, ...cruiserIrises], pct("glow") / 1.4, [
        coat("mc80.engine", 1.67 * 1.4),
        coat("mc80.drive-rings", 2.87 * 1.4),
      ]);
    case "mc75":
      return power(flagshipDrives, 1, [coat("mc75.drive", 0.83)]);
    // The EF76 drawing supplies its own circuit for its seven optical discs.
    case "arclight":
      return twin(["engines"], "", 1.8, 1.6, 1);
    case "venator":
      return twin(driveParts, "vnt-", 1.6, 1.9);
    case "hand":
      return twin(["engines"], "ih-", 1.68, 2.1);
    case "falcon":
      return twin(["engines"], "mf-", 1.45, 1.68);
    case "munificent":
      return twin(
        ["upper", "portInner", "starboardInner", "portOuter", "starboardOuter"].map(
          (name) => "engines." + name + ".nozzle.core",
        ),
        "mun-",
        1.21,
        2.35,
      );
    case "imperial":
      return power(imperial, p.engineGlow ? 1 : 0, primaryRatings(!!p.engineGlow));
    case "acclamator":
      return lens(
        pair("drive.lens", "aux.lens"),
        "acclamator-coat.glow",
        2.9,
        "driveLight",
        "throat",
      );
    case "lucrehulk":
      return lens(
        [...pair("drive.disk"), "drive.disk"],
        "lucrehulk-coat.glow",
        2.9,
        "driveLight",
        "throat",
      );
    case "eta": {
      // The original lens paint includes standby output. Transfer actual
      // brightness at hand-off; the live slider is linear down to black.
      const maximum = etaLampEmission(100);
      return power(
        ["left.pod.glow", "right.pod.glow"],
        p.exhaust ? etaLampEmission(Number(p.exhaust)) / maximum : 0,
        [coat(p.exhaust ? "eta2-coat.lamp" : "eta2-coat.joint", maximum, Number(p.glowColor))],
      );
    }
    case "delta":
      return lens(pair("engine.aperture"), "delta7-coat.exhaust", 3.9, "power");
    case "arc":
      return lens(pair("pod.glow"), "arc170-coat.exhaust", 3.9, "power");
    case "ywing":
      return lens(pair("pod.drive"), "btla4-coat.exhaust", 3.9, "power");
    // Instruments use this exact same signal lacquer. Only the two aft
    // drive occurrences respond; cockpit lamps and stage lights stay put.
    case "fighter":
    case "interceptor":
    case "bomber":
      return lens(["left.light", "right.light"], "tie.paint.signal", 3.2, "signal", "signalColor");
    case "lambda":
      return lens(pair("drive0", "drive1"), "lambda-coat.drive", 3.7);
    case "xwing":
      return lens(pair("lower.pod.light", "upper.pod.light"), "t65-coat.glow", 3.7);
    case "firespray":
      return lens(["bar.core", ...pair("jet.core")], "firespray-coat.drive", 3.8);
    case "n1":
      return lens(pair("jet"), "n1-v2-coat.drive", 3.3, "exhaust", "driveColor");

    // Do not present instrument lamps, optical sensors or a chrome tail
    // finial as thrust. These ships own separate, honestly named circuits.
    case "laat":
      return power(
        ["forward.readout", "upper.readout", ...pair("readout")],
        pct("displayPower"),
        [coat("laatCabin.signal", 1.87, 0xffae43), coat("laatCabin.window", 1.78, 0x5ee2f7)],
        "Panel illumination",
        "cockpit",
      );
    case "vulture":
      return power(
        ["vulture.dome.port", "vulture.dome.starboard"],
        Number(p.glow) / 3,
        [coat("vulture.finish.light", 3)],
        "Optical lenses",
        "dome",
      );
    case "royal":
      return power(
        pair("pod.light"),
        1,
        [coat("nubian-finish-light", 1.8)],
        "Position lights",
        "nacelles",
      );
    default:
      return undefined; // Stations and providers that already declare their own circuits.
  }
}

/** Optional sections and representation cuts never retain phantom owners.
 * This is one pass at build time; no name scans, model rebuild, geometry
 * edits, new lights or material searches occur when moving the slider. */
function fit(model: GalleryModel, c: GalleryEmissionControl): GalleryModel {
  const pending = new Set(c.parts);
  for (const m of model.meshes) {
    if (!pending.size) break;
    if (m.surfaces?.length) {
      for (const f of m.surfaces) {
        const part = f.sourcePart ?? f.part;
        if (pending.has(part) && emissionRating(c, m, f.slot)) pending.delete(part);
      }
    } else if (pending.has(m.part) && emissionRating(c, m)) pending.delete(m.part);
  }
  const parts = c.parts.filter((id) => !pending.has(id));
  return parts.length
    ? { ...model, emissionControls: [...(model.emissionControls ?? []), { ...c, parts }] }
    : model;
}

/** Install against the exact admitted Models drawing; this is not a second
 * ship provider. In particular no pinned World construction is changed. */
export function liveSpacecraft(card: GalleryBuilder, frame: Frame): GalleryBuilder {
  const projectBuild = (built: ReturnType<GalleryBuilder["build"]>, input: GalleryValues) => {
    const project = (model: GalleryModel) => {
      const p = { ...card.presets[0]?.values, ...input };
      const c = circuit(frame, p);
      const fitted = c ? fit(model, c) : model;
      return frame === "venator" ? shoulderPoses(fitted, p) : fitted;
    };
    return "then" in built ? built.then(project) : project(built);
  };
  // Project controls onto this exact set of ranges, even when the inspector
  // rebuilt with a different tessellation. Never use a dry model as a proxy.
  const geometry = card.buildGeometry?.bind(card);
  const inspect = card.buildInspection?.bind(card);
  return {
    ...card,
    build(input) {
      return projectBuild(card.build(input), input);
    },
    ...(geometry
      ? {
          buildGeometry(input: GalleryValues, context: GalleryBuildContext) {
            return projectBuild(geometry(input, context), input);
          },
        }
      : {}),
    ...(inspect
      ? {
          buildInspection(
            input: GalleryValues,
            quality: GalleryTextureQuality,
            context?: GalleryBuildContext,
          ) {
            return projectBuild(
              context ? inspect(input, quality, context) : inspect(input, quality),
              input,
            );
          },
        }
      : {}),
  };
}
