import { levelView } from "../../shared/view";
import { interiorStage } from "../../shared/interior-stage";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryMesh,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import {
  quartersFields,
  componentDefaults,
  quartersPresets,
  shellFields,
  type Detail,
  type QuartersControls,
} from "./controls";
import { buildGeneralsQuarters, buildQuartersComponent, type QuartersComponent } from "./assemble";
import { tau } from "./stock";

/** @param seed - Reproducible optical pattern. @param count - Star pixels.
 * @returns A single optional camera-relative display layer. The reserve
 * volumes and all semantic proofs are independent of this fictive backdrop.
 * A Fibonacci sphere keeps island sizes stable as sample count increases. */
function backdrop(seed: number, count: number): GalleryMesh {
  const positions = new Float32Array(count * 9),
    indices = new Uint16Array(count * 3);
  for (let i = 0; i < count; i++) {
    const phi = (seed * tau) / 65536 + i * 2.39996323,
      y = (2 * (i + 0.5)) / count - 1,
      r = Math.sqrt(1 - y * y);
    const u = Math.cos(phi),
      v = Math.sin(phi);
    const value = (Math.imul(i ^ seed, 0x9e3779b1) >>> 0) / 0x100000000;
    const radius = 0.00108 + 0.00165 * value ** 5;
    for (let j = 0; j < 3; j++) {
      const a = (j * tau) / 3,
        x = radius * Math.cos(a),
        z = radius * Math.sin(a);
      positions.set(
        [u * r - x * v - z * y * u, y + z * r, v * r + x * u - z * y * v],
        9 * i + 3 * j,
      );
      indices[3 * i + j] = 3 * i + j;
    }
  }
  return {
    part: "optical.sky",
    material: "quarters.preview",
    background: true,
    unlit: true,
    color: [0.84, 0.9, 1],
    positions,
    indices,
  };
}
const tags = ["Star Wars", "Invisible Hand", "Observation Deck", "General’s Quarters"];
/** Stateless Models adapter. All geometry writers, appearance maps, and
 * bindings are scoped to one call, so detached jobs can never share a
 * transferable buffer. Keep build bound when a worker copies the card. */
export class GeneralsQuartersBuilder implements GalleryBuilder {
  readonly id = "invisible-hand-generals-quarters";
  readonly name = "Invisible Hand · General’s Quarters";
  readonly category = "Levels";
  readonly description =
    "A glazed observation deck with a high aft landing, dual stair flights and independently mounted instruments. The cutaway only affects inspection.";
  readonly tags = tags;
  readonly fields = quartersFields;
  readonly presets = quartersPresets;
  /** @param values - One complete validated input. @returns A Models view
   * only; use buildGeneralsQuarters for the physical envelope and fittings. */
  readonly build = async (values: GalleryValues, project = levelView) => {
    const c = checkedGalleryValues(this, values) as QuartersControls;
    const source = await buildGeneralsQuarters(c.lod as Detail, c);
    const { meshes, facts } = source;
    const forward = c.shoulder + c.bowRadius;
    const stage = interiorStage({
      width: c.halfWidth * 2,
      depth: forward - c.aft,
      height: c.height,
      center: [0, 0, (forward + c.aft) / 2],
      tint: c.lampColor,
      glow: c.glow,
      cutaway: c.cutaway,
      camera: [
        c.portalX,
        c.upperHeight + 1.82,
        c.aft + 1.8,
        0,
        c.height * 0.32,
        c.shoulder + c.bowRadius * 0.6,
        0.898,
      ],
    });
    if (!c.stars) return project({ meshes, facts, stage }, source);
    return project(
      {
        stage,
        presentation: "space" as const,
        meshes: c.starCount ? [...meshes, backdrop(c.seed, c.starCount)] : meshes,
        facts,
      },
      source,
    );
  };
}
export const generalsQuartersGallery: GalleryBuilder = new GeneralsQuartersBuilder();
const surface = ["lod", "bounce", "roughness", "wear", "glow", "rimColor", "bevelColor"];
/** @param kind - Physical component. @param name - Display label.
 * @param keys - Project only channels used by this installation.
 * @param title - Non-default comparison. @param patch - Editable values. */
function component(
  kind: QuartersComponent,
  name: string,
  keys: (keyof QuartersControls)[],
  title: string,
  patch: Partial<QuartersControls>,
): GalleryBuilder {
  const fields = shellFields.filter(
    (f) => surface.includes(f.key) || keys.includes(f.key as keyof QuartersControls),
  );
  const preset = (label: string, c: QuartersControls) => ({
    name: label,
    description: "Independent " + name.toLowerCase() + " with physical assembly interfaces.",
    values: Object.fromEntries(fields.map((f) => [f.key, c[f.key as keyof QuartersControls]])),
  });
  return {
    id: "invisible-hand-" + kind,
    name: "Invisible Hand · " + name,
    category: "Levels",
    tags: [...tags, name],
    description:
      "Reassemble this " + name.toLowerCase() + " with positions and orientations in metres.",
    fields,
    presets: [preset(name, componentDefaults), preset(title, { ...componentDefaults, ...patch })],
    async build(values: GalleryValues) {
      const c = checkedGalleryValues(this, values);
      const { meshes, facts } = await buildQuartersComponent(
        kind,
        c.lod as Detail,
        c as Partial<QuartersControls>,
      );
      return { meshes, facts, stage: { profile: "deck" as const } };
    },
  };
}
export const quartersComponentCards: readonly GalleryBuilder[] = [
  component(
    "observation-bay",
    "Observation bay",
    [
      "halfWidth",
      "bowRadius",
      "bays",
      "height",
      "sill",
      "rake",
      "stile",
      "reveal",
      "cowl",
      "glass",
      "railLights",
      "cassettes",
      "lampColor",
      "glassColor",
      "plateColor",
    ],
    "Steep blue pane",
    {
      halfWidth: 18,
      bowRadius: 15,
      height: 11.8,
      bays: 5,
      rake: 3,
      glass: 0.36,
      sill: 0.82,
      lampColor: 0x96dcff,
    },
  ),
  component(
    "support-strut",
    "Support strut",
    [
      "postHeight",
      "socketRadius",
      "socketHeight",
      "strutRadius",
      "flutes",
      "metalColor",
      "lampColor",
    ],
    "Compact fluted support",
    {
      postHeight: 7.3,
      socketRadius: 0.76,
      socketHeight: 1.4,
      strutRadius: 0.33,
      flutes: 13,
      lampColor: 0x7afffb,
    },
  ),
  component(
    "aft-bulkhead",
    "Aft bulkhead",
    [
      "halfWidth",
      "height",
      "upperHeight",
      "sill",
      "cowl",
      "rake",
      "stile",
      "portalX",
      "portalWidth",
      "portalHeight",
      "profile",
      "surround",
      "sideHatches",
      "hatchLights",
      "conduits",
      "bulkColor",
      "lampColor",
      "emberColor",
    ],
    "Displaced arch",
    {
      profile: "arch",
      portalX: 2.15,
      conduits: 6,
      height: 11.1,
      portalWidth: 5.1,
      hatchLights: 6,
      sideHatches: 1,
    },
  ),
];
