import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";
import { RouteSkin } from "../core/skin";
import { planPedestrian } from "./alignment";
import type { PedestrianPlacement } from "./alignment";
import { pedestrianFields } from "./controls";
import type { PedestrianValues } from "./controls";
import { pedestrianPresets } from "./examples";
import { sweepPedestrian } from "./shell";
import { pathPalette } from "./surface";

/**
 * @param input - Partial design, never a preset identifier.
 * @param placement - Optional explicit socket constraints and survey data.
 * @param signal - Host cancellation fence; no state retained after failure.
 * @returns Checked SDK construction, separately pinned solid triangle soup,
 * inspectable draws, alignment and both outward ports. The caller owns the
 * transferred buffers. No renderer, solver or authoritative World mutation.
 */
export async function buildPedestrian(
  input: Partial<PedestrianValues> = {},
  placement: PedestrianPlacement = {},
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const plan = planPedestrian(input, placement),
    v = plan.values;
  const lod = v.lod === 2 ? 2 : v.lod === 1 ? 1 : 0;
  const skin = new RouteSkin("pedestrian", lod, pathPalette(v));
  const detail = sweepPedestrian(skin, plan);
  // Fingerprint only the resolved placement, not a neighbouring occurrence
  // name. Different surveys of an otherwise identical ramp are different jobs.
  const model = await skin.build(
    plan.ports,
    {
      v,
      path: plan.path,
      left: placement.leftGround ?? null,
      right: placement.rightGround ?? null,
    },
    signal,
  );
  return {
    ...model,
    ports: plan.ports,
    plan,
    facts: {
      LOD: lod,
      Courses: plan.rows.length,
      Risers: v.steps,
      "Visible units": detail.units,
      "Gravel pieces": detail.pebbles,
      "Contact faces": model.contact.length / 9,
      "Walk ports": plan.ports.length,
      Parts: model.construction.parts.length,
    },
  };
}

/** A single inspector recipe. The worker must not retain a preceding module's
 * placement, seed or solved dimensions when changing cards. */
export class PedestrianBuilder implements GalleryBuilder {
  readonly id = "pedestrian";
  readonly category = "Routes";
  readonly name = "Paths, promenades & stairs";
  readonly tags = [
    "walk",
    "sidewalk",
    "footpath",
    "trail",
    "stairs",
    "ramp",
    "steps",
    "brick",
    "cobbles",
    "boardwalk",
  ];
  readonly description =
    "Shape continuous paths or winding flights, taper their sockets, fit verges, course masonry and illuminate the edges.";
  readonly heavy = true;
  readonly previewImage = new URL("./paths.jpg", import.meta.url).href;
  readonly fields = pedestrianFields;
  // Earlier inspector saves did not have crossfall. Import those exact
  // drafts as flat while retaining the same strict checks for new choices.
  readonly previousSettings = [
    {
      fields: pedestrianFields.filter((f) => f.key !== "bank" && f.key !== "endBank"),
      additions: { bank: 0, endBank: 0 },
    },
  ];
  readonly presets = pedestrianPresets;
  /** @param values - Mandatory complete Gallery controls.
   * @returns Only the inspection projection; keep physical data off the UI transfer. */
  async build(values: GalleryValues) {
    const checked = checkedGalleryValues(this, values);
    const { meshes, facts, plan } = await buildPedestrian(checked);
    // Standalone rises have no solved terrain at the top port. Avoid
    // drawing a false support plane metres below the upper landing, and
    // look down into the steps rather than across the outer curb.
    const stage =
      Math.abs(plan.values.rise) > 0.25
        ? ({ profile: "landscape", floor: "none", sky: "none", elevation: 0.86 } as const)
        : ({ profile: "landscape", elevation: 0.7 } as const);
    return { meshes, facts, stage };
  }
}
export const pedestrianGallery = new PedestrianBuilder();
