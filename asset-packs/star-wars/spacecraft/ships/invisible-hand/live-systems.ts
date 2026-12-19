import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { HandParameters } from "./parameters";
import { shutters } from "./shutter-plan";

/** The authored open and closed plans are metre-accurate at both flanks.
 * Each plate has a different travel even though the carrier commands one door.
 * Starting positions and matching construction colliders use the same plan. */
export function handSystems(
  model: GalleryModel,
  p: HandParameters,
): Pick<GalleryModel, "mechanisms" | "emissionControls"> {
  const full = shutters(100);
  const owners = new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
  const outputs = shutters(0).flatMap((leaf, i) => {
    const end = full[i];
    return end && owners.has(leaf.id)
      ? [
          {
            kind: "translate" as const,
            part: leaf.id,
            delta: [0, 0, ((end.b - leaf.b) * p.length) / 1000] as const,
          },
        ]
      : [];
  });
  const lampMaterials = ["star-wars:ih-window", "star-wars:ih-signal"];
  const lamps = [
    ...new Set(
      model.meshes
        .filter((m) => lampMaterials.includes(m.material))
        .flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]),
    ),
  ];
  return {
    ...(outputs.length && {
      mechanisms: {
        schemaVersion: 1,
        controls: [
          {
            id: "hangarDoors",
            label: "Hangar doors",
            initial: p.bayOpening / 100,
            endpointLabels: ["Close", "Open"],
            durationTicks: 150,
            outputs,
          },
        ],
      },
    }),
    ...(lamps.length && {
      emissionControls: [
        {
          id: "runningLights",
          label: "Running lights",
          kind: "emission",
          initial: p.runningLights ? 1 : 0,
          durationTicks: 18,
          parts: lamps,
          coldReflectance: 0.06,
          ratings: [
            { material: lampMaterials[0]!, emission: 1.22, rgb: 0xffdf95 },
            { material: lampMaterials[1]!, emission: 1.18, rgb: 0x9ecfea },
          ],
        },
      ],
    }),
  };
}

/** Keep renderers without a live adapter faithful to the authored cold preset.
 * Retain the distinct finish IDs so Interact can restore each rated lens. */
export function handInitialLamps(model: GalleryModel, powered: boolean) {
  return powered
    ? model.meshes
    : model.meshes.map((m) =>
        m.material === "star-wars:ih-window" || m.material === "star-wars:ih-signal"
          ? { ...m, color: [0x18 / 255, 0x21 / 255, 0x31 / 255] as const, emission: 0 }
          : m,
      );
}
