import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import {
  matchPassageEndpoint,
  passageAttachment,
  planLevel,
  type LevelIntent,
} from "@scenurgy/levels-pack";

/** Numeric channels are [default, minimum, maximum, step, label, drawer].
 * Units are metres before rendering. The joint length is capped so even
 * four adjoining bays respect the Levels 52 m room envelope. */
const numeric = {
  bays: [4, 1, 4, 1, "Bays", "Envelope"],
  pitch: [11.6, 10, 13, 0.1, "Bay pitch (m)", "Envelope"],
  width: [22.4, 21, 29, 0.1, "Inside width (m)", "Envelope"],
  height: [9.2, 7.8, 11.3, 0.1, "Ceiling height (m)", "Envelope"],
  portalX: [6.8, 5.6, 9, 0.05, "Entry X (m)", "Access"],
  portalWidth: [4.2, 2.5, 6, 0.05, "Entry width (m)", "Access"],
  portalHeight: [3.8, 2.6, 5.75, 0.05, "Entry height (m)", "Access"],
  run: [7.2, 3, 16, 0.1, "Transfer length (m)", "Access"],
  turn: [0, -55, 55, 1, "Transfer bend (°)", "Access"],
  reveal: [0.68, 0.54, 0.79, 0.01, "Window / bay pitch", "Windows"],
  sill: [0.46, 0.22, 2, 0.01, "Sill height (m)", "Windows"],
  lintel: [1.25, 0.75, 2.2, 0.05, "Soffit depth (m)", "Windows"],
  rake: [0.17, 0.04, 0.27, 0.01, "Head taper / window width", "Windows"],
  bevel: [0.18, 0.08, 0.27, 0.01, "Upper corner / clear height", "Windows"],
  tint: [0.24, 0.07, 0.85, 0.01, "Glazing opacity", "Windows"],
  tileRows: [5, 2, 7, 1, "Floor divisions along bay", "Lining"],
  tileCols: [8, 4, 12, 1, "Floor divisions across bay", "Lining"],
  rails: [2, 1, 4, 1, "Transverse rail pairs", "Lining"],
  pipes: [4, 0, 7, 1, "Longitudinal ribs", "Lining"],
  lamps: [4, 1, 8, 1, "Overhead lamps per bay", "Lining"],
  vents: [12, 3, 22, 1, "Wall louvres", "Lining"],
  seatX: [-3.25, -4.25, -2.35, 0.05, "Display centre X (m)", "Display"],
  crown: [4.71, 4.31, 5.41, 0.01, "Crown height (m)", "Display"],
  breadth: [3.46, 2.8, 4.4, 0.02, "Casing breadth (m)", "Display"],
  runout: [3.12, 2, 5.6, 0.01, "Strip reach (m)", "Display"],
  markers: [18, 6, 32, 1, "Strip stations", "Display"],
  columns: [5, 1, 6, 1, "Storage columns", "Storage"],
  rows: [2, 1, 2, 1, "Storage rows", "Storage"],
  stack: [2, 1, 2, 1, "Storage tiers", "Storage"],
  loose: [2, 0, 3, 1, "Cases near each plinth", "Storage"],
  scatter: [24, 0, 40, 1, "Loose case yaw (°)", "Storage"],
  seed: [486, 1, 65535, 1, "Surface seed", "Finish"],
  gain: [1.27, 0, 2, 0.01, "Light brightness", "Finish"],
  fill: [0.24, 0, 0.65, 0.01, "Metal reflectance", "Finish"],
  wear: [0.63, 0, 1, 0.01, "Paint wear", "Finish"],
  gloss: [0.57, 0, 1, 0.01, "Steel polish", "Finish"],
} as const;
const flags = {
  stations: [true, "Armoured displays", "Display"],
  lights: [true, "Suspended strips", "Display"],
  racks: [true, "Window-side storage", "Storage"],
  cutaway: [true, "Inspection cut", "Preview"],
  stars: [false, "Space backdrop", "Preview"],
  approach: [false, "Connect transfer corridor", "Access"],
} as const;
const colors = {
  armour: 0x48515e,
  rim: 0x323c4b,
  band: 0x858687,
  deck: 0x5d6369,
  pane: 0x3f66aa,
  warm: 0xffebc5,
  edge: 0xdce6f3,
  red: 0xe1112a,
  display: 0x48474d,
  casePaint: 0xa0212a,
};
export type BroadsideControls = {
  readonly [P in keyof typeof numeric | keyof typeof colors]: number;
} & { readonly [P in keyof typeof flags]: boolean };
export type BroadsideEdits = Partial<BroadsideControls>;
export type Detail = 0 | 1 | 2;
export const broadsideDefaults = {
  ...Object.fromEntries(
    [...Object.entries(numeric), ...Object.entries(flags)].map(([key, row]) => [key, row[0]]),
  ),
  ...colors,
} as BroadsideControls;
export const broadsideFields: readonly GalleryField[] = [
  ...Object.entries(numeric).map(
    ([key, [, min, max, step, label, group]]): GalleryField => ({
      kind: "range",
      key,
      group,
      min,
      max,
      step,
      label,
    }),
  ),
  ...Object.entries(flags).map(
    ([key, [, label, group]]): GalleryField => ({ kind: "toggle", key, label, group }),
  ),
  ...Object.keys(colors).map(
    (key): GalleryField => ({
      kind: "range",
      key,
      label: key + " colour",
      group: "Palette",
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
    }),
  ),
];
export function admit(edits: BroadsideEdits): BroadsideControls {
  const c = checkedGalleryValues(
    { fields: broadsideFields },
    { ...broadsideDefaults, ...edits },
  ) as BroadsideControls;
  if (c.portalX + c.portalWidth / 2 > c.width / 2 - 0.86)
    throw RangeError("Leave at least 86 cm for the inboard entry jamb");
  return c;
}
/** The room reservation shares the real threshold centre. To allow a laterally
 * offset entry on a box, grow the native reservation symmetrically around
 * that offset. The reservation is planning data, never a second room mesh. */
export function planBroadsideGunDeck(edits: BroadsideEdits = {}) {
  const c = admit(edits),
    length = c.pitch * c.bays;
  const intent: LevelIntent = {
    seed: c.seed,
    rooms: [
      {
        id: "broadside",
        at: [c.portalX, 0, 0],
        shape: "box",
        width: c.width + 2 * Math.abs(c.portalX),
        depth: length,
        height: c.height,
      },
      { id: "peer", shape: "box", width: 9, depth: 8, height: c.portalHeight + 1 },
    ],
    links: [
      {
        id: "guest",
        from: "broadside",
        to: "peer",
        profile: "square",
        width: c.portalWidth,
        height: c.portalHeight,
        bearing: -90,
        run: c.run,
        turn: c.turn,
        door: "none",
      },
    ],
  };
  const graph = planLevel(intent);
  const room = graph.rooms.find((r) => r.id === "broadside"),
    socket = room?.ports[0],
    run = graph.links[0];
  if (!socket || !run || matchPassageEndpoint(socket, run) !== 0)
    throw RangeError("Missing native broadside passage");
  const port = passageAttachment("entry", "passage", socket);
  const aisle = [c.portalX - c.portalWidth / 2, c.portalX + c.portalWidth / 2] as const;
  const bays = Array.from({ length: c.bays }, (_, i) => ({
    id: "bay" + String(i),
    z: c.pitch * (i - (c.bays - 1) / 2),
  }));
  return { c, length, socket, run, port, graph, aisle, bays };
}
export type BroadsidePlan = ReturnType<typeof planBroadsideGunDeck>;
