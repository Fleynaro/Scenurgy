import type { GalleryModel } from "@scenurgy/asset-sdk";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import { escapePodJoint } from "../../../../props/invisible-hand/escape-pod-hatch/mechanism";
import { escapePodOccurrencePart, type buildEscapePodScene } from "./index";

/** Runtime metadata follows the existing opted-in surface stream. A visibility
 * cut removes its controller at the source, before any parent remaps IDs. */
export function escapePodModel(
  result: Awaited<ReturnType<typeof buildEscapePodScene>>,
  preview: GalleryModel,
): GalleryModel {
  const articulation = galleryArticulation(
    result.mounts.map(({ id, diameter, openFraction, placement }) =>
      escapePodJoint(diameter, openFraction, {
        path: ["pod." + id],
        owner: (local) => escapePodOccurrencePart(id, local),
        rotation: placement.rotation,
      }),
    ),
  );
  articulation.capture(result.construction);
  return articulation.publish(preview);
}
