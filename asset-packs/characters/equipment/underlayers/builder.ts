import {
  fittedShell,
  wearableColor,
  type GalleryMesh,
  type WearableBuilder,
  type WearableFitContext,
} from "@scenurgy/asset-sdk";
import { equipmentDefaults } from "../controls";
import { response, scalar, swatch } from "../textile";

/**
 * @param shell - Fresh normal-offset garment positions and the original topology.
 * @param source - Matching compact skin cut; only read its boundary positions.
 * Pin the open seams exactly to the original contour. A constant offset at the
 * collar, armholes, waist or cuffs would leave a gap to the uncovered skin.
 * Edges within a manifold patch occur twice; a free edge occurs once. Pair
 * sorted endpoints in base vertexCount, which stays exact under the SDK's
 * triangle budget. Discard shared edges as soon as their second face arrives.
 */
function closeSeams(shell: GalleryMesh, source: GalleryMesh) {
  const { positions, indices } = shell;
  const count = positions.length / 3;
  const edges = new Set<number>();
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i],
      b = indices[i % 3 === 2 ? i - 2 : i + 1];
    if (a === undefined || b === undefined) throw Error("Incomplete garment triangle");
    const key = Math.min(a, b) * count + Math.max(a, b);
    if (!edges.delete(key)) edges.add(key);
  }
  for (const edge of edges) {
    for (const vertex of [Math.floor(edge / count), edge % count]) {
      const k = vertex * 3;
      positions.set(source.positions.subarray(k, k + 3), k);
    }
  }
}

/** Fitted underlayer cut from measured torso or pelvis and thigh stations.
 * The two pieces can be worn separately. No particular actor, ancestry or
 * default outfit is assumed by either geometry path. */
export class Underlayer implements WearableBuilder {
  /** Permit the shared solver to reduce local ease on concave welded seams. */
  readonly maxCompression = 0.999;
  readonly category = "clothing";
  readonly layer = "underlayer";
  readonly anchors = [];
  readonly tags = ["activewear", "stretch", "underlayer"];
  /** A half-millimetre of ease plus 1.5 mm of opaque stretch-knit. */
  readonly clearance = 0.0005;
  readonly thickness = 0.0015;
  readonly fields = [
    swatch("fabric", "Fabric colour"),
    swatch("panel", "Waist panel"),
    response("roughness", "Roughness"),
    response("weave", "Knit relief"),
    response("wear", "Fading"),
  ];
  readonly defaults = { fabric: 0x263b51, panel: 0x1d2a3b, roughness: 0.78, weave: 0.43, wear: 0 };
  readonly presets = [
    {
      name: "Plum",
      description: "Dark purple knit and berry waist.",
      values: { ...this.defaults, fabric: 0x542b47, panel: 0x351d32 },
    },
    {
      name: "Clay",
      description: "Warm clay fabric, low sheen.",
      values: { ...this.defaults, fabric: 0x985234, panel: 0x663b29, roughness: 0.91 },
    },
  ];
  readonly slots;
  readonly coverage;
  readonly hiddenRegions;
  readonly id;
  readonly name;
  readonly description;

  /** @param upper - Build a sleeveless vest, otherwise fitted knee-length shorts. */
  constructor(upper: boolean) {
    this.id = upper ? equipmentDefaults[0] : equipmentDefaults[1];
    this.name = upper ? "Stretch vest" : "Stretch shorts";
    this.description = upper
      ? "Sleeveless fitted underlayer with a contrasting lower panel."
      : "Knee-length fitted underlayer with a contrasting seat.";
    this.slots = [upper ? "body:torso" : "body:legs"];
    this.coverage = upper ? ["chest", "abdomen"] : ["pelvis", "leftThigh", "rightThigh"];
    this.hiddenRegions = this.coverage;
  }

  /** @param context - Verified physical coverage and current material choices.
   * @returns Real offset shells with the wearer's four-way skin weights. Leave
   * each region independently maskable beneath a shorter or longer outer item. */
  build(context: WearableFitContext): GalleryMesh[] {
    const { values, body } = context;
    return this.coverage.flatMap((region) => {
      const waist = region === "abdomen" || region === "pelvis";
      const source = context.meshes(region);
      return fittedShell(context, region).map((shell, index) => {
        const underlying = source[index];
        if (!underlying || underlying.part !== shell.part) throw Error("Mismatched garment cut");
        closeSeams(shell, underlying);
        return {
          ...shell,
          part: "knit." + shell.part,
          material: waist ? "characters:knit.panel" : "characters:knit.fabric",
          color: wearableColor(scalar(values, waist ? "panel" : "fabric")),
          roughness: scalar(values, "roughness"),
          weathering: scalar(values, "wear"),
          ...(body.level === 0
            ? { detail: { kind: "weave", strength: scalar(values, "weave") } as const }
            : {}),
        };
      });
    });
  }
}
