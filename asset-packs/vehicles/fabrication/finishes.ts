import type { GalleryStock } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";

/** The outer few microns can be different from the load-bearing substrate.
 * Smooth means the existing optics are complete (e.g. polished reflectors).
 * Thread is analytic cloth, not a UV map or one draw per seat. */
type Finish = GalleryStock | "smooth" | "thread";

// These are the construction vocabularies already pinned by the seven
// providers. Keep both spellings: repinning a world just to normalise the
// spelling of oak or steel would invalidate unrelated saves. A new substance
// must declare a process here or TypeScript rejects the family's call.
const exposed = {
  Metal: "metal",
  Steel: "metal",
  Brass: "metal",
  Alloy: "metal",
  Oxide: "metal",
  Polymer: "polymer",
  Composite: "polymer",
  Vinyl: "polymer",
  // The exterior of a coated leather saddle is a thin embossed polymer
  // finish. It is still leather for contact, inspection and fracture.
  Leather: "polymer",
  Rubber: "rubber",
  Sealant: "rubber",
  Wood: "timber",
  Fabric: "thread",
  Textile: "thread",
  Carbon: "gravel",
  Mineral: "gravel",
  Soil: "gravel",
  Paper: "smooth",
  Glass: "glass",
  Polycarbonate: "glass",
  Lens: "smooth",
  steel: "enamel",
  alloy: "metal",
  brass: "metal",
  enamel: "enamel",
  oak: "timber",
  teak: "timber",
  canvas: "thread",
  hemp: "thread",
  glass: "glass",
  rubber: "rubber",
  composite: "polymer",
} as const satisfies Record<string, Finish>;

/** @param swatch - Validated colour and optical response, independent of seed.
 * @param face - The exposed process chosen at construction, not from RGB.
 * @returns The same optical and physical facts plus a bounded detail signal.
 * A transparent screen stays transmissive; bright and powered-off lenses
 * keep their own emitter treatment instead of acquiring a mottled mask. */
function finish(swatch: GalleryFinish, face: Finish): GalleryFinish {
  if (face === "smooth" || swatch.emission !== undefined) return swatch;
  // Woven seats use a filtered millimetre thread. Leave the yarn broad on
  // canvas and reduce its contrast on sealed cloth. Only these draws need
  // the renderer's additional rest-position attribute.
  if (face === "thread")
    return { ...swatch, detail: { kind: "weave", strength: 0.25 + 0.49 * swatch.roughness } };
  // These amplitudes are art-direction ranges, not physical alloy data.
  // Paint is smooth even at high magnification: a low-gloss finish can
  // show more orange peel, but never the depth of a cast concrete stock.
  // Rolled metal is strongest on brushed parts and faint on chrome.
  const rough = swatch.roughness;
  const strength =
    face === "enamel"
      ? 0.085 + 0.28 * rough + 0.11 * (1 - (swatch.clearFinish ?? 0))
      : face === "metal"
        ? 0.19 + 0.7 * rough
        : face === "glass"
          ? 0.28
          : face === "rubber"
            ? 0.67
            : face === "polymer"
              ? 0.47 + 0.5 * rough
              : 0.79;
  return { ...swatch, stock: face, stockStrength: strength };
}

/** @param id - Existing pinned appearance symbol, never a surface selector.
 * @param palette - One complete local palette from this resolved recipe.
 * @param substrate - The builder's actual material resolver. Aircraft covering
 * and ship hull construction can vary independently of the chosen pigment.
 * @param coating - Explicit outer layers, for example paint on a steel roof,
 * or a silvered backing on mirror glass. No changes to optical coverage.
 * @returns One projection per existing swatch; ownership, material IDs and
 * the number of geometry batches are independent of texture quality. */
export function vehicleFinishes<Role extends string>(
  id: (role: Role) => string,
  palette: Readonly<Record<Role, GalleryFinish>>,
  substrate: (role: Role) => keyof typeof exposed,
  coating: Readonly<Partial<Record<Role, Finish>>>,
): Record<string, GalleryFinish> {
  return Object.fromEntries(
    (Object.keys(palette) as Role[]).map((role) => [
      id(role),
      finish(palette[role], coating[role] ?? exposed[substrate(role)]),
    ]),
  );
}
