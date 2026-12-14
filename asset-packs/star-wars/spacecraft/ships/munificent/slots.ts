import { starKey } from "../cruiser/identity";
import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { surfaceId } from "../cruiser/materials";
import { id, parts } from "./materials";
import type { MunificentParameters } from "./parameters";
import type { Feature } from "./features";
import { finishFor } from "./skin";
import type { Paint } from "./skin";

/** @param p - Complete, validated paint and illumination choices.
 * @param children - Actual feature inventory of this instance.
 * @returns Stable slot IDs. Restrict each child to its declared tones and
 * their reduced equivalents. An all-part cross product would dominate saves.
 */
export function slots(p: MunificentParameters, children: readonly Feature[]): SurfaceSlot[] {
  const slots: SurfaceSlot[] = [];
  const bind = (part: string, roles: readonly Paint[]) => {
    const tones = new Set(
      roles.flatMap((paint) => [paint, finishFor(paint, 1), finishFor(paint, 2)]),
    );
    for (const paint of tones) {
      const lamp = paint === "window" || paint === "signal" || paint === "mint";
      const tone =
        paint === "stripe"
          ? p.livery
          : paint === "faded"
            ? p.livery + "-faded"
            : lamp && !p.runningLights
              ? "glass"
              : paint;
      // A lens backed by an opaque housing still terminates an observation
      // ray. Turning it off changes appearance without opening the housing.
      const lens = lamp || paint === "glass" || paint === "ion" || paint === "core";
      slots.push({
        id: surfaceId(part, paint),
        part: parseLocalId(part, ""),
        appearance: id(tone),
        substance: starKey(lens ? "lens" : "alloy"),
        optical: { kind: "opaque" },
      });
    }
  };
  for (const key of Object.keys(parts)) bind(key, ["steel", "trench", "slate", "carbon", "ash"]);
  for (const item of children) bind(item.id, item.paints);
  return slots;
}
