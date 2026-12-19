import type { GalleryModel, GalleryMotionParent, GalleryValues } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { metres } from "../cruiser/mesh";
import { stations, stationZ, type ShoulderId } from "./refit-skin";

/** Operate the individual ornaments on the Models refit, after generation.
 * Transform each station once from the mirrored drawing into ship metres.
 * Rotations are rigid in the stretched model basis. The small return stroke
 * is a presentation gesture; it never changes the two retained angles. */
export function shoulderPoses(model: GalleryModel, p: GalleryValues): GalleryModel {
  const controls: MechanismControl[] = [...(model.mechanisms?.controls ?? [])];
  const links: GalleryMotionParent[] = [];
  const size = { length: Number(p.length), beam: Number(p.beam) };
  for (const side of ["port", "starboard"] as const) {
    const sign = side === "port" ? -1 : 1;
    for (const [index, i] of stations.entries()) {
      const head: ShoulderId = `${side}Turret${i}`;
      const path = [side, "station" + i];
      const z = stationZ(index);
      controls.push({
        path,
        id: "yaw",
        label: "Turret rotation",
        endpointLabels: ["Aft", "Forward"],
        initial: 0.5,
        durationTicks: 110,
        outputs: [
          {
            kind: "hinge",
            part: head,
            pivot: metres(size, [sign * 83, 55, z]),
            axis: [0, -sign, 0],
            radians: Math.PI * 0.76,
          },
        ],
      });
      const tilt = head + "Tilt",
        slide = head + "Slide";
      // The Far drawing has no child controls. Registering their parent
      // links anyway rejects the entire ship (including its physical side
      // bay) in Models as an invalid rigid mount. Keep only resident links.
      if (p.lod === "far") continue;
      links.push({ part: tilt, parent: head }, { part: slide, parent: tilt });
      controls.push(
        {
          path,
          id: "pitch",
          label: "Barrel elevation",
          endpointLabels: ["Lower", "Raise"],
          initial: 0.18,
          durationTicks: 56,
          outputs: [
            {
              kind: "hinge",
              part: tilt,
              pivot: metres(size, [sign * 87, 53, z]),
              axis: [0, 0, sign],
              radians: 0.59,
            },
          ],
        },
        {
          path,
          id: "stroke",
          label: "Recoil",
          pulse: true,
          initial: 0,
          durationTicks: 9,
          outputs: [{ kind: "translate", part: slide, delta: metres(size, [-1.8 * sign, 0, 0]) }],
        },
      );
    }
  }
  return {
    ...model,
    mechanisms: { schemaVersion: 1, controls },
    ...(links.length && { motionParents: links }),
  };
}
