import type { GalleryBuilder, GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import type { SiteForm } from "../../site/model";
import { siteStock } from "../../semantics/site-stock";

const controls = {
  scale: {
    key: "scale",
    label: "Footprint scale",
    kind: "range",
    min: 50,
    max: 125,
    step: 5,
    unit: "%",
    help: "Scales the reserved width and depth. Human-scale stock keeps its construction limits.",
  },
  seed: { key: "seed", label: "Construction seed", kind: "range", min: 0, max: 999, step: 1 },
  period: {
    key: "period",
    label: "Design period",
    kind: "range",
    min: 0,
    max: 1,
    step: 0.01,
    help: "Traditional at 0, contemporary near 0.5 and advanced at 1.",
  },
  richness: {
    key: "richness",
    label: "Finish richness",
    kind: "range",
    min: 0,
    max: 1,
    step: 0.01,
  },
  hue: { key: "hue", label: "Finish hue", kind: "range", min: 0, max: 360, step: 1, unit: "°" },
  detail: {
    key: "detail",
    label: "Construction detail",
    kind: "select",
    options: [
      { value: "near", label: "Near" },
      { value: "far", label: "Far" },
    ],
  },
} as const satisfies Record<string, GalleryField>;
type Control = keyof typeof controls;
const shell: Control[] = ["scale", "period", "richness", "hue", "seed", "detail"];
const joinery: Control[] = ["scale", "period", "richness", "detail"];
const natural: Control[] = ["scale", "seed", "detail"];
type Example = readonly [
  name: string,
  description: string,
  overrides?: Partial<Record<Control, string | number>>,
];
interface StockCard {
  name: string;
  category: string;
  description: string;
  dimensions: readonly [number, number];
  controls: readonly Control[];
  examples: readonly [Example, Example];
}

/** Viewer-only editorial examples indexed by physical stock form. A new form must document its
 * effective controls and examples here before the pack typechecks. All use one physical dispatcher. */
const cards: Record<SiteForm, StockCard> = {
  house: {
    name: "House",
    category: "Architecture",
    description:
      "A dwelling shell with a threshold, glazed bays and a roof that follows its construction period.",
    dimensions: [8, 7],
    controls: shell,
    examples: [
      ["Timber gable", "A single-storey home with tiled slopes and timber-framed openings."],
      ["Metal-clad house", "Two floors with broad glazing and a chamfered roof cap."],
    ],
  },
  hall: {
    name: "Assembly hall",
    category: "Architecture",
    description:
      "A wide, high-ceilinged building with a repeated facade and multiple floor plates.",
    dimensions: [11, 7],
    controls: shell,
    examples: [
      ["Village hall", "A two-storey assembly building under a pitched roof."],
      ["Civic pavilion", "Three floors of contemporary metal members and broad glazing."],
    ],
  },
  tower: {
    name: "Lookout tower",
    category: "Architecture",
    description: "A narrow, vertically repeated shell capped by a spire or a flat cornice.",
    dimensions: [5, 5],
    controls: shell,
    examples: [
      ["Spired lookout", "A five-storey tower with a faceted roof and metal finial."],
      ["Observation block", "Six tiers below an advanced flat roof cap."],
    ],
  },
  room: {
    name: "Open room",
    category: "Architecture",
    description: "Two adjacent walls and a raised floor leave the interior open for inspection.",
    dimensions: [7, 6],
    controls: shell,
    examples: [
      ["Timber room", "A roofless timber-finished room with framed rear windows."],
      ["Glazed room", "A smaller interior with broad glazing and metal frames."],
    ],
  },
  tent: {
    name: "Canvas tent",
    category: "Architecture",
    description: "Pitched fabric, end flaps, poles and guy lines form a freestanding shelter.",
    dimensions: [3, 5],
    controls: ["scale", "hue", "richness"],
    examples: [
      ["Ochre camp tent", "Full-size ochre canvas over the pegged frame."],
      ["Blue bivouac", "A more compact shelter in a cooler cloth dye."],
    ],
  },
  stall: {
    name: "Market stall",
    category: "Props",
    description: "An open counter under a striped awning, with seeded produce in near detail.",
    dimensions: [3.5, 2.5],
    controls: ["scale", "hue", "richness", "seed", "detail"],
    examples: [
      ["Harvest stall", "A full counter with individually modelled produce and a striped cover."],
      ["Distant booth", "A cooler, smaller canopy with the far-detail counter.", { detail: "far" }],
    ],
  },
  well: {
    name: "Masonry well",
    category: "Infrastructure",
    description: "Staggered stone courses surround an open shaft, windlass and rope.",
    dimensions: [2.5, 2.5],
    controls: ["scale", "richness", "hue", "detail"],
    examples: [
      ["Open well", "Low timber uprights leave the windlass exposed."],
      ["Covered well", "Raised uprights support a dyed awning above the shaft."],
    ],
  },
  bench: {
    name: "Bench",
    category: "Furniture",
    description: "A long seat with splayed or straight legs, a back and optional upholstery.",
    dimensions: [2, 1],
    controls: [...joinery, "hue"],
    examples: [
      ["Park bench", "Planked seating and a two-rail timber back."],
      ["Upholstered bench", "A metal backrest and a fitted cloth pad."],
    ],
  },
  lamp: {
    name: "Street lamp",
    category: "Infrastructure",
    description:
      "A turned base supports a shaft with either a caged lantern or a bracket-mounted lens.",
    dimensions: [1.2, 1.2],
    controls: ["scale", "period", "detail"],
    examples: [
      ["Caged lantern", "A warm lens sits directly above the post."],
      ["Bracket light", "A cooler lens projects on an angled metal arm."],
    ],
  },
  pad: {
    name: "Landing pad",
    category: "Infrastructure",
    description: "Chamfered paving, metal decking, painted strips and four inset markers.",
    dimensions: [10, 8],
    controls: ["scale", "period", "hue"],
    examples: [
      ["Apron markers", "A broad marked deck with warm perimeter paint."],
      ["Compact landing", "A smaller deck with a cooler advanced finish."],
    ],
  },
  tree: {
    name: "Tree",
    category: "Nature",
    description: "Seeded stock grows a branching broadleaf crown or a layered conifer.",
    dimensions: [4, 4],
    controls: natural,
    examples: [
      ["Broadleaf crown", "Seed 13 grows a branching canopy."],
      ["Needle whorls", "Seed 42 grows a conifer with stacked foliage."],
    ],
  },
  rock: {
    name: "Rock outcrop",
    category: "Nature",
    description: "A seeded outcrop built from offset rings of tilted facets.",
    dimensions: [3.5, 2.5],
    controls: natural,
    examples: [
      ["Broad outcrop", "A large faceted stone with irregular shoulders."],
      ["Small outcrop", "A second fracture seed on a reduced footprint."],
    ],
  },
  table: {
    name: "Work table",
    category: "Furniture",
    description: "A plank or moulded work surface rests on a four-legged braced frame.",
    dimensions: [1.9, 1],
    controls: joinery,
    examples: [
      ["Planked worktop", "Splayed timber legs support individual worktop boards."],
      ["Formed worktop", "Straight metal legs carry a continuous top."],
    ],
  },
  seat: {
    name: "Side chair",
    category: "Furniture",
    description: "A single seat with a framed back and optional upholstery.",
    dimensions: [0.75, 0.75],
    controls: [...joinery, "hue"],
    examples: [
      ["Carpenter’s chair", "Four splayed legs, timber slats and an unpadded seat."],
      ["Padded chair", "A compact metal frame with coloured upholstery."],
    ],
  },
  bed: {
    name: "Bed",
    category: "Furniture",
    description: "Bedstead with supported mattress, quilt, pillow and headboard.",
    dimensions: [1.7, 2.5],
    controls: [...joinery, "hue"],
    examples: [
      ["Timber bedstead", "A timber frame supports a warm quilt and fitted pillow."],
      ["Compact metal bed", "A narrower envelope, cooler quilt and metal headboard."],
    ],
  },
  shelf: {
    name: "Shelving unit",
    category: "Furniture",
    description: "Five shelf decks join uprights, a back panel and crossed braces.",
    dimensions: [2, 0.8],
    controls: joinery,
    examples: [
      ["Joiner’s shelf", "A timber unit with individual boards and edge bands."],
      ["Metal shelving", "A compact metal unit with continuous shelf plates."],
    ],
  },
  cave: {
    name: "Cave mouth",
    category: "Nature",
    description: "A rough stone arch opens into a recessed inner vault and chamber.",
    dimensions: [7, 5],
    controls: natural,
    examples: [
      ["Wide grotto", "A faceted stone arch around an open chamber."],
      ["Weathered recess", "A reduced opening with an independent rock seed."],
    ],
  },
  boat: {
    name: "Boat",
    category: "Vehicles",
    description:
      "An open hull with a working tiller and rudder. Rigged boats can furl their triangular sail.",
    dimensions: [2.5, 5],
    controls: ["scale", "period", "detail"],
    examples: [
      ["Sailing skiff", "A wooden hull with a mast and triangular sail."],
      ["Open launch", "A compact metal hull with exposed seating and no mast."],
    ],
  },
};
const samples = [
  { scale: 100, period: 0.18, richness: 0.22, hue: 26, seed: 13, detail: "near" },
  { scale: 75, period: 0.86, richness: 0.81, hue: 189, seed: 42, detail: "near" },
] as const;

/** Advertise the same installed forms and floor capacities as site construction. */
export const stockGallery: readonly GalleryBuilder[] = siteStock.map((offer) => {
  const { form, floors, maxFloors } = offer;
  const card = cards[form];
  const fields: GalleryField[] = card.controls.map((key) => controls[key]);
  if (maxFloors > 1)
    fields.push({
      key: "floors",
      label: "Storeys",
      kind: "range",
      min: 1,
      max: maxFloors,
      step: 1,
    });
  return {
    id: "site-" + form,
    name: card.name,
    category: card.category,
    description: card.description,
    tags: ["site stock", form],
    fields,
    presets: card.examples.map(([name, description, overrides], index) => {
      const sample = samples[index === 0 ? 0 : 1];
      const values: Record<string, string | number | boolean> = {};
      for (const key of card.controls) values[key] = overrides?.[key] ?? sample[key];
      if (maxFloors > 1) values.floors = Math.min(floors + index, maxFloors);
      return { name, description, values };
    }),
    async build(values: GalleryValues) {
      const { previewStock } = await import("./gallery-stock");
      return previewStock(offer, ...card.dimensions, values);
    },
  };
});
