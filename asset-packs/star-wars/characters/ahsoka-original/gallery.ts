import type { GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";
const defaults = { height: 1.75, armDrop: 27 };

/** The native geometry and procedural paint are loaded only for this Models card. */
async function build(v: GalleryValues) {
  const [{ buildAhsoka }, paint, { default: geometry }] = await Promise.all([
    import("./builder"),
    import("./finish"),
    import("./geometry"),
  ]);
  return buildAhsoka(
    geometry,
    Number(v.height ?? defaults.height),
    Number(v.armDrop ?? defaults.armDrop),
    paint,
  );
}

export const ahsokaOriginalGallery: GalleryBuilder = {
  id: "ahsoka-tano-original-mesh",
  name: "Ahsoka Tano · Original mesh",
  description:
    "Original intact silhouette on the native animated Scenurgy humanoid skeleton, with independently generated pigments.",
  category: "Characters",
  rigged: true,
  tags: ["Ahsoka Tano", "Togruta", "Original mesh", "Jedi"],
  fields: [
    {
      key: "height",
      label: "Total height",
      group: "Body",
      kind: "range",
      min: 1.4,
      max: 2.2,
      step: 0.01,
      unit: "m",
    },
    {
      key: "armDrop",
      label: "Shoulder adduction during gait",
      group: "Body",
      kind: "range",
      min: 0,
      max: 35,
      step: 1,
      unit: "degrees",
    },
  ],
  presets: [
    {
      name: "Original stance",
      description: "Original shoulder angles and intact geometry",
      values: defaults,
    },
    {
      name: "Source shoulder motion",
      description: "No A-pose correction while walking or running",
      values: { ...defaults, armDrop: 0 },
    },
  ],
  build,
};
