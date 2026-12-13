import type { AttachmentPort, GalleryModel, GalleryStage } from "@scenurgy/asset-sdk";

/**
 * A ceiling appliance is seen from the deck. Framing it as a freestanding
 * prop would hide the downward-facing optics behind an opaque mounting plate.
 * This decision uses the existing attachment, never a model or preset ID.
 *
 * @param subject - Admitted, single-LOD local projection in metres.
 * @param mount - Physical socket for the projected model. The overhead stock
 *                 grows down from its local flange at Y = 0.
 * @returns The same projection, with an optional camera and point-light hint.
 * No floor, pose edit, additional mounting prop or borrowed World light.
 */
export function mountedInspection(subject: GalleryModel, mount: AttachmentPort): GalleryModel {
  if (mount.id !== "ceiling" || subject.stage) return subject;

  // Only a ceiling family needs this scan. Their compact visual batches hold
  // local vertices, not instances; constant scratch, no geometry copies.
  let drop = 0;
  let reach = 0;
  for (const { positions } of subject.meshes) {
    for (let i = 0; i < positions.length; i += 3) {
      drop = Math.max(drop, -(positions[i + 1] ?? 0));
      reach = Math.max(reach, Math.abs(positions[i] ?? 0), Math.abs(positions[i + 2] ?? 0));
    }
  }
  // A short, broad appliance wants a steeper look into its recess than a
  // vertical service arm. The shared viewer fits this direction to the live
  // aspect ratio. A single cool inspection light below the part follows
  // inverse-square falloff: doubling the model's scale needs 4× the candela.
  const radius = Math.max(0.1, reach, 0.6 * drop);
  const stage: GalleryStage = {
    profile: "deck",
    floor: "none",
    elevation: -0.24 - 0.64 * Math.min(1, reach / Math.max(0.1, drop)),
    lights: [
      {
        at: [-0.62 * radius, -drop - 0.87 * radius, 0.93 * radius],
        color: 0xcddfff,
        range: 4.5 * radius,
        intensity: 6 * radius * radius,
      },
    ],
  };
  return { ...subject, stage };
}
