import type {
  GalleryBuilder,
  GalleryValues,
  GalleryBuildContext,
  GalleryField,
  GalleryPreset,
} from "@scenurgy/asset-sdk";
import { levels } from "../carrier-gallery";
import type { TieKit } from "./construction";
import type { TieParameters } from "./parameters";
import { renderTie, stage } from "./preview";

/** @param kit - One edition's mechanical contract. @param meta - Discovery
 * fields and visual presets. Geometry knows nothing about view selectors. */
export function tieCard<P extends TieParameters>(
  kit: TieKit<P>,
  meta: {
    id: string;
    description: string;
    tags: string[];
    fields: readonly GalleryField[];
    presets: readonly GalleryPreset[];
  },
): GalleryBuilder {
  // Camera and geometry budget belong to the inspection. Neither enters the sealed design.
  const build = async (values: GalleryValues, context?: GalleryBuildContext) => {
    const { view, lod, ...input } = values,
      level = levels.findIndex((o) => o.value === lod),
      p = kit.decode(input);
    const { meshes, facts, anchors, mechanisms } = await renderTie(
      kit,
      level,
      p,
      context?.geometryQuality,
    );
    // An omitted interior has no eye position. Fall back to this kit's
    // actual exterior frame, including any asymmetry in the assembly.
    const reduced = (view === "pilot" || view === "seat") && (level === 2 || !p.interior);
    const active = reduced ? "hull" : view;
    const initial = stage(p, active, level);
    const camera = active === "hull" ? kit.camera?.(p) : undefined;
    return {
      meshes,
      ...(mechanisms ? { mechanisms } : {}),
      stage: camera ? { ...initial, camera } : initial,
      facts: {
        ...facts,
        "Initial boarding pose": anchors.boarding ? "Open" : "Unavailable",
        Seat: p.interior ? "Fitted" : "Omitted",
        Contact: anchors.feet.length,
        View: reduced ? "Exterior (no visible cabin)" : String(active),
      },
    };
  };
  return {
    ...meta,
    name: kit.name,
    category: "Vehicles",
    featured: true,
    fields: [
      ...meta.fields.filter((f) => f.key !== "detailedCockpit" || !!kit.instruments),
      {
        key: "lod",
        kind: "select",
        label: "Geometry detail",
        group: "Representation",
        options: levels,
      },
      {
        key: "view",
        kind: "select",
        label: "Scene view",
        group: "Representation",
        options: [
          { value: "hull", label: "Exterior" },
          { value: "pilot", label: "Pilot eye" },
          { value: "seat", label: "Look back at seat" },
          { value: "hatch", label: "Hatch inspection" },
        ],
      },
    ],
    build: (values) => build(values),
    buildGeometry: build,
  };
}
