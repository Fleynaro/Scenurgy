import {
  count,
  finish,
  pathInput,
  range,
  seed,
  stone,
  stockChoice,
  tint,
  toggle,
  wood,
} from "../construction/inputs";

/** Shared by the builder and the lightweight World form. */
export const controls = {
  survey: pathInput(
    "Surveyed post feet",
    "[] for regular runs or 2–6 [x,y,z] metre points; 1–4 m pitch, grade ≤ 35%. Overrides bays / pitch / rise / corner.",
  ),
  bays: count("Regular bays", 3, 1, 5),
  pitch: range("Post pitch", 2.2, 1, 4, 0.01, "m", "Layout"),
  rise: range("Rise per bay", 0, -0.35, 0.35, 0.01, "m", "Layout"),
  corner: range("Corner turn", 0, -105, 105, 1, "°", "Layout"),
  height: range("Height to post shoulders", 1.55, 0.65, 3, 0.01, "m"),
  post: range("Post width", 0.16, 0.1, 0.38, 0.01, "m"),
  postStock: stockChoice("Post stock", "stone", "metal", "wood"),
  railStock: stockChoice("Rail stock", "metal", "wood"),
  picketStock: stockChoice("Picket stock", "metal", "wood"),
  postRound: toggle("Cylindrical posts", false),
  plinth: range("Masonry fraction", 0.22),
  courses: count("Masonry courses", 2, 1, 7),
  blocks: count("Blocks per course", 5, 2, 7),
  joint: tint("Mortar", 0x76685d),
  rails: count("Horizontal rails", 2, 1, 5),
  railSize: range("Rail thickness", 0.055, 0.025, 0.09, 0.005, "m"),
  pickets: count("Vertical members", 12, 0, 18),
  fill: range("Share of each pitch covered", 0.24, 0.12, 1),
  arch: range("Picket crown camber", 0.08, -0.28, 0.32, 0.01, "×"),
  pointed: range("Tip projection", 0.08, 0, 0.26, 0.01, "m"),
  trimRings: toggle("Accent at tips", true),
  capRise: range("Pier cap rise", 0.13, 0, 0.34, 0.01, "m"),
  braces: toggle("Diagonal braces", false),
  medallions: count("Diamond inserts per bay", 2, 0, 5),
  gate: toggle("Hinged bay", false),
  gateAt: range("Gate station along run", 0.5),
  opening: range("Gate swing", 0, -95, 95, 1, "°"),
  damage: range("Missing / fractured pickets", 0),
  variation: range("Uneven crown", 0.04),
  seed,
  wood,
  stone,
  ...finish,
};

/** The gate leaf owns this local control; its path selects the surveyed bay. */
export const swingControl = "swing";

/** New edition-only controls. Legacy pinned editions never receive these dials. */
export const industrialControls = {
  ...controls,
  panelPattern: stockChoice("Bay construction", "standard", "precast-rhombus", "precast-flat"),
  panelThickness: range("Cast panel thickness", 0.13, 0.08, 0.24, 0.01, "m"),
  panelRelief: range("Cast relief projection", 0.06, 0, 0.10, 0.005, "m"),
  panelColumns: count("Mould cells along the bay", 7, 3, 9),
  panelRows: count("Mould cells by height", 4, 2, 5),
  reverseRelief: toggle("Cast pattern on both faces", false),
  concrete: tint("Cast concrete pigment", 0xa8aaa6),
  gatewayMode: stockChoice("Separate gateway", "none", "vehicle", "pedestrian"),
  gatewayWidth: range("Clear gateway span (0 auto)", 0, 0, 9.2, 0.01, "m", "Layout"),
};
