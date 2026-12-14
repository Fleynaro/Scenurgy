import { levelView } from "../../../shared/view";
import { interiorStage } from "../../../shared/interior-stage";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryValues,
  type GalleryPreset,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { buildModule } from "@scenurgy/levels-pack";
import { appendPalaceBay, endWall, sideWall, type BayInfill } from "./bays";
import { appendPalaceColumn, colonnade } from "./colonnade";
import {
  interiorFields,
  interiorPresets,
  palaceDefaults,
  resolveInterior,
  type InteriorControls,
  type InteriorLod,
} from "./controls";
import { installFittings } from "./kit/install";
import type { PalaceStoneAtlas } from "./kit/materials";
import { type Montage, sealInterior } from "./kit/resident";
import { PalaceKit, centre } from "./kit/stock";
import { appendPalacePavement } from "./marquetry";
import { planPalaceInterior } from "./plan";
import { appendPalaceStairs } from "./stairs";
import { appendPalaceVault } from "./vault";

export { palaceInteriorSymbols } from "./identity";
export { palaceIntent, planPalaceInterior, type PalacePlan } from "./plan";
export {
  interiorFields,
  interiorPresets,
  palaceDefaults,
  resolveInterior,
  type InteriorControls,
  type InteriorLod,
} from "./controls";
export { checkPalaceJoin, type PalaceJoin } from "./kit/join";
export { Jig, PalaceKit, centre, type Mount } from "./kit/stock";
export { assertPalaceMount } from "./kit/install";
export { verifyPalaceInterior, interiorBudget } from "./kit/resident";
export {
  appendPalaceBay,
  appendPalaceColumn,
  appendPalacePavement,
  appendPalaceStairs,
  appendPalaceVault,
};
export type { BayInfill };
/** @returns A real geometry assembly, preserving the complete shell and
 * separately marking only those faces hidden by the inspection cut. */
function materialize(k: PalaceKit, atlas?: PalaceStoneAtlas): Montage {
  const meshes = k.meshes(atlas);
  const out: Montage = {
    meshes,
    contacts: [new Float32Array(k.contacts)],
    hide: new Set(
      meshes.filter(
        (m) => m.part === "palace.front" || m.part === "palace.roof" || m.part === "palace.near",
      ),
    ),
  };
  installFittings(k, out);
  return out;
}
/** @param lod - One render level. @param input - Editable structural and
 * surface controls. @param atlas - Optional job-local textures shared by
 * several rooms. Never share the atlas across worker transfers.
 * @returns Native Levels sockets, exact traversable contacts and intact or
 * cutaway Models geometry. No neighbouring rooms or World state are created. */
export async function buildPalaceInterior(
  lod: InteriorLod = 0,
  input: Partial<InteriorControls> = {},
  atlas?: PalaceStoneAtlas,
) {
  const plan = planPalaceInterior({ ...input, lod }),
    { c, mouths } = plan,
    k = new PalaceKit(c, lod);
  k.attachments.push(...mouths.map((m) => m.port));
  appendPalacePavement(k);
  k.section = "near";
  sideWall(k, -1);
  k.section = "structure";
  sideWall(k, 1);
  endWall(k, false);
  k.section = "front";
  endWall(k, true);
  k.section = "structure";
  const flights = c.stairs ? appendPalaceStairs(k) : [];
  colonnade(k);
  k.section = "roof";
  appendPalaceVault(k);
  const out = materialize(k, atlas);
  if (c.corridor) {
    const entry = mouths.find((m) => m.socket.via === "entry");
    if (!entry) throw RangeError("No entry passage");
    const { mesh, construction, contact } = await buildModule(entry.run, c.seed, lod);
    k.parts.push(...construction.parts);
    k.slots.push(...construction.slots);
    k.attachments.push(...construction.attachments);
    out.contacts.push(contact);
    out.meshes.push(...mesh);
  }
  const room = await sealInterior(k, out);
  return {
    ...room,
    plan,
    flights,
    ports: mouths.map((m) => m.port),
    facts: { ...room.facts, "Levels openings": mouths.length },
  };
}
/** A component uses the identical authoring functions in its own frame.
 * A caller wanting a custom matrix of modules can also use PalaceKit, Jig
 * and appendPalace* directly rather than crop a giant room's triangles. */
export type PalaceComponent = "bay" | "column" | "stairs" | "pavement" | "vault";
export async function buildPalaceComponent(
  kind: PalaceComponent,
  lod: InteriorLod,
  input: Partial<InteriorControls> = {},
  fill: BayInfill = "window",
) {
  const c = resolveInterior({ ...input, lod, cutaway: false, corridor: false }),
    k = new PalaceKit(c, lod);
  switch (kind) {
    case "bay":
      appendPalaceBay(k, centre, "sample.bay", c.depth / c.bays, fill);
      break;
    case "column":
      appendPalaceColumn(k, centre, "sample.pier", c.height);
      break;
    case "stairs":
      appendPalaceStairs(k);
      break;
    case "pavement":
      appendPalacePavement(k);
      break;
    case "vault":
      appendPalaceVault(k);
      break;
    default:
      throw RangeError("Unknown construction element");
  }
  return sealInterior(k, materialize(k));
}
/** The Models orbit starts in +X,+Z. Only its disposable cutaway view is
 * turned about Y so both removed walls face the viewer; never mutate the
 * geometry attached to a real Levels mouth or the structural back buffer. */
