import {
  applyPose,
  galleryLightRig,
  type AssetConstruction,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { key } from "./controls";

/** A physical head and its hard-wired companion surfaces in emitted coordinates.
 * The optical offset is local to that specific lens (metres), not to the camera. */
interface Head {
  readonly lens: string;
  readonly label: string;
  readonly offset: Vec3;
  readonly linked?: readonly string[];
}

/** @param p - Checked colour and initial lens intensity.
 * @param stock - Measured provider part poses, including any heading.
 * @param level - Detail actually emitted; absent lenses must not light a scene.
 * @param heads - Ordered emitter groups chosen by the fixture builder.
 * @param range - Influence cutoff in metres.
 * @param circuits - Maximum independently wired groups, not a per-pixel light.
 * @returns Gallery-only switches. The standard two-source cap also applies to
 * a long hood. Zero emission is an initially open circuit; black has no lamp. */
export function practicals(
  p: { readonly lamp: number; readonly emission: number },
  stock: AssetConstruction,
  level: number,
  heads: readonly Head[],
  range: number,
  circuits: 1 | 2 = 2,
): Pick<GalleryModel, "stage" | "lightControls"> {
  if (!heads.length || !p.lamp) return {};
  const visible = new Set<string>(stock.lods[level]?.exactParts);
  const members = new Map(stock.parts.map((part) => [String(part.id), part.pose]));
  const lenses = new Set<string>(
    stock.slots.filter((slot) => slot.appearance === key("finish.lamp")).map((slot) => slot.part),
  );
  const sources = heads.flatMap(({ lens, offset, label, linked = [] }) => {
    const pose = members.get(lens);
    if (!pose || !lenses.has(lens) || linked.some((id) => !lenses.has(id)))
      throw Error("Unknown transit lamp owner");
    if (!visible.has(lens)) return [];
    return [
      {
        id: lens,
        lens,
        label,
        linkedLenses: linked.filter((id) => visible.has(id)),
        at: applyPose(offset, pose),
        color: p.lamp,
        range,
        intensity: 0.32 * range * range,
        on: p.emission > 0,
        continuous: true,
        emission: p.emission || 0.62,
      },
    ];
  });
  if (!sources.length) return {};
  const { lights, lightControls } = galleryLightRig(sources, circuits);
  return { stage: { profile: "deck", floor: "matte", lights }, lightControls };
}
