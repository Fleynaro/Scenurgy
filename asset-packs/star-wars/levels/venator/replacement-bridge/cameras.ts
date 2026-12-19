import type { GalleryCameraLocation, GalleryMesh } from "@scenurgy/asset-sdk";
import type { InteriorCamera } from "../../shared/interior-stage";

/** Fixed root-space poses allow a source rendering and a native Models rendering to be
 * compared with the same framing; a different preset cannot silently move the lens. */
export const bridgeFrames = {
  "forward-glazing": [0.2, 1.65, 5.38, 0.03, 0.74, -3.76, 1.18],
  "aft-holotable": [-2.3, 1.55, 7.3, 0.42, 0.93, 10.77, 1.15],
  "operator-pit": [-0.21, 1.47, 2.85, 2.91, -0.65, -0.27, 1.12],
  "overhead-section": [9.25, 16.9, 17.3, -0.25, -0.42, 6.25, 1.24],
} as const satisfies Readonly<Record<string, InteriorCamera>>;

const views = [
  [
    "forward-glazing",
    "Forward glazing",
    "On the raised central walkway facing the angled window belt and two recessed operator pits.",
    "shell",
  ],
  [
    "aft-holotable",
    "Aft holotable",
    "Inside the aft command room, looking across the central table towards the rear doorway.",
    "fittings",
  ],
  [
    "operator-pit",
    "Operator pit",
    "From the centre walkway into the recessed operator stations.",
    "consoles",
  ],
  [
    "overhead-section",
    "Open-roof overview",
    "The forward pits, dividing bulkhead and aft rooms in one open-roof view.",
    "decks",
  ],
] as const;

/** @param meshes - Actual post-section resident mesh ranges, not source metadata.
 * @param section - An overhead location is useful only after removing the opaque roof.
 * @returns Only views whose subject is present and emits at least one triangle. */
export function replacementLocations(
  meshes: readonly GalleryMesh[],
  section: boolean,
): GalleryCameraLocation[] {
  const ranges = meshes.flatMap((m) => m.surfaces ?? []);
  return views.flatMap(([id, label, description, family]) => {
    if (id === "overhead-section" && !section) return [];
    const prefix = "bridge." + family + ".";
    const owner = ranges.find((s) => s.part.startsWith(prefix) && s.indexCount >= 3);
    if (!owner) return [];
    const [x, y, z, a, b, c, fov] = bridgeFrames[id];
    return [
      { id, label, description, eye: [x, y, z], target: [a, b, c], fov, owners: [owner.part] },
    ];
  });
}