function presentation(meshes: readonly GalleryMesh[]) {
  const turned = (a: Float32Array) => a.map((v, i) => (i % 3 === 1 ? v : -v));
  return meshes.map((m) => ({
    ...m,
    positions: turned(m.positions),
    ...(m.normals ? { normals: turned(m.normals) } : {}),
  }));
}
const gallery: GalleryBuilder = {
  id: "theed-palace-interiors",
  name: "Theed Palace Interiors",
  category: "Levels",
  heavy: true,
  tags: ["Star Wars", "Naboo", "Theed", "Levels", "interior", "foyer", "throne", "hall"],
  description:
    "Compose patterned walls, arches, working passage openings, columns, stair flights and independently mounted furnishings.",
  fields: interiorFields,
  presets: interiorPresets,
  presetSheet: {
    url: new URL("./presets.jpg", import.meta.url).href,
    columns: 2,
    aspect: 1440 / 855,
  },
  async build(v: GalleryValues, project = levelView) {
    const c = checkedGalleryValues(this, v) as InteriorControls;
    const source = await buildPalaceInterior(c.lod as InteriorLod, c);
    const { meshes, facts } = source;
    return project(
      {
        meshes: c.cutaway ? presentation(meshes) : meshes,
        facts,
        stage: interiorStage({
          width: c.width,
          height: c.height,
          depth: c.depth,
          cutaway: c.cutaway,
          glow: c.lamps ? 1 : 0,
          sky: "day",
        }),
      },
      source,
    );
  },
};
export default gallery;
type Example = [string, InteriorControls, BayInfill?];
/** Keep custom elements in their own Models cards without making them depend
 * on the inspector. Only meaningful controls appear on each component. */
function component(
  kind: "stairs" | "column" | "bay",
  name: string,
  keys: string[],
  examples: Example[],
): GalleryBuilder {
  const fields = interiorFields.filter(
    (f) => keys.includes(f.key) || f.group === "Palette" || f.key === "lod",
  );
  if (kind === "bay")
    fields.push({
      key: "fill",
      label: "Bay infill",
      kind: "select",
      options: ["window", "door", "panel"].map((value) => ({ label: value, value })),
    });
  const presets = examples.map(
    ([label, c, fill]): GalleryPreset => ({
      name: label,
      description: "Adjust this independent " + kind + " module.",
      values: Object.fromEntries(
        fields.map((f) => [
          f.key,
          f.key === "fill" ? (fill ?? "window") : c[f.key as keyof InteriorControls],
        ]),
      ),
    }),
  );
  return {
    id: "theed-palace-" + kind,
    name,
    category: "Levels",
    tags: ["Theed", "Palace", "Module", kind],
    description: "Reusable " + kind + " component of the palace construction kit.",
    fields,
    presets,
    async build(values) {
      const { fill, ...v } = checkedGalleryValues(this, values);
      const c = resolveInterior({
        ...palaceDefaults.foyer,
        ...v,
        stairs: false,
        sideWindows: 0,
        sideDoors: 0,
        lamps: false,
      });
      const { meshes, facts } = await buildPalaceComponent(
        kind,
        c.lod as InteriorLod,
        c,
        fill as BayInfill | undefined,
      );
      return {
        meshes: kind === "stairs" ? presentation(meshes) : meshes,
        facts,
        stage: { profile: "deck" as const },
      };
    },
  };
}
const { foyer, federation, northern, throne } = palaceDefaults;
export const palaceComponentCards: readonly GalleryBuilder[] = [
  component(
    "bay",
    "Theed · Wall bay",
    [
      "depth",
      "bays",
      "height",
      "windowRatio",
      "sill",
      "fanRise",
      "mullions",
      "transoms",
      "glassOpacity",
      "courses",
      "lining",
      "portalWidth",
      "portalHeight",
    ],
    [
      ["Sunburst transom", throne, "window"],
      ["Bolted gate", federation, "door"],
      ["Marble revetment", northern, "panel"],
    ],
  ),
  component(
    "column",
    "Theed · Marble column",
    ["pierRadius", "height", "facets", "engaged"],
    [
      ["Tall drum", northern],
      ["Octagonal shaft", throne],
    ],
  ),
  component(
    "stairs",
    "Theed · Paired stair",
    [
      "width",
      "depth",
      "portalWidth",
      "stairRise",
      "stairRun",
      "steps",
      "landingDepth",
      "railHeight",
      "finials",
    ],
    [
      ["Grand stair", foyer],
      ["Short return", { ...foyer, finials: false, stairRun: 6.8, width: 14.8, steps: 21 }],
    ],
  ),
];
