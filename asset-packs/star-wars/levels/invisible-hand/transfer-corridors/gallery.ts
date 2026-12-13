import { interiorStage } from "../../shared/interior-stage";
import { passageStudy } from "./study";
import { buildTransferJunction } from "./junction";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import {
  examples,
  fieldsFor,
  serviceRun,
  transferControls,
  type Detail,
  type TransferPart,
} from "./controls";
import { buildTransferCorridor, buildTransferPart } from "./build";

/** No preset tags reach the geometry code: the chamber entrance can have
 * cool-white service grilles and a single uncovered bronze rack just as
 * easily as the reference rows. */
const catalog = {
  junction: examples("junction", [
    [
      "Starboard transfer",
      "Three fitted Levels links and an open chamfered junction.",
      { ...serviceRun, length: 6.4, branchWidth: 5.1, branchHeight: 4.1 },
    ],
    [
      "Four-way landing",
      "Narrower arched cross passages and a square approach.",
      {
        length: 5.4,
        width: 5,
        profile: "square",
        endProfile: "chamfer",
        branchProfile: "arch",
        branchWidth: 3.1,
        left: true,
        right: true,
        cutaway: true,
      },
    ],
  ]),
  corridor: examples("corridor", [
    ["Lift transfer", "Warm threshold strips, bronze service wells and inset deck roundels.", {}],
    [
      "Ship service spine",
      "A wider cool-lit gallery with dark arch haunches, hydraulic banks and amber lenses.",
      { ...serviceRun, length: 12.8 },
    ],
    [
      "Bent maintenance adapter",
      "An ascending arc from a broad chamfered opening to a narrower round trunk.",
      {
        ...serviceRun,
        width: 5.2,
        height: 3.9,
        length: 13,
        turn: -70,
        rise: 1.1,
        endWidth: 3.3,
        endHeight: 3.2,
        endProfile: "round",
        cutaway: true,
      },
    ],
    [
      "Stepped upper landing",
      "Two deck elevations with a slanted stair flight and pale nosing strips.",
      {
        turn: 32,
        rise: 2.6,
        stairs: true,
        length: 11.2,
        width: 5.4,
        endProfile: "arch",
        pitch: 2.8,
        glow: 1.65,
        cutaway: true,
      },
    ],
    [
      "Port inspection cut",
      "Same optical assembly, with only the upper and starboard ranges masked.",
      { cutaway: true },
    ],
  ]),
  panel: examples("panel", [
    ["Brass inspection recess", "A single gold cartridge and two access hatches.", {}],
    ["Hydraulic wall", "Four metal elements and a central dark vent.", serviceRun],
    [
      "Idle hatch",
      "No cartridges, paired small hatches and a passive return.",
      { canisters: 0, ports: 2, markers: 1, wall: 0x61604f },
    ],
  ]),
  rib: examples("rib", [
    ["Transfer lintel", "Warm twin downlights.", {}],
    ["Service arch", "Deep blue haunches with oval call lights.", serviceRun],
  ]),
  grille: examples("grille", [
    ["Warm slatted bank", "Two rows of stacked covers.", {}],
    ["Cool ceiling bank", "Wide divided white strip lights.", serviceRun],
  ]),
  deck: examples("deck", [
    ["Transfer ring", "Pale interrupted ring and paired safety stencils.", {}],
    ["Service plating", "Pale plates in wide dark lanes.", serviceRun],
  ]),
};
/** @param kind - Independent tool. @param suffix - Bookmark key. @param name -
 * Inspector title. @param description - Scope. @returns Renderer-free card. */
function card(
  kind: TransferPart,
  suffix: string,
  name: string,
  description: string,
): GalleryBuilder {
  const fields = fieldsFor(kind);
  return {
    id: "invisible-hand-" + suffix,
    name: "Invisible Hand · " + name,
    description,
    fields,
    presets: catalog[kind],
    category: "Levels",
    tags: ["Star Wars", "Invisible Hand", "CIS", "corridor", "architecture"],
    heavy: kind === "corridor" || kind === "junction",
    ...(kind === "corridor" && { previewImage: new URL("./transfer.jpg", import.meta.url).href }),
    ...(kind === "junction" && {
      previewImage: new URL("./junction/landing.jpg", import.meta.url).href,
    }),
    async build(values) {
      const c = transferControls(checkedGalleryValues({ fields }, values)),
        lod = c.lod as Detail;
      const local = {
        width: c.width,
        height: c.height,
        glow: c.glow,
        tint: c.light,
        cutaway: c.cutaway,
      };
      if (kind === "corridor") {
        const { meshes, facts, run } = await buildTransferCorridor(lod, c);
        return { meshes, facts, stage: passageStudy(run, local) };
      }
      if (kind === "junction") {
        const { meshes, facts } = await buildTransferJunction(lod, c);
        return {
          meshes,
          facts,
          stage: interiorStage({ ...local, depth: c.length * 2 + c.landing, heading: Math.PI }),
        };
      }
      const { meshes, facts } = await buildTransferPart(kind, lod, c);
      return {
        meshes,
        facts,
        stage: {
          profile: "deck" as const,
          elevation: kind === "deck" ? 0.82 : kind === "grille" ? -0.44 : 0.26,
          floor: kind === "grille" ? ("none" as const) : ("panel" as const),
        },
      };
    },
  };
}
export const transferCorridorCards = [
  card(
    "corridor",
    "transfer-corridor",
    "Transfer corridor",
    "Open Levels passage with different end sections, bends, ramps and treads.",
  ),
  card(
    "panel",
    "service-panel",
    "Service panel",
    "Wall-mounted cylinder bank, inspection covers and guide lamps.",
  ),
  card("rib", "portal-rib", "Portal rib", "Chamfer hoop with oval lenses and recessed downlights."),
  card(
    "grille",
    "shoulder-grille",
    "Shoulder grille",
    "Stacked warm or cool strip banks on a raked support.",
  ),
  card(
    "deck",
    "inlay-deck",
    "Inlay deck",
    "Tiled deck cassette with configurable stencil and roundel.",
  ),
  card(
    "junction",
    "transfer-junction",
    "Transfer junction",
    "Native T or cross landing with compatible but independently sized exits.",
  ),
] satisfies readonly GalleryBuilder[];
