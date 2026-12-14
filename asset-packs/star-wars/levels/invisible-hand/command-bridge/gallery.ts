import { interiorStage } from "../../shared/interior-stage";
import { checkedGalleryValues, type GalleryBuilder, type GalleryPreset } from "@scenurgy/asset-sdk";
import { bridgeSky } from "../bridge-sky";
import {
  bridgeShellDefaults,
  bridgeShellFields,
  type BridgeEdits,
  type BridgeShellPart,
  type BridgeLod,
  type BridgeShellControls,
} from "./controls";
import { buildBridgeShellPart } from "./assembly";

// Historical 54-field settings describe a genuinely flat deck. Supply
// additions only on file import; the new preset retains its reference rise.
const flatAdditions = {
  rise: 0,
  landing: bridgeShellDefaults.landing,
  rampRun: bridgeShellDefaults.rampRun,
  rampWidth: bridgeShellDefaults.rampWidth,
  rampTreads: bridgeShellDefaults.rampTreads,
};

type Choice = readonly [string, string, BridgeEdits];
const samples: Record<BridgeShellPart, readonly Choice[]> = {
  shell: [
    ["Forward bridge", "Green deck guides, raked pressure visor and an open crew connection.", {}],
    [
      "Closed watch",
      "The circular pressure leaf and its locking collars physically close the aft entry.",
      { sealed: true, profile: "round", glow: 1.7, doorWidth: 4.5, doorHeight: 3.75 },
    ],
    [
      "Inspection",
      "Clip the visor and roof in the preview; neither geometry nor contact is lost.",
      { cutaway: true, spaceView: false },
    ],
    [
      "Deep survey",
      "Long hull with cold blue indicators and fewer, broader visor divisions.",
      {
        width: 21,
        depth: 25.5,
        height: 6.5,
        forward: 2,
        nose: 0.72,
        guide: 0x56dfff,
        grillePairs: 1,
        taper: 0.095,
        profile: "vault",
        doorHeight: 4.4,
        iron: 0x5c4c46,
      },
    ],
  ],
  visor: [
    ["Pressure visor", "Flared glazing band with separate upper and lower panes.", {}],
    [
      "Pierced brow",
      "Narrower panels, secondary cheek posts and a higher belt.",
      { sides: 4, corners: 2, forward: 5, belt: 0.6, mullion: 0.21, opacity: 0.27, flaring: 0.065 },
    ],
  ],
  bulkhead: [
    ["Crew transfer", "Native Levels jamb, paired service bays and lit buttresses.", {}],
    [
      "Sealed gate",
      "Static lock mechanism and solid pressure leaf.",
      { sealed: true, profile: "round", doorWidth: 4.7, doorHeight: 3.95, locks: 11 },
    ],
    [
      "Vaulted threshold",
      "Warm brace strips, open vault and wider cheeks.",
      { width: 31, profile: "vault", doorWidth: 4.5, conduits: 5, light: 0xffbc6d, pylon: 0.45 },
    ],
  ],
};
const sheets = {
  shell: new URL("./presets.jpg", import.meta.url).href,
  visor: new URL("./visor/presets.jpg", import.meta.url).href,
  bulkhead: new URL("./bulkhead/presets.jpg", import.meta.url).href,
};
/** @param kind - Physical component. @returns Its own Models card. Shared
 * parameters are retained only when the selected topology consumes them. */
function card(kind: BridgeShellPart, title: string): GalleryBuilder {
  const fields = bridgeShellFields.filter((f) => {
    if (kind === "shell") return true;
    if (f.key === "lod") return true;
    if (f.group === "Finish")
      return !(
        kind === "bulkhead"
          ? ["tint", "opacity", "guide", "paving", "cap"]
          : ["signal", "guide", "paving", "cap", "paint"]
      ).includes(f.key);
    if (kind === "visor") return f.group === "Visor" || f.group === "Hull" || f.key === "spaceView";
    return (
      f.group === "Services" ||
      f.group === "Passage" ||
      ["width", "depth", "height", "flaring", "taper", "belt", "sill"].includes(f.key)
    );
  });
  const presets = samples[kind].map<GalleryPreset>(([name, description, edits]) => {
    const values = { ...bridgeShellDefaults, ...edits };
    return {
      name,
      description,
      values: checkedGalleryValues(
        { fields },
        Object.fromEntries(fields.map((f) => [f.key, values[f.key as keyof BridgeShellControls]])),
      ),
    };
  });
  return {
    id: "invisible-hand-bridge-shell" + (kind === "shell" ? "" : "-" + kind),
    name: "Invisible Hand · " + title,
    description: presets[0]?.description ?? title,
    category: "Levels",
    tags: ["Star Wars", "Invisible Hand", "Command bridge", "Architecture"],
    fields,
    ...(kind === "shell"
      ? {
          previousSettings: [
            {
              fields: fields.filter((f) => !Object.hasOwn(flatAdditions, f.key)),
              additions: flatAdditions,
            },
          ],
        }
      : {}),
    presets,
    presetSheet: {
      url: sheets[kind],
      columns: kind === "shell" ? 2 : presets.length,
      aspect: 16 / 9,
    },
    async build(values) {
      const c = checkedGalleryValues({ fields }, values) as BridgeEdits,
        lod = c.lod as BridgeLod;
      const r = await buildBridgeShellPart(kind, lod, c);
      const { width, height, depth, glow, light, cutaway } = r.plan.c;
      const stage =
        kind === "shell"
          ? interiorStage({ width, height, depth, glow, tint: light, cutaway, heading: Math.PI })
          : { profile: "deck" as const };
      if (c.spaceView && !c.cutaway)
        return {
          stage,
          presentation: "space",
          meshes: [...r.meshes, bridgeSky(lod, c.seed)],
          facts: r.facts,
        };
      return { meshes: r.meshes, facts: r.facts, stage };
    },
  };
}
export const bridgeShellCards = [
  card("shell", "Command Bridge Shell"),
  card("visor", "Bridge pressure visor"),
  card("bulkhead", "Bridge aft bulkhead"),
];
