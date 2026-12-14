import { levelView } from "../../shared/view";
import { hallStudy } from "../study";
import type { GalleryBuilder, GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { starfieldDome } from "../../shared/preview-sky";
import type { HallDetail } from "../halls/controls";
import type { TempleHall } from "../halls/kit/seal";
import { buildStackHall, stackProfile } from "./stack-hall";
import { buildBeaconRoom, beaconProfile } from "./beacon-room";
import { buildBriefingRoom, briefingProfile } from "./briefing-room";
import { buildAnalysisRoom, analysisProfile } from "./analysis-room";
import { buildTerminalColonnade, terminalProfile } from "./terminal-colonnade";
import { buildBlueColonnade, blueProfile } from "./blue-colonnade";
export {
  buildStackHall,
  stackProfile,
  buildBeaconRoom,
  beaconProfile,
  buildBriefingRoom,
  briefingProfile,
  buildAnalysisRoom,
  analysisProfile,
  buildTerminalColonnade,
  terminalProfile,
  buildBlueColonnade,
  blueProfile,
};
export { recordBank } from "./stack-hall";
export { beaconStation } from "./beacon-room";
export { holoProjector, projectionScreen } from "./briefing-room";
export { laboratoryCore, suspendedAnalyzer } from "./analysis-room";
export { instrumentPier, pedestalScreen } from "./colonnade";
export { flutedPier } from "./blue-colonnade";

/** Keep native seam/contact evidence available to tests and Level clients.
 * Only the resident optical projection travels to the Models inspector.
 * Presets are sparse parameter edits, never selectors in a generator. */
function edition<P extends GalleryValues>(
  key: string,
  name: string,
  description: string,
  spec: { fields: GalleryField[]; resolve: (edits?: Partial<P>) => P },
  build: (lod: HallDetail, edits?: Partial<P>) => Promise<TempleHall>,
  url: string,
  edits: readonly (readonly [string, string, Partial<P>])[],
) {
  const id = "jedi-temple-" + key;
  const card: GalleryBuilder = {
    id,
    name,
    description,
    category: "Levels",
    heavy: true,
    tags: ["Jedi Temple", "Coruscant", "Levels", "architecture", key],
    fields: spec.fields,
    presetSheet: { url, columns: 3, aspect: 16 / 9 },
    presets: [
      { name, description, values: spec.resolve() },
      ...edits.map(([name, description, delta]) => ({
        name,
        description,
        values: spec.resolve(delta),
      })),
    ],
    async build(values, project = levelView) {
      const c = spec.resolve(values as Partial<P>);
      const lod = c.lod as HallDetail;
      const source = await build(lod, c);
      const { meshes, facts } = source;
      const stage = hallStudy(c);
      return project(
        c.nightSky
          ? {
              presentation: "space",
              meshes: [...meshes, starfieldDome(lod, Number(c.seed))],
              facts,
              stage,
            }
          : { meshes, facts, stage },
        source,
      );
    },
  };
  return { id, build, card };
}

/** These parts can be arranged in any order; no adjacency is inferred
 * from the screenshot filenames or the order of the Models library. */
export const jediAnnexBuilders = [
  edition(
    "stack-hall",
    "Jedi Archives · Stack Hall",
    "Deep green record banks with transverse service aisles and a solid stone floor.",
    stackProfile,
    buildStackHall,
    new URL("./stack-hall/presets.jpg", import.meta.url).href,
    [
      [
        "Cobalt aisle",
        "One pair, broad central aisle and a second threshold.",
        {
          banks: 1,
          depth: 19,
          aisle: 5,
          thickness: 2.2,
          rows: 17,
          coolLight: 0x4f93e7,
          occupancy: 0.62,
          rearExit: true,
        },
      ],
      [
        "Amber index",
        "Three pairs of short stacks in a low amber-lit room.",
        {
          depth: 27,
          height: 7.4,
          banks: 3,
          rows: 14,
          cells: 9,
          coolLight: 0xe59747,
          inlay: 0x523330,
          wall: 0x735049,
        },
      ],
    ],
  ),
  edition(
    "beacon-room",
    "Jedi Temple · Beacon Room",
    "Two recessed terminal banks flanking a raised axial walkway.",
    beaconProfile,
    buildBeaconRoom,
    new URL("./beacon-room/presets.jpg", import.meta.url).href,
    [
      [
        "Compact relay",
        "One equipped wall; two monitors and a shallow bay.",
        {
          width: 13,
          decks: 1,
          screenPairs: 1,
          drop: 0.36,
          steps: 3,
          coolLight: 0xffb872,
          inlay: 0x725c4d,
        },
      ],
      [
        "Through station",
        "Broad bridge, long stairs, open opposite end.",
        {
          depth: 13,
          width: 17,
          steps: 5,
          drop: 0.75,
          spine: 4.4,
          screenPairs: 4,
          rearExit: true,
          wall: 0x516073,
          trim: 0x91b3ca,
        },
      ],
    ],
  ),
  edition(
    "briefing-room",
    "Jedi Temple · Briefing Room",
    "Descending entry, curved benches, glass display and a static star projection.",
    briefingProfile,
    buildBriefingRoom,
    new URL("./briefing-room/presets.jpg", import.meta.url).href,
    [
      [
        "Teaching stage",
        "Small seminar with the projector idle.",
        { ranks: 2, seats: 6, globe: 0, fins: 7, drop: 1.55, steps: 10, fabric: 0x344a73 },
      ],
      [
        "Lower gallery",
        "Offset screen leaves a second route open at stage level.",
        {
          width: 19,
          depth: 21,
          height: 7,
          ranks: 6,
          seats: 12,
          rearExit: true,
          steps: 15,
          drop: 2.25,
          globe: 1.9,
          tilt: -32,
          coolLight: 0x99ead0,
        },
      ],
    ],
  ),
  edition(
    "analysis-room",
    "Jedi Temple · Laboratory",
    "Analysis well with a recessed core, suspended instruments and a lit perimeter.",
    analysisProfile,
    buildAnalysisRoom,
    new URL("./analysis-room/presets.jpg", import.meta.url).href,
    [
      [
        "Single sensor",
        "One scanner on a compact, shallow well.",
        {
          well: 3.4,
          drop: 0.62,
          probes: 1,
          ticks: 54,
          core: 0.94,
          wall: 0xa1968a,
          coolLight: 0xd67242,
        },
      ],
      [
        "Survey lab",
        "Five instruments, deep well and double access.",
        {
          well: 4.8,
          width: 18,
          depth: 18,
          probes: 5,
          steps: 7,
          bands: 9,
          drop: 1.14,
          ticks: 122,
          rearExit: true,
          wall: 0x394050,
          softLight: 0x84ddb2,
        },
      ],
    ],
  ),
  edition(
    "terminal-colonnade",
    "Jedi Temple · Terminal Colonnade",
    "Curved metal feet, guide lamps and independent blue readouts.",
    terminalProfile,
    buildTerminalColonnade,
    new URL("./terminal-colonnade/presets.jpg", import.meta.url).href,
    [
      [
        "Return toward +X",
        "Quarter turn toward +X with a second side connection.",
        { turn: 1, sidePort: 1, returnLength: 15, piers: 6 },
      ],
      [
        "Return toward −X",
        "A warm passage with kiosks along the return.",
        {
          turn: -1,
          returnLength: 10,
          interval: 1,
          coolLight: 0xebae6b,
          inlay: 0x885b3e,
          markers: 10,
        },
      ],
    ],
  ),
  edition(
    "blue-colonnade",
    "Jedi Temple · Blue-Runner Colonnade",
    "A woven runner, dark fluting, stone shoulders and short wall lanterns.",
    blueProfile,
    buildBlueColonnade,
    new URL("./blue-colonnade/presets.jpg", import.meta.url).href,
    [
      [
        "Ochre corner",
        "−X elbow and opposing spur; narrow ochre runner.",
        { turn: -1, sidePort: 1, runnerWidth: 1.8, fabric: 0x995331, flutes: 8, wall: 0xaa9d83 },
      ],
      [
        "Long return",
        "Six pairs of piers and a deep teal carpet.",
        { turn: 1, piers: 6, depth: 30, returnLength: 21, bevel: 0.24, fabric: 0x1b6069 },
      ],
    ],
  ),
] as const;
/** Register inspector cards with the same package identity as the other
 * three Temple families. All roles already belong to jediHallSymbols. */
export function jediAnnexCards(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  if (!manifest.namespace || !manifest.version) throw RangeError("Missing Temple pack identity");
  return jediAnnexBuilders.map((b) => b.card);
}
